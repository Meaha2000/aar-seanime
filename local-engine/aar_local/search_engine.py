"""Local Hybrid Search + Multi-Seed Recommendation Engine matching AAR V2 API schemas."""

from __future__ import annotations

import math
import time
from typing import Any, Dict, List, Optional, Sequence, Tuple

from .config import LocalEngineConfig
from .embeddings import LocalModelManager
from .store import QdrantVectorStore, SQLiteVectorStore, _cosine_dot, matches_scope


def _format_work_result(work: Dict[str, Any], score: float, shared_tags: Optional[List[str]] = None) -> Dict[str, Any]:
    return {
        "work_id": work["work_id"],
        "anilist_id": work.get("anilist_id"),
        "mal_id": work.get("mal_id"),
        "type": work.get("type", "anime"),
        "format": work.get("format", ""),
        "title": work.get("title", "Untitled"),
        "title_english": work.get("title_english") or None,
        "release_year": work.get("release_year"),
        "score": work.get("score"),
        "final_score": round(max(0.0, min(1.0, float(score))), 4),
        "image_url": work.get("image_url") or None,
        "genres": work.get("genres") or [],
        "tags": work.get("tags") or [],
        "shared_tags": shared_tags or [],
        "synopsis": (work.get("synopsis") or "")[:360],
    }


def _avg_norm_vector(vecs: Sequence[Sequence[float]]) -> Optional[List[float]]:
    if not vecs:
        return None
    dim = len(vecs[0])
    acc = [0.0] * dim
    valid = 0
    for v in vecs:
        if len(v) != dim:
            continue
        for i in range(dim):
            acc[i] += float(v[i])
        valid += 1
    if valid == 0:
        return None
    norm = math.sqrt(sum(x * x for x in acc))
    if norm <= 1e-12:
        return None
    return [x / norm for x in acc]


class LocalSearchEngine:
    def __init__(
        self,
        cfg: LocalEngineConfig,
        models: LocalModelManager,
        store: SQLiteVectorStore | QdrantVectorStore,
    ) -> None:
        self.cfg = cfg
        self.models = models
        self.store = store

    def search(self, body: Dict[str, Any]) -> Dict[str, Any]:
        t0 = time.perf_counter()
        query = str(body.get("question") or body.get("q") or "").strip()
        if not query:
            raise ValueError("Missing 'question' query.")
        limit = max(1, min(int(body.get("limit") or 14), self.cfg.max_limit))
        mode = str(body.get("mode") or self.cfg.default_mode).strip().lower()
        if mode not in ("hybrid", "vector", "keyword"):
            mode = "hybrid"
        include_adult = bool(body.get("nsfw") or body.get("include_adult") or False)
        use_rerank = bool(body["rerank"]) if "rerank" in body else self.cfg.rerank_enabled
        scope: Dict[str, Any] = dict(body.get("scope") or {})
        if body.get("required_ids") and not scope.get("required_ids"):
            scope["required_ids"] = body["required_ids"]

        all_rows = self.store.get_all_works(with_vectors=(mode != "keyword"))
        if not all_rows:
            return {
                "query": query,
                "mode": mode,
                "backend": "local",
                "total": 0,
                "latency_ms": round((time.perf_counter() - t0) * 1000, 2),
                "results": [],
                "message": "Local index is empty. Sync your Seanime library or index works first.",
            }

        by_id: Dict[str, Dict[str, Any]] = {}
        vec_by_id: Dict[str, List[float]] = {}
        for w, v in all_rows:
            if not matches_scope(w, scope, include_adult):
                continue
            by_id[w["work_id"]] = w
            if v is not None:
                vec_by_id[w["work_id"]] = v

        if not by_id:
            return {
                "query": query,
                "mode": mode,
                "backend": "local",
                "total": 0,
                "latency_ms": round((time.perf_counter() - t0) * 1000, 2),
                "results": [],
            }

        dense_scores: Dict[str, float] = {}
        dense_ranked: List[str] = []
        if mode in ("hybrid", "vector"):
            q_vec = self.models.encode_texts([query], is_query=True)[0]
            if isinstance(self.store, QdrantVectorStore):
                q_hits = self.store.query_dense(q_vec, limit=max(limit * 8, 120))
                pairs = [(wid, sc) for wid, sc in q_hits if wid in by_id]
            else:
                pairs = []
                for wid, v in vec_by_id.items():
                    if len(v) == len(q_vec):
                        pairs.append((wid, _cosine_dot(q_vec, v)))
                pairs.sort(key=lambda x: x[1], reverse=True)
            for wid, sc in pairs:
                dense_scores[wid] = sc
                dense_ranked.append(wid)

        kw_ranked: List[str] = []
        kw_scores: Dict[str, float] = {}
        if mode in ("hybrid", "keyword"):
            for wid, sc in self.store.keyword_search_works(query, limit=max(limit * 8, 120)):
                if wid in by_id:
                    kw_scores[wid] = sc
                    kw_ranked.append(wid)

        # Reciprocal Rank Fusion (for hybrid) or direct ranking
        combined: Dict[str, float] = {}
        if mode == "vector":
            combined = dict(dense_scores)
        elif mode == "keyword":
            max_kw = max(kw_scores.values(), default=1.0) or 1.0
            combined = {wid: sc / max_kw for wid, sc in kw_scores.items()}
        else:
            k_rrf = float(self.cfg.rrf_k)
            dw = float(self.cfg.dense_weight)
            kw_w = float(self.cfg.keyword_weight)
            for rank, wid in enumerate(dense_ranked, start=1):
                combined[wid] = combined.get(wid, 0.0) + dw * (1.0 / (k_rrf + rank))
            for rank, wid in enumerate(kw_ranked, start=1):
                combined[wid] = combined.get(wid, 0.0) + kw_w * (1.0 / (k_rrf + rank))
            # Normalize to readable 0..1 similarity blended with true cosine
            max_rrf = (dw + kw_w) * (1.0 / (k_rrf + 1.0))
            for wid in list(combined.keys()):
                rrf_n = combined[wid] / max_rrf if max_rrf > 0 else 0.0
                cos_n = max(0.0, dense_scores.get(wid, 0.0))
                combined[wid] = 0.65 * cos_n + 0.35 * rrf_n

        ranked_ids = [wid for wid, _ in sorted(combined.items(), key=lambda x: x[1], reverse=True)]

        # Optional local cross-encoder rerank over top candidates
        if use_rerank and ranked_ids:
            cand_ids = ranked_ids[: max(limit, min(self.cfg.rerank_top_k, len(ranked_ids)))]
            docs = [by_id[wid].get("document_text") or by_id[wid]["title"] for wid in cand_ids]
            rr_hits = self.models.rerank(query, docs, top_k=len(cand_ids))
            reranked_ids: List[str] = []
            for h in rr_hits:
                idx = h["index"]
                if 0 <= idx < len(cand_ids):
                    wid = cand_ids[idx]
                    reranked_ids.append(wid)
                    base_sc = max(0.0, min(1.0, combined.get(wid, 0.0)))
                    combined[wid] = 0.55 * base_sc + 0.45 * max(0.0, min(1.0, h["score"]))
            ranked_ids = reranked_ids + [w for w in ranked_ids if w not in set(reranked_ids)]

        results = [_format_work_result(by_id[wid], combined.get(wid, 0.0)) for wid in ranked_ids[:limit]]
        return {
            "query": query,
            "mode": mode,
            "backend": "local",
            "rerank_backend": self.models._active_rerank_backend if use_rerank else "disabled",
            "total": len(results),
            "latency_ms": round((time.perf_counter() - t0) * 1000, 2),
            "results": results,
        }

    def recommend(self, body: Dict[str, Any]) -> Dict[str, Any]:
        t0 = time.perf_counter()
        seed_ids = list(body.get("seed_work_ids") or [])
        if not seed_ids:
            raise ValueError("seed_work_ids is required.")
        neg_ids = list(body.get("negative_work_ids") or [])
        limit = max(1, min(int(body.get("limit") or 14), self.cfg.max_limit))
        include_adult = bool(body.get("include_adult") or False)
        use_tags = bool(body.get("use_tags", False))
        scope: Dict[str, Any] = dict(body.get("scope") or {})
        if body.get("target_scope") and not scope.get("types"):
            scope["types"] = [str(body["target_scope"]).strip().lower()]
        if body.get("required_ids") and not scope.get("required_ids"):
            scope["required_ids"] = body["required_ids"]
        if body.get("exclude_ids") and not scope.get("exclude_ids"):
            scope["exclude_ids"] = body["exclude_ids"]

        seed_rows = self.store.resolve_works_by_tokens(seed_ids)
        if not seed_rows:
            return {
                "seed_work_ids": seed_ids,
                "target_scope": body.get("target_scope"),
                "backend": "local",
                "total": 0,
                "latency_ms": round((time.perf_counter() - t0) * 1000, 2),
                "recommendations": [],
            }
        neg_rows = self.store.resolve_works_by_tokens(neg_ids) if neg_ids else []

        seed_wids = {w["work_id"] for w, _ in seed_rows}
        neg_wids = {w["work_id"] for w, _ in neg_rows}
        seed_tags = {t.lower() for w, _ in seed_rows for t in (w.get("tags") or []) + (w.get("genres") or [])}

        pos_centroid = _avg_norm_vector([v for _, v in seed_rows if v])
        neg_centroid = _avg_norm_vector([v for _, v in neg_rows if v])
        if pos_centroid is None:
            raise ValueError("Seed works have no local embeddings.")

        all_rows = self.store.get_all_works(with_vectors=True)
        scored: List[Tuple[float, Dict[str, Any], List[str]]] = []
        for w, v in all_rows:
            wid = w["work_id"]
            if wid in seed_wids or wid in neg_wids or v is None:
                continue
            if not matches_scope(w, scope, include_adult):
                continue
            if len(v) != len(pos_centroid):
                continue
            pos_sim = _cosine_dot(pos_centroid, v)
            neg_sim = _cosine_dot(neg_centroid, v) if neg_centroid and len(neg_centroid) == len(v) else 0.0
            vsim = pos_sim - 0.35 * max(0.0, neg_sim)

            w_tags = list(w.get("tags") or []) + list(w.get("genres") or [])
            shared = [t for t in w_tags if t.lower() in seed_tags]
            if use_tags and seed_tags and w_tags:
                w_low = {t.lower() for t in w_tags}
                jacc = len(seed_tags & w_low) / max(1, len(seed_tags | w_low))
                final_sc = 0.90 * vsim + 0.10 * jacc
            else:
                final_sc = vsim
            scored.append((final_sc, w, list(dict.fromkeys(shared))[:8]))

        scored.sort(key=lambda x: x[0], reverse=True)
        items = [_format_work_result(w, max(0.0, sc), sh) for sc, w, sh in scored[:limit]]
        return {
            "seed_work_ids": seed_ids,
            "target_scope": body.get("target_scope"),
            "backend": "local",
            "total": len(items),
            "latency_ms": round((time.perf_counter() - t0) * 1000, 2),
            "recommendations": items,
        }

    def advanced_search_scenes(
        self,
        query: str,
        *,
        work_id: Optional[str] = None,
        episode_number: Optional[int] = None,
        limit: int = 8,
    ) -> Dict[str, Any]:
        t0 = time.perf_counter()
        if not query.strip():
            raise ValueError("Missing query 'q'.")
        q_vec = self.models.encode_texts([query], is_query=True)[0]
        hits = self.store.search_scenes(
            q_vec,
            query,
            work_id=work_id,
            episode_number=episode_number,
            limit=max(1, min(int(limit), self.cfg.max_limit)),
        )
        return {
            "query": query,
            "backend": "local",
            "total": len(hits),
            "latency_ms": round((time.perf_counter() - t0) * 1000, 2),
            "results": hits,
        }
