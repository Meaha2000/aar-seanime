"""CLI entrypoint for running the AAR Local Offline Engine sidecar."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from .config import LocalEngineConfig
from .embeddings import check_aar_local_available
from .hardware import choose_torch_install_spec, detect_hardware, evaluate_model_fit
from .server import create_server


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="AAR Local Offline Engine for Seanime")
    sub = parser.add_subparsers(dest="cmd", required=True)

    p_serve = sub.add_parser("serve", help="Start the local AAR-compatible HTTP server")
    p_serve.add_argument("--host", default="127.0.0.1")
    p_serve.add_argument("--port", type=int, default=43220)
    p_serve.add_argument("--data-dir", default=None)
    p_serve.add_argument("--model-backend", choices=("auto", "aar_local", "lexical_hash"), default=None)
    p_serve.add_argument("--vector-backend", choices=("sqlite", "qdrant"), default=None)
    p_serve.add_argument("--qdrant-url", default=None)
    p_serve.add_argument("--embed-size", choices=("0.6b", "4b"), default=None)
    p_serve.add_argument("--embed-precision", choices=("fp16", "fp8"), default=None)
    p_serve.add_argument("--embed-dim", type=int, choices=(512, 1024, 2560), default=None)
    p_serve.add_argument("--max-context-chars", type=int, default=None)
    p_serve.add_argument("--device", choices=("auto", "cpu", "cuda", "dml", "mps", "rocm"), default=None)
    p_serve.add_argument("--rerank", action="store_true", default=None)

    p_check = sub.add_parser("check", help="Check installed local model dependencies & GPU hardware")
    p_check.add_argument("--data-dir", default=None)
    p_check.add_argument("--embed-size", choices=("0.6b", "4b"), default="0.6b")
    p_check.add_argument("--embed-precision", choices=("fp16", "fp8"), default="fp16")

    p_idx = sub.add_parser("index", help="Index a JSON or JSONL file of works into the local store")
    p_idx.add_argument("file", help="Path to .json or .jsonl file")
    p_idx.add_argument("--data-dir", default=None)
    p_idx.add_argument("--force", action="store_true")

    args = parser.parse_args(argv)

    if args.cmd == "check":
        hw = detect_hardware(args.data_dir)
        fit = evaluate_model_fit(args.embed_size, args.embed_precision, hw)
        spec = choose_torch_install_spec(hw)
        print(
            json.dumps(
                {
                    "deps": check_aar_local_available(),
                    "hardware": hw,
                    "model_fit": fit,
                    "install_spec": spec,
                },
                indent=2,
            )
        )
        return 0

    if args.cmd == "index":
        cfg = LocalEngineConfig.load(data_dir=args.data_dir)
        fp = Path(args.file)
        if not fp.exists():
            print(f"File not found: {fp}", file=sys.stderr)
            return 1
        raw = fp.read_text(encoding="utf-8").strip()
        works = [json.loads(line) for line in raw.splitlines() if line.strip()] if fp.suffix.lower() == ".jsonl" else json.loads(raw)
        if isinstance(works, dict):
            works = works.get("works") or [works]
        _, state = create_server(cfg)
        try:
            res = state.indexer.index_works(works, force=args.force)
            print(json.dumps(res, indent=2))
        finally:
            state.close()
        return 0

    cfg = LocalEngineConfig.load(
        data_dir=args.data_dir,
        host=args.host,
        port=args.port,
        model_backend=args.model_backend,
        vector_backend=args.vector_backend,
        qdrant_url=args.qdrant_url,
        embed_size=args.embed_size,
        embed_precision=args.embed_precision,
        embed_dim=args.embed_dim,
        max_context_chars=args.max_context_chars,
        device=args.device,
        rerank_enabled=args.rerank,
    )
    httpd, state = create_server(cfg)
    print(f"AAR Local Offline Engine listening on http://{cfg.host}:{cfg.port}")
    print(f"  data_dir       = {cfg.data_dir}")
    print(f"  vector_backend = {cfg.vector_backend}")
    print(f"  model_backend  = {cfg.model_backend} ({cfg.embed_size}/{cfg.embed_precision}, dim={cfg.embed_dim})")
    print(f"  max_context    = {cfg.max_context_chars} chars | rerank = {cfg.rerank_enabled}")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down...")
    finally:
        httpd.server_close()
        state.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
