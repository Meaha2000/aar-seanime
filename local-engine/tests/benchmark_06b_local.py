"""Live benchmark for AAR-AnimeEmbed 0.6B & AAR-AnimeRerank 0.6B (FP16 vs FP8)
on AMD Radeon RX 5500 XT (DirectML) and CPU (Intel i5-10400F).

All downloads stay inside O:\\...\\local-engine\\hf_cache (0 bytes on C:!).
"""

from __future__ import annotations

import gc
import math
import os
import sys
import time
from pathlib import Path

BASE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE))
os.environ.setdefault("HF_HOME", str(BASE / "hf_cache"))
os.environ.setdefault("TMP", str(BASE / "tmp"))
os.environ.setdefault("TEMP", str(BASE / "tmp"))

import numpy as np
from aar_local.embeddings import (
    EMBED_REPO,
    RERANK_REPO,
    CrossPlatformAnimeEmbed,
    CrossPlatformAnimeRerank,
    check_aar_local_available,
    download_variant_dir,
)

DOCS = [
    ("Frieren", "Sousou no Frieren (TV 2023). Genres: Adventure, Drama, Fantasy. An immortal elf mage reflects on mortality, grief, and old memories while traveling with a young human apprentice after defeating the Demon King."),
    ("Steins;Gate", "Steins;Gate (TV 2011). Genres: Sci-Fi, Thriller, Drama. An eccentric scientist accidentally builds a microwave time machine and gets trapped in a dark psychological time loop desperately trying to save his friends."),
    ("Monster", "Monster (TV 2004). Genres: Mystery, Psychological, Thriller. A brilliant Japanese neurosurgeon chases a charismatic sociopath across Germany after saving his life as a boy."),
    ("Majo no Tabitabi", "Wandering Witch: The Journey of Elaina (TV 2020). Genres: Adventure, Fantasy. A young traveling witch explores diverse fantasy towns, witnessing bittersweet and sometimes dark magical stories."),
    ("Rokudenashi", "Akashic Records of Bastard Magic Instructor (TV 2017). Genres: Action, Fantasy, School. A lazy substitute magic teacher at a royal academy is secretly an overpowered former assassin."),
    ("Tensei Slime", "That Time I Got Reincarnated as a Slime (TV 2018). Genres: Action, Adventure, Fantasy, Isekai. An office worker is reborn in a fantasy world as an overpowered slime and builds a peaceful nation of monsters."),
    ("Kaguya-sama", "Kaguya-sama: Love is War (TV 2019). Genres: Comedy, Romance, Psychological. Two proud student council geniuses wage hilarious mind games to force the other to confess love first."),
    ("Mushishi", "Mushishi (TV 2005). Genres: Adventure, Fantasy, Mystery, Slice of Life. A calm wandering scholar investigates mysterious invisible lifeforms called Mushi across quiet rural villages."),
    ("Bocchi the Rock", "Bocchi the Rock! (TV 2022). Genres: Comedy, Music, Slice of Life. A painfully shy anxious girl who plays electric guitar alone in her closet joins a quirky indie rock band."),
    ("ERASED", "Boku dake ga Inai Machi / ERASED (TV 2016). Genres: Mystery, Psychological, Thriller. A struggling manga artist leaps back 18 years into his childhood body to prevent a classmate's murder and save his friends."),
]

QUERIES = [
    ("EN_vague_frieren", "immortal elf mage traveling after the hero party dies", "Frieren"),
    ("EN_rokudenashi", "lazy substitute magic teacher is actually overpowered assassin", "Rokudenashi"),
    ("EN_timeloop", "scientist trapped in time loop trying to save friends", "Steins;Gate"),
    ("AR_erased", "انمي عن شاب يرجع بالزمن لينقذ اصدقائه", "ERASED"),
    ("JP_bocchi", "陰キャの少女がギターでバンドを組むアニメ", "Bocchi the Rock"),
]


def dir_size_mb(p: Path) -> float:
    return sum(f.stat().st_size for f in p.rglob("*") if f.is_file()) / (1024 * 1024)


def run_embed_bench(variant: str, vdir: Path, device: str, dtype_pref: str, dim: int = 512):
    t0 = time.perf_counter()
    emb = CrossPlatformAnimeEmbed(vdir, device=device, dtype_pref=dtype_pref)
    load_s = time.perf_counter() - t0

    doc_texts = [t for _, t in DOCS]
    q_texts = [q for _, q, _ in QUERIES]

    # Warmup
    _ = emb.encode(["warmup query"], is_query=True, dim=dim, max_length=128, batch_size=1)

    t1 = time.perf_counter()
    d_vecs = np.asarray(emb.encode(doc_texts, is_query=False, dim=dim, max_length=192, batch_size=2), dtype=np.float32)
    doc_ms = (time.perf_counter() - t1) * 1000

    t2 = time.perf_counter()
    q_vecs = np.asarray(emb.encode(q_texts, is_query=True, dim=dim, max_length=128, batch_size=1), dtype=np.float32)
    q_ms = (time.perf_counter() - t2) * 1000

    hits = 0
    details = []
    for qi, (ql, _, expected) in enumerate(QUERIES):
        sims = d_vecs @ q_vecs[qi]
        top_idx = int(np.argmax(sims))
        got = DOCS[top_idx][0]
        ok = got == expected
        hits += int(ok)
        details.append((ql, got, round(float(sims[top_idx]), 4), ok))

    print(
        f"  [EMBED {variant:10s} | {device:3s}/{dtype_pref:4s}] "
        f"load={load_s:.2f}s | 10docs={doc_ms:.0f}ms ({10000/max(doc_ms,1):.1f} d/s) | "
        f"query_avg={q_ms/len(QUERIES):.0f}ms | Top1={hits}/{len(QUERIES)}"
        f"{' [HAS_NAN!]' if (not np.isfinite(d_vecs).all() or not np.isfinite(q_vecs).all()) else ''}"
    )
    for ql, got, sc, ok in details:
        print(f"     {'OK' if ok else 'MISS'} {ql:18s} -> {got:16s} ({sc:.4f})")

    del emb
    gc.collect()
    return d_vecs, q_vecs, hits, doc_ms, q_ms / len(QUERIES), load_s


def run_rerank_bench(variant: str, vdir: Path, device: str, dtype_pref: str):
    t0 = time.perf_counter()
    rr = CrossPlatformAnimeRerank(vdir, device=device, dtype_pref=dtype_pref)
    load_s = time.perf_counter() - t0

    docs = [t for _, t in DOCS[:5]]
    # Warmup
    _ = rr.rerank("magic school", [docs[0]], max_length=256)

    q_tests = [
        ("lazy substitute magic teacher is actually overpowered assassin", "Rokudenashi"),
        ("immortal elf mage traveling after the hero party dies", "Frieren"),
    ]
    all_scores = []
    hits = 0
    total_ms = 0.0
    for q_txt, exp in q_tests:
        t1 = time.perf_counter()
        ranked = rr.rerank(q_txt, docs, max_length=256)
        ms = (time.perf_counter() - t1) * 1000
        total_ms += ms
        top_name = DOCS[ranked[0]["index"]][0]
        hits += int(top_name == exp)
        by_idx = [0.0] * len(docs)
        for r in ranked:
            by_idx[r["index"]] = r["score"]
        all_scores.append(by_idx)
        print(f"     {exp:12s} -> Top1={top_name:12s} (score={ranked[0]['score']:.4f}, {ms:.0f}ms for 5 docs)")

    print(
        f"  [RERANK {variant:9s} | {device:3s}/{dtype_pref:4s}] "
        f"load={load_s:.2f}s | avg_5docs={total_ms/len(q_tests):.0f}ms | Top1={hits}/{len(q_tests)}"
        f"{' [HAS_NAN!]' if not np.isfinite(np.asarray(all_scores, dtype=np.float32)).all() else ''}"
    )
    del rr
    gc.collect()
    return np.asarray(all_scores, dtype=np.float32), hits, total_ms / len(q_tests), load_s


def main() -> None:
    print("=== SYSTEM CHECK ===")
    print(check_aar_local_available())

    cache_dir = str(BASE / "hf_cache")
    print("\n=== DOWNLOADING ALL 4 CHECKPOINTS (0.6B FP16 & FP8) TO O: ===")
    paths = {}
    for label, repo, pr in [
        ("embed_fp16", EMBED_REPO, "fp16"),
        ("embed_fp8", EMBED_REPO, "fp8"),
        ("rerank_fp16", RERANK_REPO, "fp16"),
        ("rerank_fp8", RERANK_REPO, "fp8"),
    ]:
        t0 = time.perf_counter()
        p = download_variant_dir(repo, "0.6b", pr, cache_dir=cache_dir)
        paths[label] = p
        print(f"  {label:12s}: {dir_size_mb(p):.1f} MB ({time.perf_counter()-t0:.1f}s) -> {p}")

    print("\n=== BENCHMARK 1: AAR-AnimeEmbed 0.6B (FP16 vs FP8, DirectML GPU vs CPU) ===")
    emb_results = {}
    for label, dev, dt in [
        ("embed_fp16", "cpu", "fp32"),
        ("embed_fp8", "cpu", "fp32"),
        ("embed_fp16", "dml", "fp16"),
        ("embed_fp8", "dml", "fp16"),
    ]:
        try:
            emb_results[f"{label}_{dev}"] = run_embed_bench(label, paths[label], dev, dt, dim=512)
        except Exception as e:
            print(f"  [EMBED {label} | {dev}] FAILED: {e}")

    if "embed_fp16_cpu" in emb_results and "embed_fp8_cpu" in emb_results:
        d16, q16 = emb_results["embed_fp16_cpu"][:2]
        d8, q8 = emb_results["embed_fp8_cpu"][:2]
        doc_cos = float(np.mean(np.sum(d16 * d8, axis=1)))
        q_cos = float(np.mean(np.sum(q16 * q8, axis=1)))
        print(f"\n  >> FP16 vs FP8 (CPU) Cosine Agreement: docs={doc_cos:.5f}, queries={q_cos:.5f}")

    if "embed_fp16_cpu" in emb_results and "embed_fp16_dml" in emb_results:
        d16c, q16c = emb_results["embed_fp16_cpu"][:2]
        d16g, q16g = emb_results["embed_fp16_dml"][:2]
        print(f"  >> CPU vs AMD DirectML (FP16) Cosine Agreement: docs={float(np.mean(np.sum(d16c*d16g,axis=1))):.5f}, queries={float(np.mean(np.sum(q16c*q16g,axis=1))):.5f}")

    print("\n=== BENCHMARK 2: AAR-AnimeRerank 0.6B (FP16 vs FP8, DirectML GPU vs CPU) ===")
    rr_results = {}
    for label, dev, dt in [
        ("rerank_fp16", "cpu", "fp32"),
        ("rerank_fp8", "cpu", "fp32"),
        ("rerank_fp16", "dml", "fp16"),
        ("rerank_fp8", "dml", "fp16"),
    ]:
        try:
            rr_results[f"{label}_{dev}"] = run_rerank_bench(label, paths[label], dev, dt)
        except Exception as e:
            print(f"  [RERANK {label} | {dev}] FAILED: {e}")

    if "rerank_fp16_cpu" in rr_results and "rerank_fp8_cpu" in rr_results:
        s16 = rr_results["rerank_fp16_cpu"][0].ravel()
        s8 = rr_results["rerank_fp8_cpu"][0].ravel()
        mae = float(np.mean(np.abs(s16 - s8)))
        corr = float(np.corrcoef(s16, s8)[0, 1]) if np.std(s16) > 0 and np.std(s8) > 0 else 1.0
        print(f"\n  >> Rerank FP16 vs FP8 (CPU): MAE={mae:.5f}, Pearson r={corr:.5f}")
    if "rerank_fp16_dml" in rr_results and "rerank_fp8_dml" in rr_results:
        s16 = rr_results["rerank_fp16_dml"][0].ravel()
        s8 = rr_results["rerank_fp8_dml"][0].ravel()
        if np.isfinite(s16).all() and np.isfinite(s8).all():
            mae = float(np.mean(np.abs(s16 - s8)))
            corr = float(np.corrcoef(s16, s8)[0, 1]) if np.std(s16) > 0 and np.std(s8) > 0 else 1.0
            print(f"  >> Rerank FP16 vs FP8 (DirectML): MAE={mae:.5f}, Pearson r={corr:.5f}")
    if "rerank_fp16_cpu" in rr_results and "rerank_fp16_dml" in rr_results:
        s16c = rr_results["rerank_fp16_cpu"][0].ravel()
        s16g = rr_results["rerank_fp16_dml"][0].ravel()
        if np.isfinite(s16c).all() and np.isfinite(s16g).all():
            mae = float(np.mean(np.abs(s16c - s16g)))
            corr = float(np.corrcoef(s16c, s16g)[0, 1]) if np.std(s16c) > 0 and np.std(s16g) > 0 else 1.0
            print(f"  >> Rerank CPU vs DirectML (FP16): MAE={mae:.5f}, Pearson r={corr:.5f}")


if __name__ == "__main__":
    main()
