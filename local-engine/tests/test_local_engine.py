"""Comprehensive test suite for AAR Local Offline Engine (unit + HTTP API + edge cases)."""

from __future__ import annotations

import json
import sys
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from aar_local.config import LocalEngineConfig
from aar_local.embeddings import LocalModelManager, lexical_hash_embed, lexical_rerank
from aar_local.indexer import LocalIndexer, build_document_text, normalize_work, strip_html
from aar_local.search_engine import LocalSearchEngine
from aar_local.server import create_server
from aar_local.store import SQLiteVectorStore, matches_scope

SAMPLE_WORKS = [
    {
        "anilist_id": 154587,
        "mal_id": 52991,
        "type": "ANIME",
        "format": "TV",
        "seasonYear": 2023,
        "averageScore": 91,
        "title": {"romaji": "Sousou no Frieren", "english": "Frieren: Beyond Journey's End"},
        "description": "<i>An immortal elf mage</i> reflects on memory, grief, and time after defeating the Demon King alongside her human party.",
        "genres": ["Adventure", "Drama", "Fantasy"],
        "tags": [{"name": "Elves"}, {"name": "Magic"}, {"name": "Slow Paced"}, {"name": "Secret Spoiler", "isMediaSpoiler": True}],
        "coverImage": {"large": "https://cdn.example.com/frieren.jpg"},
    },
    {
        "anilist_id": 9253,
        "mal_id": 9253,
        "type": "ANIME",
        "format": "TV",
        "seasonYear": 2011,
        "averageScore": 90,
        "title": {"romaji": "Steins;Gate", "english": "Steins;Gate"},
        "description": "An eccentric scientist invents a time travel microwave and struggles through a dark psychological thriller loop to save his friends.",
        "genres": ["Sci-Fi", "Thriller", "Drama"],
        "tags": [{"name": "Time Manipulation"}, {"name": "Time Travel"}, {"name": "Conspiracy"}],
    },
    {
        "anilist_id": 19,
        "mal_id": 19,
        "type": "ANIME",
        "format": "TV",
        "seasonYear": 2004,
        "averageScore": 89,
        "title": {"romaji": "Monster", "english": "Monster"},
        "description": "A brilliant neurosurgeon hunts a charismatic sociopath across Germany in a slow psychological thriller detective mystery.",
        "genres": ["Drama", "Mystery", "Psychological", "Thriller"],
        "tags": [{"name": "Crime"}, {"name": "Detective"}, {"name": "Noir"}],
    },
    {
        "anilist_id": 101280,
        "mal_id": 37430,
        "type": "ANIME",
        "format": "TV",
        "seasonYear": 2018,
        "averageScore": 81,
        "title": {"romaji": "Tensei shitara Slime Datta Ken", "english": "That Time I Got Reincarnated as a Slime"},
        "description": "An office worker is reincarnated into another fantasy world as an overpowered slime building a peaceful nation of monsters.",
        "genres": ["Action", "Adventure", "Comedy", "Fantasy"],
        "tags": [{"name": "Isekai"}, {"name": "Reincarnation"}, {"name": "Magic"}],
    },
    {
        "anilist_id": 112609,
        "mal_id": 40571,
        "type": "ANIME",
        "format": "TV",
        "seasonYear": 2020,
        "averageScore": 75,
        "title": {"romaji": "Majo no Tabitabi", "english": "Wandering Witch: The Journey of Elaina"},
        "description": "A young traveling witch mage journeys alone through fantasy towns encountering bittersweet magic stories.",
        "genres": ["Adventure", "Fantasy"],
        "tags": [{"name": "Witch"}, {"name": "Magic"}, {"name": "Episodic"}],
    },
    {
        "anilist_id": 135378,
        "mal_id": 141278,
        "type": "MANGA",
        "format": "MANGA",
        "seasonYear": 2021,
        "averageScore": 79,
        "title": {"romaji": "High Elf with a Long Life", "english": "High Elf with a Long Life"},
        "description": "Reincarnated as a long-lived immortal high elf, he leaves the forest to travel a fantasy world full of magic.",
        "genres": ["Adventure", "Fantasy", "Slice of Life"],
        "tags": [{"name": "Elves"}, {"name": "Isekai"}, {"name": "Reincarnation"}],
    },
    {
        "work_id": "local:no-anilist-1",
        "type": "MANGA",
        "title": "Orphan Manga Without AniList ID",
        "synopsis": "An elf magic story without any AniList identifier.",
        "genres": ["Fantasy"],
    },
    {
        "anilist_id": 999999,
        "type": "ANIME",
        "title": "Adult Restricted Sample",
        "synopsis": "Explicit adult content test entry.",
        "is_adult": True,
        "genres": ["Hentai"],
    },
]

SAMPLE_SCENES = [
    {
        "anilist_id": 154587,
        "title": "Sousou no Frieren",
        "episode_number": 1,
        "scene_number": 4,
        "timestamp_range": "00:12:10 - 00:14:20",
        "summary": "Frieren watches the meteor shower with Himmel and promises to meet again in fifty years.",
    },
    {
        "anilist_id": 154587,
        "title": "Sousou no Frieren",
        "episode_number": 2,
        "scene_number": 3,
        "timestamp_range": "00:08:00 - 00:09:45",
        "summary": "Frieren meets young Fern in the forest and begins teaching her magic spells.",
    },
    {
        "anilist_id": 9253,
        "title": "Steins;Gate",
        "episode_number": 12,
        "scene_number": 7,
        "timestamp_range": "00:19:00 - 00:21:15",
        "summary": "Okabe discovers the PhoneWave time leap machine after a sudden tragic attack at the lab.",
    },
]


class TestConfigAndUtils(unittest.TestCase):
    def test_config_validation_and_persistence(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            cfg = LocalEngineConfig.load(data_dir=td, embed_size="0.6b", embed_dim=512, max_context_chars=1024)
            cfg.save()
            reloaded = LocalEngineConfig.load(data_dir=td)
            self.assertEqual(reloaded.embed_dim, 512)
            self.assertEqual(reloaded.max_context_chars, 1024)

            with self.assertRaises(ValueError):
                cfg.update_from_dict({"embed_dim": 2560})  # invalid for 0.6b
            # Verify rollback kept previous valid config intact
            self.assertEqual(cfg.embed_dim, 512)

            with self.assertRaises(ValueError):
                cfg.update_from_dict({"max_context_chars": 32})

    def test_normalize_work_strips_html_and_spoilers(self) -> None:
        w = normalize_work(SAMPLE_WORKS[0])
        self.assertEqual(w["work_id"], "anilist:154587")
        self.assertEqual(w["type"], "anime")
        self.assertEqual(w["score"], 9.1)
        self.assertNotIn("<i>", w["synopsis"])
        self.assertNotIn("Secret Spoiler", w["tags"])
        doc = build_document_text(w, max_context_chars=128)
        self.assertLessEqual(len(doc), 128)
        self.assertEqual(strip_html("<b>hi</b>  there"), "hi there")

    def test_lexical_hash_embedding_normalized(self) -> None:
        v = lexical_hash_embed("time travel thriller", 512)
        self.assertEqual(len(v), 512)
        mag = sum(x * x for x in v) ** 0.5
        self.assertAlmostEqual(mag, 1.0, places=5)
        self.assertEqual(lexical_hash_embed("", 512), [0.0] * 512)

    def test_lexical_rerank_orders_best_match_first(self) -> None:
        ranked = lexical_rerank(
            "immortal elf mage",
            ["giant robot battles in space", "immortal elf mage traveling with memories", "cooking pasta in Italy"],
            top_k=3,
        )
        self.assertEqual(ranked[0]["index"], 1)


class TestStoreAndEngine(unittest.TestCase):
    def setUp(self) -> None:
        self._td = tempfile.TemporaryDirectory()
        self.cfg = LocalEngineConfig.load(
            data_dir=self._td.name,
            model_backend="lexical_hash",
            vector_backend="sqlite",
            embed_dim=512,
            max_context_chars=1024,
        )
        self.models = LocalModelManager(self.cfg)
        self.store = SQLiteVectorStore(self.cfg)
        self.indexer = LocalIndexer(self.cfg, self.models, self.store)
        self.engine = LocalSearchEngine(self.cfg, self.models, self.store)

    def tearDown(self) -> None:
        self.models.unload()
        self.store.close()
        self._td.cleanup()

    def test_incremental_indexing_skips_unchanged(self) -> None:
        r1 = self.indexer.index_works(SAMPLE_WORKS)
        self.assertEqual(r1["indexed"], len(SAMPLE_WORKS))
        self.assertEqual(r1["skipped_unchanged"], 0)
        r2 = self.indexer.index_works(SAMPLE_WORKS)
        self.assertEqual(r2["indexed"], 0)
        self.assertEqual(r2["skipped_unchanged"], len(SAMPLE_WORKS))
        r3 = self.indexer.index_works(SAMPLE_WORKS, force=True)
        self.assertEqual(r3["indexed"], len(SAMPLE_WORKS))

    def test_hybrid_vector_keyword_search_and_scopes(self) -> None:
        self.indexer.index_works(SAMPLE_WORKS)

        res = self.engine.search({"question": "immortal elf mage", "mode": "hybrid", "scope": {"types": ["anime"], "required_ids": ["anilist"]}, "limit": 5})
        self.assertEqual(res["results"][0]["anilist_id"], 154587)
        for item in res["results"]:
            self.assertEqual(item["type"], "anime")
            self.assertIsNotNone(item["anilist_id"])
            self.assertNotEqual(item["anilist_id"], 999999)  # adult filtered!

        # Time travel query
        tt = self.engine.search({"question": "time travel thriller loop", "mode": "vector", "scope": {"types": ["anime"]}})
        self.assertEqual(tt["results"][0]["anilist_id"], 9253)

        # Keyword-only query
        kw = self.engine.search({"question": "sociopath detective Germany", "mode": "keyword", "scope": {"types": ["anime"]}})
        self.assertEqual(kw["results"][0]["anilist_id"], 19)

        # Manga scope with required_ids hides orphan manga without anilist_id
        mg = self.engine.search({"question": "elf magic", "scope": {"types": ["manga"], "required_ids": ["anilist"]}})
        self.assertEqual(len(mg["results"]), 1)
        self.assertEqual(mg["results"][0]["anilist_id"], 135378)

        # Adult allowed only when explicitly requested
        ad = self.engine.search({"question": "adult content", "nsfw": True, "scope": {"adult": True}})
        self.assertEqual(ad["results"][0]["anilist_id"], 999999)

        # Rerank toggle works cleanly
        rr = self.engine.search({"question": "immortal elf mage", "rerank": True, "scope": {"types": ["anime"]}})
        self.assertEqual(rr["results"][0]["anilist_id"], 154587)

    def test_recommendations_positive_negative_and_exclude(self) -> None:
        self.indexer.index_works(SAMPLE_WORKS)
        rec = self.engine.recommend({
            "seed_work_ids": ["anilist:154587"],
            "target_scope": "anime",
            "required_ids": ["anilist"],
            "limit": 4,
        })
        ids = [r["anilist_id"] for r in rec["recommendations"]]
        self.assertNotIn(154587, ids)
        self.assertIn(112609, ids[:2])  # Wandering Witch matches Frieren!

        # Negative steering pushes Slime down / excludes it
        rec_neg = self.engine.recommend({
            "seed_work_ids": ["anilist:154587"],
            "negative_work_ids": ["anilist:101280"],
            "exclude_ids": ["anilist:112609"],
            "target_scope": "anime",
            "required_ids": ["anilist"],
        })
        ids_neg = [r["anilist_id"] for r in rec_neg["recommendations"]]
        self.assertNotIn(101280, ids_neg)
        self.assertNotIn(112609, ids_neg)

    def test_scene_indexing_and_scoped_lookup(self) -> None:
        self.indexer.index_scenes(SAMPLE_SCENES)
        res = self.engine.advanced_search_scenes("meteor shower promise", work_id="anilist:154587", limit=3)
        self.assertEqual(res["results"][0]["episode_number"], 1)
        ep2 = self.engine.advanced_search_scenes("magic forest", work_id="anilist:154587", episode_number=2, limit=3)
        self.assertEqual(len(ep2["results"]), 1)
        self.assertEqual(ep2["results"][0]["episode_number"], 2)


class TestLocalHTTPServer(unittest.TestCase):
    def setUp(self) -> None:
        self._td = tempfile.TemporaryDirectory()
        self.cfg = LocalEngineConfig.load(
            data_dir=self._td.name,
            host="127.0.0.1",
            port=0,  # ephemeral free port
            model_backend="lexical_hash",
            vector_backend="sqlite",
            embed_dim=512,
        )
        self.httpd, self.state = create_server(self.cfg)
        self.port = self.httpd.server_address[1]
        self.base = f"http://127.0.0.1:{self.port}"
        self._thr = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self._thr.start()

    def tearDown(self) -> None:
        self.httpd.shutdown()
        self.httpd.server_close()
        self.state.close()
        self._td.cleanup()

    def _req(self, method: str, path: str, body: dict | None = None):
        req = urllib.request.Request(
            self.base + path,
            data=json.dumps(body).encode("utf-8") if body is not None else None,
            method=method,
            headers={"Content-Type": "application/json", "Origin": "http://127.0.0.1:43211"},
        )
        with urllib.request.urlopen(req, timeout=10) as r:
            return r.status, json.loads(r.read().decode("utf-8")), dict(r.headers)

    def test_full_http_contract_with_aar_sdk_endpoints(self) -> None:
        st, h, hdrs = self._req("GET", "/health")
        self.assertEqual(st, 200)
        self.assertEqual(h["mode"], "local_offline")
        self.assertEqual(hdrs.get("Access-Control-Allow-Origin"), "http://127.0.0.1:43211")

        # Index works & scenes
        st, idx_res, _ = self._req("POST", "/local/index", {"works": SAMPLE_WORKS})
        self.assertEqual(st, 200)
        self.assertEqual(idx_res["indexed"], len(SAMPLE_WORKS))
        st, sc_res, _ = self._req("POST", "/local/index/scenes", {"scenes": SAMPLE_SCENES})
        self.assertEqual(sc_res["indexed_scenes"], len(SAMPLE_SCENES))

        # Balance check (mirrors AAR API /v2/balance)
        st, bal, _ = self._req("GET", "/v2/balance")
        self.assertEqual(st, 200)
        self.assertFalse(bal["quota_tracked"])
        self.assertEqual(bal["tier"], "local")

        # /v2/search
        st, sr, _ = self._req("POST", "/v2/search", {"question": "immortal elf mage", "scope": {"types": ["anime"], "required_ids": ["anilist"]}})
        self.assertEqual(st, 200)
        self.assertEqual(sr["results"][0]["anilist_id"], 154587)

        # /v2/recommend (POST + GET)
        st, rr, _ = self._req("POST", "/v2/recommend", {"seed_work_ids": ["anilist:154587"], "target_scope": "anime", "required_ids": ["anilist"], "limit": 3})
        self.assertEqual(st, 200)
        self.assertGreaterEqual(len(rr["recommendations"]), 2)
        st, rg, _ = self._req("GET", "/v2/recommend/anilist:154587?target_scope=anime&required_ids=anilist&limit=3")
        self.assertEqual(st, 200)
        self.assertEqual(rg["recommendations"][0]["anilist_id"], rr["recommendations"][0]["anilist_id"])

        # /advanced-search & /lore-ask
        st, sc, _ = self._req("GET", "/advanced-search?q=meets+Fern&work_id=anilist:154587&limit=3")
        self.assertEqual(st, 200)
        self.assertEqual(sc["results"][0]["episode_number"], 2)
        st, la, _ = self._req("POST", "/lore-ask", {"question": "meteor shower", "work_id": "anilist:154587"})
        self.assertEqual(st, 200)
        self.assertIn("Ep 1", la["answer"])

        # Live config update & validation
        st, cfg_ok, _ = self._req("POST", "/local/config", {"max_context_chars": 2048, "rerank_enabled": True})
        self.assertEqual(st, 200)
        self.assertEqual(cfg_ok["config"]["max_context_chars"], 2048)
        with self.assertRaises(urllib.error.HTTPError) as ctx:
            self._req("POST", "/local/config", {"embed_dim": 9999})
        self.assertEqual(ctx.exception.code, 400)

        # Unload & clear
        st, ul, _ = self._req("POST", "/local/unload", {})
        self.assertEqual(st, 200)
        st, cl, _ = self._req("POST", "/local/clear", {})
        self.assertEqual(cl["store"]["works_count"], 0)

        # Edge case: empty store search returns clean 200 with 0 results
        st, empty_sr, _ = self._req("POST", "/v2/search", {"question": "anything"})
        self.assertEqual(st, 200)
        self.assertEqual(empty_sr["total"], 0)

        # Edge cases: 400 on missing query / seeds, 404 on unknown route
        with self.assertRaises(urllib.error.HTTPError) as ctx:
            self._req("POST", "/v2/search", {"question": "   "})
        self.assertEqual(ctx.exception.code, 400)
        with self.assertRaises(urllib.error.HTTPError) as ctx:
            self._req("POST", "/v2/recommend", {"seed_work_ids": []})
        self.assertEqual(ctx.exception.code, 400)
        with self.assertRaises(urllib.error.HTTPError) as ctx:
            self._req("GET", "/does-not-exist")
        self.assertEqual(ctx.exception.code, 404)

    def test_multilingual_arabic_japanese_and_scope_filters(self) -> None:
        ar_works = [
            {
                "anilist_id": 7001,
                "type": "anime",
                "title": "Re:Zero Arabic Sample",
                "synopsis": "شاب يرجع بالزمن لينقذ اصدقائه في عالم خيالي مظلم",
                "genres": ["Drama", "Fantasy", "Thriller"],
                "release_year": 2016,
                "score": 8.2,
            },
            {
                "anilist_id": 7002,
                "type": "anime",
                "title": "Slice Sample 2024",
                "synopsis": "女の子が森で魔法を学ぶ穏やかな日常",
                "genres": ["Slice of Life", "Fantasy"],
                "release_year": 2024,
                "score": 6.5,
            },
        ]
        self._req("POST", "/local/index", {"works": ar_works})
        st, ar, _ = self._req("POST", "/v2/search", {"question": "يرجع بالزمن لينقذ اصدقائه"})
        self.assertEqual(st, 200)
        self.assertEqual(ar["results"][0]["anilist_id"], 7001)

        st, jp, _ = self._req("POST", "/v2/search", {"question": "魔法 森"})
        self.assertEqual(st, 200)
        self.assertEqual(jp["results"][0]["anilist_id"], 7002)

        # min_score + year range scope filters
        st, sc_filt, _ = self._req(
            "POST",
            "/v2/search",
            {"question": "fantasy", "scope": {"min_score": 8.0, "min_year": 2015, "max_year": 2020}},
        )
        self.assertEqual(st, 200)
        self.assertEqual([x["anilist_id"] for x in sc_filt["results"]], [7001])


if __name__ == "__main__":
    unittest.main(verbosity=2)
