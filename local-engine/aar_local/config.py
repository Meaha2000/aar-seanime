"""Configuration model for the AAR Local Offline Engine."""

from __future__ import annotations

import json
import os
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any, Dict, List

VALID_EMBED_SIZES = ("0.6b", "4b")
VALID_PRECISIONS = ("fp16", "fp8")
VALID_DIMS = (512, 1024, 2560)
VALID_DEVICES = ("auto", "cpu", "cuda", "dml", "mps", "rocm")
VALID_VECTOR_BACKENDS = ("sqlite", "qdrant")
VALID_MODEL_BACKENDS = ("auto", "aar_local", "lexical_hash")


@dataclass
class LocalEngineConfig:
    """All tunable settings for local offline inference & vector storage."""

    # Network (strictly localhost by default!)
    host: str = "127.0.0.1"
    port: int = 43220

    # Storage paths
    data_dir: str = field(default_factory=lambda: str(Path.cwd() / "local_data"))
    sqlite_filename: str = "aar_local.sqlite3"
    vector_backend: str = "qdrant"  # "qdrant" (embedded disk) | "sqlite" (auto-fallback if qdrant-client missing)
    qdrant_url: str = ""  # empty = embedded local path under data_dir/qdrant
    qdrant_collection: str = "aar_local_works"
    qdrant_api_key: str = ""

    # Model settings (aligned with official `aarecords.models`)
    model_backend: str = "auto"  # "auto" | "aar_local" | "lexical_hash"
    embed_size: str = "0.6b"  # "0.6b" | "4b"
    embed_precision: str = "fp16"  # "fp16" | "fp8"
    embed_dim: int = 512  # Matryoshka: 512 | 1024 (for 0.6b), 1024 | 2560 (for 4b)
    rerank_enabled: bool = False  # OFF by default on CPU for speed & low RAM
    rerank_size: str = "0.6b"
    rerank_precision: str = "fp16"
    rerank_top_k: int = 20
    device: str = "auto"  # "auto" | "cpu" | "cuda" | "dml" | "mps" | "rocm"
    auto_gpu_fallback: bool = True  # fall back to CPU automatically if VRAM insufficient or GPU errors
    model_cache_dir: str = ""
    hf_token: str = ""

    # Context & Resource limits (tailored for local desktop machines)
    max_context_chars: int = 1024
    max_query_chars: int = 384
    batch_size: int = 16
    idle_unload_seconds: int = 600  # 0 = never unload automatically

    # Hybrid Search defaults
    default_mode: str = "hybrid"  # "hybrid" | "vector" | "keyword"
    rrf_k: int = 60
    dense_weight: float = 0.72
    keyword_weight: float = 0.28
    max_limit: int = 50
    max_works_cap: int = 50000

    # Security / CORS (loopback origins only)
    allowed_origins: List[str] = field(
        default_factory=lambda: [
            "http://127.0.0.1:43211",
            "http://localhost:43211",
            "http://127.0.0.1",
            "http://localhost",
        ]
    )

    def sqlite_path(self) -> Path:
        p = Path(self.data_dir)
        p.mkdir(parents=True, exist_ok=True)
        return p / self.sqlite_filename

    def qdrant_local_path(self) -> Path:
        p = Path(self.data_dir) / "qdrant"
        p.mkdir(parents=True, exist_ok=True)
        return p

    def config_file_path(self) -> Path:
        p = Path(self.data_dir)
        p.mkdir(parents=True, exist_ok=True)
        return p / "config.json"

    def validate(self) -> None:
        if self.embed_size not in VALID_EMBED_SIZES:
            raise ValueError(f"embed_size must be one of {VALID_EMBED_SIZES}")
        if self.embed_precision not in VALID_PRECISIONS:
            raise ValueError(f"embed_precision must be one of {VALID_PRECISIONS}")
        if self.rerank_size not in VALID_EMBED_SIZES:
            raise ValueError(f"rerank_size must be one of {VALID_EMBED_SIZES}")
        if self.rerank_precision not in VALID_PRECISIONS:
            raise ValueError(f"rerank_precision must be one of {VALID_PRECISIONS}")
        if self.embed_size == "0.6b" and self.embed_dim not in (512, 1024):
            raise ValueError("embed_dim for 0.6b must be 512 or 1024")
        if self.embed_size == "4b" and self.embed_dim not in (1024, 2560):
            raise ValueError("embed_dim for 4b must be 1024 or 2560")
        if self.device not in VALID_DEVICES:
            raise ValueError(f"device must be one of {VALID_DEVICES}")
        if self.vector_backend not in VALID_VECTOR_BACKENDS:
            raise ValueError(f"vector_backend must be one of {VALID_VECTOR_BACKENDS}")
        if self.model_backend not in VALID_MODEL_BACKENDS:
            raise ValueError(f"model_backend must be one of {VALID_MODEL_BACKENDS}")
        if not (128 <= int(self.max_context_chars) <= 8192):
            raise ValueError("max_context_chars must be between 128 and 8192")
        if not (64 <= int(self.max_query_chars) <= 2048):
            raise ValueError("max_query_chars must be between 64 and 2048")
        if not (1 <= int(self.batch_size) <= 256):
            raise ValueError("batch_size must be between 1 and 256")
        if not (0 <= int(self.port) <= 65535):
            raise ValueError("port must be between 0 and 65535")

    def to_public_dict(self) -> Dict[str, Any]:
        d = asdict(self)
        d.pop("hf_token", None)
        d.pop("qdrant_api_key", None)
        d["has_hf_token"] = bool(self.hf_token)
        return d

    def update_from_dict(self, patch: Dict[str, Any]) -> None:
        mutable = {
            "vector_backend",
            "qdrant_url",
            "qdrant_collection",
            "model_backend",
            "embed_size",
            "embed_precision",
            "embed_dim",
            "rerank_enabled",
            "rerank_size",
            "rerank_precision",
            "rerank_top_k",
            "device",
            "auto_gpu_fallback",
            "max_context_chars",
            "max_query_chars",
            "batch_size",
            "idle_unload_seconds",
            "default_mode",
            "dense_weight",
            "keyword_weight",
        }
        snapshot = asdict(self)
        for k, v in patch.items():
            if k not in mutable or v is None:
                continue
            if k in ("embed_dim", "rerank_top_k", "max_context_chars", "max_query_chars", "batch_size", "idle_unload_seconds"):
                v = int(v)
            elif k in ("dense_weight", "keyword_weight"):
                v = float(v)
            elif k in ("rerank_enabled", "auto_gpu_fallback"):
                v = bool(v)
            else:
                v = str(v).strip().lower() if k not in ("qdrant_url", "qdrant_collection") else str(v).strip()
            setattr(self, k, v)
        try:
            self.validate()
        except Exception:
            for k, v in snapshot.items():
                setattr(self, k, v)
            raise

    def save(self) -> None:
        fp = self.config_file_path()
        data = asdict(self)
        data.pop("hf_token", None)
        data.pop("qdrant_api_key", None)
        fp.write_text(json.dumps(data, indent=2), encoding="utf-8")

    @classmethod
    def load(cls, data_dir: str | None = None, **overrides: Any) -> "LocalEngineConfig":
        base_dir = data_dir or os.getenv("AAR_LOCAL_DATA_DIR") or str(Path.cwd() / "local_data")
        cfg = cls(data_dir=base_dir)
        cfg_file = Path(base_dir) / "config.json"
        if cfg_file.exists():
            try:
                saved = json.loads(cfg_file.read_text(encoding="utf-8"))
                if isinstance(saved, dict):
                    cfg.update_from_dict(saved)
            except Exception:
                pass
        # Env overrides
        env_map = {
            "AAR_LOCAL_HOST": "host",
            "AAR_LOCAL_PORT": ("port", int),
            "AAR_LOCAL_VECTOR_BACKEND": "vector_backend",
            "AAR_LOCAL_QDRANT_URL": "qdrant_url",
            "AAR_LOCAL_QDRANT_COLLECTION": "qdrant_collection",
            "AAR_LOCAL_QDRANT_API_KEY": "qdrant_api_key",
            "AAR_LOCAL_MODEL_BACKEND": "model_backend",
            "AAR_LOCAL_EMBED_SIZE": "embed_size",
            "AAR_LOCAL_EMBED_PRECISION": "embed_precision",
            "AAR_LOCAL_EMBED_DIM": ("embed_dim", int),
            "AAR_LOCAL_DEVICE": "device",
            "AAR_LOCAL_MAX_CONTEXT_CHARS": ("max_context_chars", int),
            "AAR_LOCAL_RERANK": ("rerank_enabled", lambda s: s.lower() in ("1", "true", "yes")),
            "AAR_LOCAL_HF_TOKEN": "hf_token",
        }
        for env_key, spec in env_map.items():
            raw = os.getenv(env_key)
            if raw is None or raw == "":
                continue
            if isinstance(spec, tuple):
                attr, cast = spec
                setattr(cfg, attr, cast(raw))
            else:
                setattr(cfg, spec, raw)
        for k, v in overrides.items():
            if v is not None and hasattr(cfg, k):
                setattr(cfg, k, v)
        cfg.validate()
        return cfg
