"""Pluggable embedding & reranking layer for AAR Local Offline Engine.

Supports:
  1. Official open-weight `AARecords/AAR-AnimeEmbed` & `AARecords/AAR-AnimeRerank`
     (`0.6b` / `4b`, `fp16` / `fp8`, Matryoshka dims) on:
       - NVIDIA CUDA (native BF16 / FP8 Tensor Cores)
       - AMD / Intel Windows GPUs via **DirectML** (`torch-directml`, e.g. Radeon RX 5500 XT!)
       - CPU (FP32, with safe row-wise FP8 -> FP32 dequantization fallback for testing/disk savings)
  2. Zero-download `lexical_hash` fallback (English + Arabic + unspaced CJK bigrams).
"""

from __future__ import annotations

import gc
import hashlib
import importlib.util
import math
import os
import re
import threading
import time
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

from .config import LocalEngineConfig
from .hardware import choose_torch_install_spec, detect_hardware, evaluate_model_fit

EMBED_REPO = "AARecords/AAR-AnimeEmbed"
RERANK_REPO = "AARecords/AAR-AnimeRerank"
DEFAULT_EMBED_INSTRUCT = (
    "Given an anime, manga, lore scene, or character search query, retrieve the matching canon record."
)
RERANK_SYSTEM_PROMPT = (
    'Judge whether the Document meets the requirements based on the Query and the Instruct provided. '
    'Note that the answer can only be "yes" or "no".'
)
RERANK_DEFAULT_INSTRUCT = (
    "Given an anime, manga, lore scene, or character search query, judge whether the Document is the exact matching canon record."
)
RERANK_ASSISTANT_TAIL = "<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n"

_TOKEN_RE = re.compile(r"[a-z0-9\u0600-\u06ff]+|[\u3040-\u30ff\u4e00-\u9fff]+", re.UNICODE)
_CJK_RE = re.compile(r"^[\u3040-\u30ff\u4e00-\u9fff]+$")

_SYNONYMS: Dict[str, Tuple[str, ...]] = {
    "elf": ("elves", "elven", "immortal"),
    "mage": ("magic", "wizard", "witch", "sorcerer", "spell"),
    "magic": ("mage", "wizard", "witch", "sorcerer", "fantasy"),
    "assassin": ("killer", "hitman", "murder"),
    "time": ("loop", "travel", "temporal", "timeline", "rewind"),
    "travel": ("journey", "adventure", "road", "wandering"),
    "loop": ("time", "repeat", "rewind"),
    "school": ("academy", "highschool", "student", "classroom", "teacher"),
    "teacher": ("instructor", "professor", "sensei", "school"),
    "lazy": ("slacker", "laidback", "unmotivated", "idle"),
    "overpowered": ("strongest", "op", "invincible", "godlike", "powerful"),
    "detective": ("mystery", "crime", "investigate", "thriller"),
    "thriller": ("psychological", "suspense", "mystery", "dark"),
    "slime": ("monster", "reincarnated", "isekai"),
    "isekai": ("reincarnated", "another", "world", "transported"),
    "music": ("band", "song", "guitar", "concert", "idol"),
    "romance": ("love", "crush", "dating", "romantic"),
    "comedy": ("funny", "hilarious", "parody", "gag"),
    "horror": ("scary", "ghost", "supernatural", "gore", "creepy"),
    "sci": ("scifi", "science", "space", "futuristic", "cyberpunk"),
    "mecha": ("robot", "pilot", "gundam", "mech"),
    "healing": ("iyashikei", "relaxing", "cozy", "peaceful", "calm"),
}


def tokenize(text: str) -> List[str]:
    raw = _TOKEN_RE.findall((text or "").lower())
    out: List[str] = []
    for tok in raw:
        if _CJK_RE.match(tok):
            for i in range(len(tok)):
                out.append(tok[i])
                if i + 1 < len(tok):
                    out.append(tok[i : i + 2])
        else:
            out.append(tok)
    return out


def _hash_bucket(token: str, dim: int) -> Tuple[int, float]:
    digest = hashlib.blake2b(token.encode("utf-8"), digest_size=8).digest()
    raw = int.from_bytes(digest[:4], "little")
    sign = 1.0 if (digest[4] & 1) == 0 else -1.0
    return raw % dim, sign


def lexical_hash_embed(text: str, dim: int) -> List[float]:
    vec = [0.0] * dim
    toks = tokenize(text)
    if not toks:
        return vec
    counts: Dict[str, float] = {}
    for t in toks:
        counts[t] = counts.get(t, 0.0) + 1.0
        for syn in _SYNONYMS.get(t, ()):
            counts[f"syn:{syn}"] = counts.get(f"syn:{syn}", 0.0) + 0.35
    for tok, cnt in counts.items():
        w = 1.0 + math.log(cnt) if not tok.startswith("syn:") else cnt
        idx, sign = _hash_bucket(tok, dim)
        vec[idx] += sign * w
    for i in range(len(toks) - 1):
        idx, sign = _hash_bucket(f"bg:{toks[i]}_{toks[i + 1]}", dim)
        vec[idx] += sign * 0.7
    seen_cg = 0
    for t in toks:
        if len(t) >= 5 and seen_cg < 160:
            for j in range(len(t) - 3):
                idx, sign = _hash_bucket(f"cg:{t[j:j + 4]}", dim)
                vec[idx] += sign * 0.25
                seen_cg += 1
                if seen_cg >= 160:
                    break
    norm = math.sqrt(sum(x * x for x in vec))
    if norm > 1e-12:
        inv = 1.0 / norm
        vec = [x * inv for x in vec]
    return vec


def lexical_rerank(query: str, documents: Sequence[str], top_k: int) -> List[Dict[str, Any]]:
    q_toks = tokenize(query)
    q_set = set(q_toks)
    q_exp = set(q_set)
    for t in q_toks:
        q_exp.update(_SYNONYMS.get(t, ()))
    q_bgs = {f"{q_toks[i]} {q_toks[i + 1]}" for i in range(len(q_toks) - 1)}
    results: List[Dict[str, Any]] = []
    for idx, doc in enumerate(documents):
        d_toks = tokenize(doc)
        d_set = set(d_toks)
        d_bgs = {f"{d_toks[i]} {d_toks[i + 1]}" for i in range(len(d_toks) - 1)}
        if not q_exp:
            sc = 0.0
        else:
            exact_hits = len(q_set & d_set) / max(1, len(q_set))
            exp_hits = len(q_exp & d_set) / max(1, len(q_exp))
            bg_hits = (len(q_bgs & d_bgs) / len(q_bgs)) if q_bgs else 0.0
            sc = 0.55 * exact_hits + 0.25 * exp_hits + 0.20 * bg_hits
        results.append({"index": idx, "score": float(sc)})
    results.sort(key=lambda r: r["score"], reverse=True)
    return results[: max(1, top_k)]


def check_aar_local_available() -> Dict[str, Any]:
    missing: List[str] = []
    for pkg in ("huggingface_hub", "torch", "transformers", "safetensors"):
        try:
            __import__(pkg)
        except Exception:
            missing.append(pkg)
    cuda = False
    dml = False
    mps = False
    dml_name = ""
    cuda_name = ""
    if "torch" not in missing:
        try:
            import torch

            cuda = bool(torch.cuda.is_available())
            if cuda:
                cuda_name = str(torch.cuda.get_device_name(0))
            mps = bool(getattr(torch.backends, "mps", None) and torch.backends.mps.is_available())
        except Exception:
            pass
    try:
        import torch_directml  # type: ignore

        dml = bool(torch_directml.is_available())
        if dml:
            dml_name = str(torch_directml.device_name(0))
    except Exception:
        pass
    return {
        "available": len(missing) == 0,
        "missing": missing,
        "cuda_available": cuda,
        "cuda_device_name": cuda_name,
        "dml_available": dml,
        "dml_device_name": dml_name,
        "mps_available": mps,
        "install_hint": 'pip install "aarecords[local]"' if missing else "",
    }


def resolve_torch_device(device_pref: str) -> Tuple[Any, str]:
    """Return (torch_device_obj, kind) where kind is 'cuda' | 'dml' | 'mps' | 'cpu'."""
    import torch

    pref = (device_pref or "auto").lower().strip()
    if pref in ("cuda", "rocm") or (pref == "auto" and torch.cuda.is_available()):
        if torch.cuda.is_available():
            return torch.device("cuda"), "cuda"
        if pref in ("cuda", "rocm"):
            raise RuntimeError(f"{pref.upper()} requested but torch.cuda.is_available() is False.")
    if pref == "mps" or (pref == "auto" and getattr(torch.backends, "mps", None) and torch.backends.mps.is_available()):
        if getattr(torch.backends, "mps", None) and torch.backends.mps.is_available():
            return torch.device("mps"), "mps"
        if pref == "mps":
            raise RuntimeError("MPS requested but Apple Metal/MPS is unavailable.")
    if pref in ("dml", "auto"):
        try:
            import torch_directml  # type: ignore

            if torch_directml.is_available():
                return torch_directml.device(), "dml"
        except Exception:
            if pref == "dml":
                raise RuntimeError("DirectML requested but torch-directml is not installed.")
    return torch.device("cpu"), "cpu"


def _load_tokenizer_compat(variant_dir: Path, padding_side: str) -> Any:
    """Load HF tokenizer seamlessly across transformers 4.x & 5.x.

    Checkpoints saved by transformers 5.x store `extra_special_tokens` as a list,
    which raises AttributeError in transformers 4.x (`special_tokens.keys()`).
    """
    from transformers import AutoTokenizer, PreTrainedTokenizerFast

    try:
        tok = AutoTokenizer.from_pretrained(variant_dir, padding_side=padding_side)
    except AttributeError as exc:
        if "keys" not in str(exc):
            raise
        import json as _json

        tok_file = variant_dir / "tokenizer.json"
        cfg_file = variant_dir / "tokenizer_config.json"
        if not tok_file.exists():
            raise
        tcfg = _json.loads(cfg_file.read_text(encoding="utf-8")) if cfg_file.exists() else {}
        tok = PreTrainedTokenizerFast(
            tokenizer_file=str(tok_file),
            bos_token=tcfg.get("bos_token"),
            eos_token=tcfg.get("eos_token") or "<|im_end|>",
            pad_token=tcfg.get("pad_token") or "<|endoftext|>",
            unk_token=tcfg.get("unk_token"),
            padding_side=padding_side,
            truncation_side=tcfg.get("truncation_side") or "right",
            model_max_length=int(tcfg.get("model_max_length") or 32768),
            clean_up_tokenization_spaces=bool(tcfg.get("clean_up_tokenization_spaces", False)),
        )
    if tok.pad_token is None:
        tok.pad_token = tok.eos_token
    tok.padding_side = padding_side
    return tok


def _load_config_compat(variant_dir: Path) -> Any:
    """Propagate transformers 5.x `rope_parameters.rope_theta` into 4.x `rope_theta`."""
    from transformers import AutoConfig

    cfg = AutoConfig.from_pretrained(variant_dir)
    rp = getattr(cfg, "rope_parameters", None)
    if isinstance(rp, dict) and "rope_theta" in rp:
        try:
            cfg.rope_theta = rp["rope_theta"]
        except Exception:
            pass
    return cfg


def _from_pretrained_compat(model_cls: Any, variant_dir: Path, dtype: Any, attn_impl: str) -> Any:
    """Load HF model cleanly across transformers 4.45–5.x (`torch_dtype` vs `dtype`)."""
    cfg = _load_config_compat(variant_dir)
    try:
        return model_cls.from_pretrained(variant_dir, config=cfg, dtype=dtype, attn_implementation=attn_impl)
    except TypeError:
        return model_cls.from_pretrained(variant_dir, config=cfg, torch_dtype=dtype, attn_implementation=attn_impl)


def download_variant_dir(
    repo_id: str,
    size: str,
    precision: str,
    *,
    cache_dir: Optional[str] = None,
    hf_token: Optional[str] = None,
) -> Path:
    from huggingface_hub import snapshot_download

    variant = f"{size.lower().strip()}/{precision.lower().strip()}"
    kwargs: Dict[str, Any] = {
        "repo_id": repo_id,
        "allow_patterns": [f"{variant}/*", "inference.py", "LICENSE"],
    }
    if cache_dir:
        kwargs["cache_dir"] = cache_dir
    if hf_token:
        kwargs["token"] = hf_token
    return Path(snapshot_download(**kwargs)) / variant


def _load_dequantized_fp8_model(variant_dir: Path, model_cls: Any, target_dtype: Any) -> Any:
    """Load a row-wise FP8 safetensors checkpoint on CPU or AMD DirectML by dequantizing weights on load.

    Preserves exact FP8 quantization noise for faithful quality benchmarking AND keeps disk
    download size ~37% smaller (718 MB vs 1136 MB for 0.6B!).
    """
    import torch
    from safetensors.torch import load_file
    from transformers import AutoConfig

    cfg = _load_config_compat(variant_dir)
    st = load_file(str(variant_dir / "model_fp8.safetensors"), device="cpu")
    deq: Dict[str, torch.Tensor] = {}
    scale_keys = [k for k in list(st.keys()) if k.endswith(".weight_scale")]
    paired_w = set()
    for sk in scale_keys:
        wk = sk[:-6]  # strip "_scale" -> ".weight"
        if wk in st:
            w = st.pop(wk).to(torch.float32)
            sc = st.pop(sk).to(torch.float32)
            while sc.ndim < w.ndim:
                sc = sc.unsqueeze(-1)
            deq[wk] = (w * sc).to(target_dtype)
            paired_w.add(wk)
            paired_w.add(sk)
    for k in list(st.keys()):
        v = st.pop(k)
        deq[k] = v.to(target_dtype) if v.is_floating_point() else v
    st.clear()
    del st
    gc.collect()

    prev = torch.get_default_dtype()
    torch.set_default_dtype(target_dtype)
    try:
        mod = model_cls.from_config(cfg, attn_implementation="eager")
    finally:
        torch.set_default_dtype(prev)
    # Use assign=False only if shape mismatch, otherwise copy cleanly to avoid Windows crash on freed mmap views
    mod.load_state_dict(deq, strict=False, assign=False)
    del deq
    gc.collect()
    if hasattr(mod, "tie_weights"):
        mod.tie_weights()
    return mod


def _last_token_pool(last_hidden: Any, attention_mask: Any) -> Any:
    import torch

    if attention_mask[:, -1].sum() == attention_mask.shape[0]:
        return last_hidden[:, -1]
    seq_lens = attention_mask.sum(dim=1) - 1
    idx = torch.arange(last_hidden.shape[0], device=last_hidden.device)
    return last_hidden[idx, seq_lens]


class CrossPlatformAnimeEmbed:
    """Runs AAR-AnimeEmbed (0.6b/4b, fp16/fp8) on CUDA, AMD DirectML, or CPU."""

    def __init__(
        self,
        variant_dir: str | Path,
        *,
        device: str = "auto",
        dtype_pref: str = "auto",
    ) -> None:
        import torch
        from transformers import AutoModel, AutoTokenizer

        self.variant_dir = Path(variant_dir)
        self.device, self.device_kind = resolve_torch_device(device)
        if dtype_pref == "fp16":
            self.dtype = torch.float16
        elif dtype_pref == "fp32":
            self.dtype = torch.float32
        elif self.device_kind == "cuda":
            self.dtype = torch.bfloat16
        elif self.device_kind == "dml":
            # Qwen3 RMSNorm/attention overflows to NaN in float16 on DirectML; float32 is exact & 4x faster than CPU!
            self.dtype = torch.float32
        else:
            self.dtype = torch.float32

        self.is_fp8_ckpt = (self.variant_dir / "fp8_manifest.json").exists()
        self.tokenizer = _load_tokenizer_compat(self.variant_dir, padding_side="left")

        attn_impl = "sdpa" if self.device_kind == "cuda" else "eager"
        if self.is_fp8_ckpt:
            if self.device_kind == "cuda":
                # Native CUDA FP8 via official repo inference.py
                spec = importlib.util.spec_from_file_location("aar_embed_inf", str(self.variant_dir.parent.parent / "inference.py"))
                assert spec and spec.loader
                mod = importlib.util.module_from_spec(spec)
                spec.loader.exec_module(mod)
                self._native = mod.AARAnimeEmbed(self.variant_dir, device="cuda")
                self.model = None
                return
            self.model = _load_dequantized_fp8_model(self.variant_dir, AutoModel, self.dtype).to(self.device).eval()
            self._native = None
        else:
            self.model = _from_pretrained_compat(AutoModel, self.variant_dir, self.dtype, attn_impl).to(self.device).eval()
            self._native = None

    def encode(
        self,
        texts: Sequence[str],
        *,
        is_query: bool = False,
        dim: Optional[int] = None,
        max_length: int = 512,
        batch_size: int = 8,
        instruct: str = DEFAULT_EMBED_INSTRUCT,
    ) -> List[List[float]]:
        import torch
        import torch.nn.functional as F

        if self._native is not None:
            t = self._native.encode(
                list(texts),
                is_query=is_query,
                instruct=instruct,
                output_dim=dim,
                max_length=max_length,
                batch_size=batch_size,
            )
            return t.tolist()

        formatted = [f"Instruct: {instruct}\nQuery: {tx}" for tx in texts] if is_query else list(texts)
        out: List[List[float]] = []
        safe_max_len = max(8, (int(max_length) // 8) * 8)
        with torch.no_grad():
            for s in range(0, len(formatted), batch_size):
                inp = self.tokenizer(
                    formatted[s : s + batch_size],
                    padding=True,
                    truncation=True,
                    max_length=safe_max_len,
                    pad_to_multiple_of=8,
                    return_tensors="pt",
                )
                inp = {k: v.to(self.device) for k, v in inp.items()}
                h = self.model(**inp, use_cache=False).last_hidden_state
                emb = _last_token_pool(h, inp["attention_mask"]).to("cpu", dtype=torch.float32)
                if dim is not None and dim < emb.shape[1]:
                    emb = emb[:, :dim]
                emb = F.normalize(emb, p=2, dim=-1)
                out.extend(emb.tolist())
        return out


class CrossPlatformAnimeRerank:
    """Runs AAR-AnimeRerank (0.6b/4b, fp16/fp8) on CUDA, AMD DirectML, or CPU."""

    def __init__(
        self,
        variant_dir: str | Path,
        *,
        device: str = "auto",
        dtype_pref: str = "auto",
    ) -> None:
        import torch
        from transformers import AutoModelForCausalLM, AutoTokenizer

        self.variant_dir = Path(variant_dir)
        self.device, self.device_kind = resolve_torch_device(device)
        if dtype_pref == "fp16":
            self.dtype = torch.float16
        elif dtype_pref == "fp32":
            self.dtype = torch.float32
        elif self.device_kind == "cuda":
            self.dtype = torch.bfloat16
        elif self.device_kind == "dml":
            # Qwen3 overflows in float16 on DirectML; float32 stays exact & fast.
            self.dtype = torch.float32
        else:
            self.dtype = torch.float32

        self.is_fp8_ckpt = (self.variant_dir / "fp8_manifest.json").exists()
        self.tokenizer = _load_tokenizer_compat(self.variant_dir, padding_side="right")

        attn_impl = "sdpa" if self.device_kind == "cuda" else "eager"
        if self.is_fp8_ckpt:
            if self.device_kind == "cuda":
                spec = importlib.util.spec_from_file_location("aar_rerank_inf", str(self.variant_dir.parent.parent / "inference.py"))
                assert spec and spec.loader
                mod = importlib.util.module_from_spec(spec)
                spec.loader.exec_module(mod)
                self._native = mod.AARAnimeRerank(self.variant_dir, device="cuda")
                self.model = None
                return
            self.model = _load_dequantized_fp8_model(self.variant_dir, AutoModelForCausalLM, self.dtype).to(self.device).eval()
            self._native = None
        else:
            self.model = _from_pretrained_compat(AutoModelForCausalLM, self.variant_dir, self.dtype, attn_impl).to(self.device).eval()
            self._native = None

        yes_id = self.tokenizer.convert_tokens_to_ids("yes")
        no_id = self.tokenizer.convert_tokens_to_ids("no")
        # Compute yes/no logit on CPU float32 for maximum DirectML numerical stability
        self.w_yes_no_cpu = self.model.lm_head.weight[[yes_id, no_id]].detach().to("cpu", dtype=torch.float32)
        self.tail_ids = self.tokenizer.encode(RERANK_ASSISTANT_TAIL, add_special_tokens=False)

    def rerank(
        self,
        query: str,
        documents: Sequence[str],
        *,
        max_length: int = 512,
        instruct: str = RERANK_DEFAULT_INSTRUCT,
    ) -> List[Dict[str, Any]]:
        import torch
        import torch.nn.functional as F

        if not documents:
            return []
        if self._native is not None:
            ranked = self._native.rerank(query, list(documents), instruct=instruct, max_length=max_length)
            return [{"index": int(r["index"]), "score": float(r["relevance_score"])} for r in ranked]

        prefix = (
            f"<|im_start|>system\n{RERANK_SYSTEM_PROMPT}<|im_end|>\n"
            f"<|im_start|>user\n<Instruct>: {instruct}\n<Query>: {query}\n<Document>: "
        )
        p_ids = self.tokenizer.encode(prefix, add_special_tokens=False)
        max_doc = max(32, max_length - len(p_ids) - len(self.tail_ids))

        results: List[Dict[str, Any]] = []
        with torch.no_grad():
            for idx, doc in enumerate(documents):
                d_ids = self.tokenizer.encode(str(doc)[:4000], add_special_tokens=False)[:max_doc]
                full = p_ids + d_ids + self.tail_ids
                inp = torch.tensor([full], dtype=torch.long, device=self.device)
                mask = torch.ones_like(inp)
                h = self.model.model(input_ids=inp, attention_mask=mask, use_cache=False).last_hidden_state
                h_last = h[0, -1, :].to("cpu", dtype=torch.float32)
                logits2 = F.linear(h_last, self.w_yes_no_cpu)
                prob = float(torch.sigmoid(logits2[0] - logits2[1]).item())
                results.append({"index": idx, "score": prob})
        results.sort(key=lambda x: x["score"], reverse=True)
        return results


class LocalModelManager:
    """Thread-safe lazy loader with automatic idle unloading for local AAR models."""

    def __init__(self, cfg: LocalEngineConfig) -> None:
        self.cfg = cfg
        self._lock = threading.RLock()
        self._embed_model: Any = None
        self._embed_sig: Optional[Tuple[str, str, str]] = None
        self._rerank_model: Any = None
        self._rerank_sig: Optional[Tuple[str, str, str]] = None
        self._last_used_at: float = 0.0
        self._active_embed_backend: str = "unloaded"
        self._active_rerank_backend: str = "unloaded"
        self._fallback_reason: str = ""
        self._hw_cache: Optional[Dict[str, Any]] = None
        self._deps_cache: Optional[Dict[str, Any]] = None
        # Warm hardware & dependency probes asynchronously so /local/status returns in <5ms
        threading.Thread(target=self._warm_probes, daemon=True).start()

    def _warm_probes(self) -> None:
        try:
            self.get_hardware()
        except Exception:
            pass
        try:
            self._deps_cache = check_aar_local_available()
        except Exception:
            pass

    def get_hardware(self, refresh: bool = False) -> Dict[str, Any]:
        if refresh or self._hw_cache is None:
            self._hw_cache = detect_hardware(self.cfg.data_dir)
        return self._hw_cache

    def _plan_device(self, size: str, precision: str, *, for_rerank: bool = False) -> Tuple[str, str]:
        """Pre-flight VRAM check returning (device_to_use, reason_if_cpu_fallback)."""
        if not self.cfg.auto_gpu_fallback:
            return self.cfg.device, ""
        hw = self.get_hardware()
        fit = evaluate_model_fit(
            size,
            precision,
            hw,
            rerank_enabled=False,
            device_pref=self.cfg.device,
        )
        if not fit["fits_gpu"]:
            return "cpu", str(fit["reason"])
        return str(fit["recommended_device"]), ""

    def _resolved_backend(self) -> str:
        if self.cfg.model_backend == "lexical_hash":
            return "lexical_hash"
        info = check_aar_local_available()
        if self.cfg.model_backend == "aar_local":
            if not info["available"]:
                raise RuntimeError(
                    f"Local model dependencies missing: {', '.join(info['missing'])}. "
                    f"Run: {info['install_hint']}"
                )
            return "aar_local"
        return "aar_local" if info["available"] else "lexical_hash"

    def _cache_dir(self) -> Optional[str]:
        return self.cfg.model_cache_dir or os.getenv("HF_HOME") or None

    def _ensure_embed_model(self) -> str:
        backend = self._resolved_backend()
        if backend == "lexical_hash":
            self._active_embed_backend = "lexical_hash"
            return "lexical_hash"
        sig = (self.cfg.embed_size, self.cfg.embed_precision, self.cfg.device)
        if self._embed_model is None or self._embed_sig != sig:
            vdir = download_variant_dir(
                EMBED_REPO,
                self.cfg.embed_size,
                self.cfg.embed_precision,
                cache_dir=self._cache_dir(),
                hf_token=self.cfg.hf_token or None,
            )
            planned_dev, reason = self._plan_device(self.cfg.embed_size, self.cfg.embed_precision)
            self._fallback_reason = reason
            try:
                self._embed_model = CrossPlatformAnimeEmbed(vdir, device=planned_dev)
            except Exception as gpu_err:
                if planned_dev != "cpu" and self.cfg.auto_gpu_fallback:
                    self._fallback_reason = f"GPU load failed on {planned_dev.upper()} ({gpu_err}); fell back to CPU."
                    self._embed_model = CrossPlatformAnimeEmbed(vdir, device="cpu", dtype_pref="fp32")
                else:
                    raise
            self._embed_sig = sig
        self._active_embed_backend = (
            f"aar_embed:{self.cfg.embed_size}/{self.cfg.embed_precision} ({self._embed_model.device_kind})"
        )
        return "aar_local"

    def _ensure_rerank_model(self) -> str:
        backend = self._resolved_backend()
        if backend == "lexical_hash":
            self._active_rerank_backend = "lexical_hash"
            return "lexical_hash"
        sig = (self.cfg.rerank_size, self.cfg.rerank_precision, self.cfg.device)
        if self._rerank_model is None or self._rerank_sig != sig:
            vdir = download_variant_dir(
                RERANK_REPO,
                self.cfg.rerank_size,
                self.cfg.rerank_precision,
                cache_dir=self._cache_dir(),
                hf_token=self.cfg.hf_token or None,
            )
            planned_dev, reason = self._plan_device(self.cfg.rerank_size, self.cfg.rerank_precision, for_rerank=True)
            if reason:
                self._fallback_reason = reason
            try:
                self._rerank_model = CrossPlatformAnimeRerank(vdir, device=planned_dev)
            except Exception as gpu_err:
                if planned_dev != "cpu" and self.cfg.auto_gpu_fallback:
                    self._fallback_reason = f"Rerank GPU load failed on {planned_dev.upper()} ({gpu_err}); fell back to CPU."
                    self._rerank_model = CrossPlatformAnimeRerank(vdir, device="cpu", dtype_pref="fp32")
                else:
                    raise
            self._rerank_sig = sig
        self._active_rerank_backend = (
            f"aar_rerank:{self.cfg.rerank_size}/{self.cfg.rerank_precision} ({self._rerank_model.device_kind})"
        )
        return "aar_local"

    def _encode_with_fallback(self, clipped: List[str], *, is_query: bool, max_toks: int) -> List[List[float]]:
        vecs = self._embed_model.encode(
            clipped,
            is_query=is_query,
            dim=self.cfg.embed_dim,
            max_length=max_toks,
            batch_size=max(1, int(self.cfg.batch_size)),
        )
        bad = any(not math.isfinite(x) for row in vecs for x in row)
        if bad:
            raise RuntimeError("Non-finite (NaN/Inf) embedding detected on GPU")
        return vecs

    def encode_texts(self, texts: Sequence[str], *, is_query: bool = False) -> List[List[float]]:
        if not texts:
            return []
        max_len = self.cfg.max_query_chars if is_query else self.cfg.max_context_chars
        clipped = [str(t or "")[:max_len] for t in texts]
        with self._lock:
            self._last_used_at = time.monotonic()
            backend = self._ensure_embed_model()
            if backend == "lexical_hash":
                return [lexical_hash_embed(t, self.cfg.embed_dim) for t in clipped]
            max_toks = max(64, min(512, ((max_len // 3) // 8) * 8))
            try:
                return self._encode_with_fallback(clipped, is_query=is_query, max_toks=max_toks)
            except Exception as exc:
                if self._embed_model.device_kind != "cpu" and self.cfg.auto_gpu_fallback:
                    prev_dev = self._embed_model.device_kind
                    vdir = self._embed_model.variant_dir
                    self._fallback_reason = f"{prev_dev.upper()} runtime error ({exc}); auto-switched to CPU."
                    self._embed_model = CrossPlatformAnimeEmbed(vdir, device="cpu", dtype_pref="fp32")
                    self._active_embed_backend = (
                        f"aar_embed:{self.cfg.embed_size}/{self.cfg.embed_precision} (cpu)"
                    )
                    return self._encode_with_fallback(clipped, is_query=is_query, max_toks=max_toks)
                raise

    def rerank(self, query: str, documents: Sequence[str], top_k: int | None = None) -> List[Dict[str, Any]]:
        if not documents:
            return []
        k = int(top_k or self.cfg.rerank_top_k or len(documents))
        clipped_q = str(query or "")[: self.cfg.max_query_chars]
        clipped_docs = [str(d or "")[: self.cfg.max_context_chars] for d in documents]
        with self._lock:
            self._last_used_at = time.monotonic()
            backend = self._ensure_rerank_model()
            if backend == "lexical_hash":
                return lexical_rerank(clipped_q, clipped_docs, k)
            try:
                ranked = self._rerank_model.rerank(clipped_q, clipped_docs)
                if any(not math.isfinite(float(r["score"])) for r in ranked):
                    raise RuntimeError("Non-finite rerank score on GPU")
                return ranked[:k]
            except Exception as exc:
                if self._rerank_model.device_kind != "cpu" and self.cfg.auto_gpu_fallback:
                    prev_dev = self._rerank_model.device_kind
                    vdir = self._rerank_model.variant_dir
                    self._fallback_reason = f"Rerank {prev_dev.upper()} error ({exc}); auto-switched to CPU."
                    self._rerank_model = CrossPlatformAnimeRerank(vdir, device="cpu", dtype_pref="fp32")
                    self._active_rerank_backend = (
                        f"aar_rerank:{self.cfg.rerank_size}/{self.cfg.rerank_precision} (cpu)"
                    )
                    return self._rerank_model.rerank(clipped_q, clipped_docs)[:k]
                raise

    def unload(self) -> Dict[str, Any]:
        with self._lock:
            emb = self._embed_model
            rr = self._rerank_model
            had_embed = emb is not None
            had_rerank = rr is not None
            prev_embed_dev = getattr(emb, "device_kind", "") if emb is not None else ""
            prev_rerank_dev = getattr(rr, "device_kind", "") if rr is not None else ""
            # Move weights off GPU before dropping references so DirectML/CUDA/MPS free VRAM promptly
            for obj in (emb, rr):
                if obj is None:
                    continue
                try:
                    if getattr(obj, "model", None) is not None and getattr(obj, "device_kind", "") != "cpu":
                        obj.model.to("cpu")
                except Exception:
                    pass
                try:
                    if getattr(obj, "_native", None) is not None:
                        obj._native = None
                    obj.model = None
                except Exception:
                    pass
            self._embed_model = None
            self._embed_sig = None
            self._rerank_model = None
            self._rerank_sig = None
            self._active_embed_backend = "unloaded"
            self._active_rerank_backend = "unloaded"
            del emb, rr
        gc.collect()
        freed_cache = []
        try:
            import torch

            if torch.cuda.is_available():
                torch.cuda.empty_cache()
                torch.cuda.ipc_collect()
                freed_cache.append("cuda")
            if getattr(torch.backends, "mps", None) and torch.backends.mps.is_available():
                if hasattr(torch, "mps") and hasattr(torch.mps, "empty_cache"):
                    torch.mps.empty_cache()
                    freed_cache.append("mps")
        except Exception:
            pass
        gc.collect()
        return {
            "unloaded_embed": had_embed,
            "unloaded_rerank": had_rerank,
            "previous_devices": [d for d in (prev_embed_dev, prev_rerank_dev) if d],
            "freed_gpu_caches": freed_cache,
        }

    def maybe_idle_unload(self) -> bool:
        if self.cfg.idle_unload_seconds <= 0:
            return False
        with self._lock:
            if self._embed_model is None and self._rerank_model is None:
                return False
            if self._last_used_at <= 0 or (time.monotonic() - self._last_used_at) < self.cfg.idle_unload_seconds:
                return False
        self.unload()
        return True

    def status(self, *, probe_if_missing: bool = False) -> Dict[str, Any]:
        info = self._deps_cache if (self._deps_cache is not None and not probe_if_missing) else check_aar_local_available()
        self._deps_cache = info
        hw = self.get_hardware() if (probe_if_missing or self._hw_cache is not None) else None
        embed_fit = (
            evaluate_model_fit(
                self.cfg.embed_size,
                self.cfg.embed_precision,
                hw,
                rerank_enabled=self.cfg.rerank_enabled,
                rerank_size=self.cfg.rerank_size,
                rerank_precision=self.cfg.rerank_precision,
                device_pref=self.cfg.device,
            )
            if hw is not None
            else None
        )
        return {
            "active_embed_backend": self._active_embed_backend,
            "active_rerank_backend": self._active_rerank_backend,
            "configured_model_backend": self.cfg.model_backend,
            "embed_variant": f"{self.cfg.embed_size}/{self.cfg.embed_precision}",
            "embed_dim": self.cfg.embed_dim,
            "rerank_enabled": self.cfg.rerank_enabled,
            "rerank_variant": f"{self.cfg.rerank_size}/{self.cfg.rerank_precision}",
            "embed_loaded": self._embed_model is not None,
            "rerank_loaded": self._rerank_model is not None,
            "max_context_chars": self.cfg.max_context_chars,
            "auto_gpu_fallback": self.cfg.auto_gpu_fallback,
            "fallback_reason": self._fallback_reason,
            "hardware": hw,
            "model_fit": embed_fit,
            "install_spec": choose_torch_install_spec(hw) if hw is not None else None,
            "aar_local_deps": info,
        }
