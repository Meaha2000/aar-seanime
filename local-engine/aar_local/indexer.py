"""Local indexing pipeline: metadata normalization, context truncation, incremental hashing, and AniList sync."""

from __future__ import annotations

import hashlib
import json
import re
import urllib.request
from typing import Any, Dict, List, Optional, Sequence

from .config import LocalEngineConfig
from .embeddings import LocalModelManager
from .store import SQLiteVectorStore, QdrantVectorStore

_HTML_TAG_RE = re.compile(r"<[^>]+>")


def strip_html(text: str) -> str:
    return re.sub(r"\s+", " ", _HTML_TAG_RE.sub(" ", text or "")).strip()


def normalize_media_type(raw_type: str, raw_format: str = "") -> str:
    t = (raw_type or "").strip().lower()
    f = (raw_format or "").strip().lower()
    if f in ("novel", "light_novel"):
        return "light_novel"
    if t in ("manga", "manhwa", "manhua"):
        return "manga"
    if t in ("light_novel", "novel"):
        return "light_novel"
    return "anime"


def normalize_work(raw: Dict[str, Any]) -> Dict[str, Any]:
    al_id = raw.get("anilist_id") or raw.get("id")
    if isinstance(raw.get("id"), str) and raw["id"].startswith("anilist:"):
        al_id = int(raw["id"].split(":", 1)[1])
    mal_id = raw.get("mal_id") or raw.get("idMal")

    # Accept AniList GraphQL Media shape OR flat AAR shape seamlessly
    title_obj = raw.get("title")
    if isinstance(title_obj, dict):
        title = str(title_obj.get("userPreferred") or title_obj.get("romaji") or title_obj.get("english") or "Untitled")
        title_en = str(title_obj.get("english") or "")
    else:
        title = str(raw.get("title") or raw.get("canonical_title") or "Untitled")
        title_en = str(raw.get("title_english") or "")

    raw_fmt = str(raw.get("format") or "")
    wtype = normalize_media_type(str(raw.get("type") or "anime"), raw_fmt)

    wid = str(raw.get("work_id") or "").strip()
    if not wid:
        if al_id:
            wid = f"anilist:{int(al_id)}"
        elif mal_id:
            wid = f"mal:{int(mal_id)}"
        else:
            wid = "local:" + hashlib.blake2b(f"{wtype}:{title}".encode("utf-8"), digest_size=6).hexdigest()

    genres = [str(g).strip() for g in (raw.get("genres") or []) if str(g).strip()]
    tags_raw = raw.get("tags") or []
    tags: List[str] = []
    for tg in tags_raw:
        if isinstance(tg, dict):
            if tg.get("name") and not tg.get("isMediaSpoiler"):
                tags.append(str(tg["name"]).strip())
        elif str(tg).strip():
            tags.append(str(tg).strip())

    synopsis = strip_html(str(raw.get("synopsis") or raw.get("description") or ""))
    year = raw.get("release_year") or raw.get("year") or raw.get("seasonYear")
    if not year and isinstance(raw.get("startDate"), dict):
        year = raw["startDate"].get("year")

    score_raw = raw.get("score") if raw.get("score") is not None else raw.get("averageScore")
    score: Optional[float] = None
    if score_raw is not None:
        sf = float(score_raw)
        score = round(sf / 10.0, 2) if sf > 10.0 else round(sf, 2)

    cover_obj = raw.get("coverImage")
    img = str(
        raw.get("image_url")
        or (cover_obj.get("large") or cover_obj.get("medium") if isinstance(cover_obj, dict) else "")
        or ""
    )

    return {
        "work_id": wid,
        "anilist_id": int(al_id) if al_id else None,
        "mal_id": int(mal_id) if mal_id else None,
        "type": wtype,
        "format": raw_fmt.upper() if raw_fmt else wtype.upper(),
        "title": title,
        "title_english": title_en,
        "synopsis": synopsis,
        "genres": genres[:15],
        "tags": tags[:25],
        "release_year": int(year) if year else None,
        "score": score,
        "popularity": int(raw.get("popularity") or 0),
        "is_adult": bool(raw.get("is_adult") or raw.get("isAdult") or False),
        "image_url": img,
    }


def build_document_text(work: Dict[str, Any], max_context_chars: int) -> str:
    parts = [work["title"]]
    if work.get("title_english") and work["title_english"].lower() != work["title"].lower():
        parts.append(f"({work['title_english']})")
    meta = [work.get("format") or work.get("type", "")]
    if work.get("release_year"):
        meta.append(str(work["release_year"]))
    parts.append(" · ".join(m for m in meta if m))
    if work.get("genres"):
        parts.append("Genres: " + ", ".join(work["genres"]))
    if work.get("tags"):
        parts.append("Themes: " + ", ".join(work["tags"][:18]))
    if work.get("synopsis"):
        parts.append(work["synopsis"])
    return "\n".join(parts)[:max_context_chars]


def compute_content_hash(doc_text: str, model_sig: str) -> str:
    return hashlib.sha256(f"{model_sig}\n{doc_text}".encode("utf-8")).hexdigest()[:24]


class LocalIndexer:
    def __init__(
        self,
        cfg: LocalEngineConfig,
        models: LocalModelManager,
        store: SQLiteVectorStore | QdrantVectorStore,
    ) -> None:
        self.cfg = cfg
        self.models = models
        self.store = store

    def _model_signature(self) -> str:
        return f"{self.cfg.model_backend}:{self.cfg.embed_size}:{self.cfg.embed_precision}:{self.cfg.embed_dim}:{self.cfg.max_context_chars}"

    def index_works(self, raw_works: Sequence[Dict[str, Any]], *, force: bool = False) -> Dict[str, Any]:
        if not raw_works:
            return {"indexed": 0, "skipped_unchanged": 0, "total_in_store": self.store.stats()["works_count"]}

        # Respect user max_works_cap to keep local RAM/disk bounded
        current_count = self.store.stats()["works_count"]
        normalized = [normalize_work(r) for r in raw_works]
        sig = self._model_signature()
        for w in normalized:
            w["document_text"] = build_document_text(w, self.cfg.max_context_chars)
            w["content_hash"] = compute_content_hash(w["document_text"], sig)

        existing = self.store.get_existing_hashes([w["work_id"] for w in normalized])
        to_embed: List[Dict[str, Any]] = []
        skipped = 0
        for w in normalized:
            prev = existing.get(w["work_id"])
            if not force and prev and prev[0] == w["content_hash"] and prev[1] == self.cfg.embed_dim:
                skipped += 1
                continue
            if w["work_id"] not in existing and (current_count + len(to_embed)) >= self.cfg.max_works_cap:
                continue
            to_embed.append(w)

        if not to_embed:
            return {"indexed": 0, "skipped_unchanged": skipped, "total_in_store": current_count}

        vectors = self.models.encode_texts([w["document_text"] for w in to_embed], is_query=False)
        indexed = self.store.upsert_works(to_embed, vectors)
        return {
            "indexed": indexed,
            "skipped_unchanged": skipped,
            "embed_dim": self.cfg.embed_dim,
            "max_context_chars": self.cfg.max_context_chars,
            "total_in_store": self.store.stats()["works_count"],
        }

    def index_scenes(self, raw_scenes: Sequence[Dict[str, Any]]) -> Dict[str, Any]:
        if not raw_scenes:
            return {"indexed_scenes": 0, "total_scenes": self.store.stats()["scenes_count"]}
        cleaned: List[Dict[str, Any]] = []
        texts: List[str] = []
        for sc in raw_scenes:
            al_id = sc.get("anilist_id")
            wid = str(sc.get("work_id") or (f"anilist:{int(al_id)}" if al_id else "local:unknown"))
            ep = sc.get("episode_number")
            sn = sc.get("scene_number")
            summary = strip_html(str(sc.get("summary") or ""))[: self.cfg.max_context_chars]
            sid = str(
                sc.get("scene_id")
                or hashlib.sha256(f"{wid}:{ep}:{sn}:{summary[:80]}".encode("utf-8")).hexdigest()[:20]
            )
            cleaned.append(
                {
                    "scene_id": sid,
                    "work_id": wid,
                    "anilist_id": int(al_id) if al_id else None,
                    "title": str(sc.get("title") or "Unknown Anime"),
                    "episode_number": int(ep) if ep is not None else None,
                    "scene_number": int(sn) if sn is not None else None,
                    "timestamp_range": str(sc.get("timestamp_range") or ""),
                    "summary": summary,
                }
            )
            texts.append(f"{cleaned[-1]['title']} Ep {ep}: {summary}"[: self.cfg.max_context_chars])
        vectors = self.models.encode_texts(texts, is_query=False)
        n = self.store.upsert_scenes(cleaned, vectors)
        return {"indexed_scenes": n, "total_scenes": self.store.stats()["scenes_count"]}

    def sync_from_anilist_ids(self, anilist_ids: Sequence[int], media_type: str = "ANIME") -> Dict[str, Any]:
        """Optional helper to fetch public metadata from AniList GraphQL (client-side only, no AAR cloud!)."""
        ids = sorted({int(x) for x in anilist_ids if int(x) > 0})
        if not ids:
            return {"indexed": 0, "skipped_unchanged": 0, "fetched": 0}
        fetched: List[Dict[str, Any]] = []
        gql = """
        query ($ids: [Int], $type: MediaType) {
          Page(perPage: 50) {
            media(id_in: $ids, type: $type) {
              id idMal type format seasonYear averageScore popularity isAdult
              title { userPreferred romaji english }
              description(asHtml: false)
              genres
              tags { name isMediaSpoiler }
              coverImage { large medium }
            }
          }
        }
        """
        for i in range(0, len(ids), 50):
            chunk = ids[i : i + 50]
            req = urllib.request.Request(
                "https://graphql.anilist.co",
                data=json.dumps({"query": gql, "variables": {"ids": chunk, "type": media_type.upper()}}).encode("utf-8"),
                headers={"Content-Type": "application/json", "User-Agent": "AAR-Local-Seanime/0.1"},
            )
            with urllib.request.urlopen(req, timeout=20) as r:
                data = json.loads(r.read().decode("utf-8"))
                fetched.extend(((data.get("data") or {}).get("Page") or {}).get("media") or [])
        res = self.index_works(fetched)
        res["fetched"] = len(fetched)
        return res
