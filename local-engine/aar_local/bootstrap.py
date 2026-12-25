"""Self-contained zero-dependency bootstrapper invoked by the Seanime plugin (or CLI).

Performs end-to-end automated setup inside a chosen `<install_dir>` so it NEVER
pollutes global Python or overflows a low-space system drive (e.g. `C:`):
  1. Probes OS, RAM, free disk space, and GPU (NVIDIA / AMD / Intel / Apple).
  2. Creates an isolated `.venv` using `uv` (if available) or stdlib `venv`.
  3. Installs the right PyTorch flavor (CUDA / DirectML / ROCm / MPS / CPU) +
     `transformers`, `safetensors`, `huggingface_hub`, `numpy`.
  4. Downloads the selected AAR open-weight model(s) into `<install_dir>/hf_cache`.
  5. Emits newline-delimited JSON progress events on stdout for live UI updates.
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import venv
from pathlib import Path
from typing import Any, Dict, List

# Load hardware.py directly so bootstrap.py never triggers aar_local/__init__.py heavy imports
import importlib.util as _imp_util

_HERE = Path(__file__).resolve().parent
_hw_spec = _imp_util.spec_from_file_location("aar_local_hardware_standalone", str(_HERE / "hardware.py"))
assert _hw_spec is not None and _hw_spec.loader is not None
_hw_mod = _imp_util.module_from_spec(_hw_spec)
_hw_spec.loader.exec_module(_hw_mod)
choose_torch_install_spec = _hw_mod.choose_torch_install_spec
detect_hardware = _hw_mod.detect_hardware
evaluate_model_fit = _hw_mod.evaluate_model_fit


def emit(stage: str, pct: int, msg: str, **extra: Any) -> None:
    payload: Dict[str, Any] = {"stage": stage, "pct": int(pct), "msg": msg, **extra}
    print(json.dumps(payload, ensure_ascii=False), flush=True)


def _venv_python(venv_dir: Path) -> Path:
    if sys.platform == "win32":
        return venv_dir / "Scripts" / "python.exe"
    return venv_dir / "bin" / "python"


def _setup_env(install_dir: Path) -> Dict[str, str]:
    env = os.environ.copy()
    cache_root = install_dir
    for sub in ("uv_cache", "pip_cache", "hf_cache", "tmp"):
        (cache_root / sub).mkdir(parents=True, exist_ok=True)
    env["UV_CACHE_DIR"] = str(cache_root / "uv_cache")
    env["UV_CONCURRENT_INSTALLS"] = "1"
    env["PIP_CACHE_DIR"] = str(cache_root / "pip_cache")
    env["HF_HOME"] = str(cache_root / "hf_cache")
    env["TMP"] = str(cache_root / "tmp")
    env["TEMP"] = str(cache_root / "tmp")
    env["PYTHONUTF8"] = "1"
    return env


def _stream_cmd(cmd: List[str], env: Dict[str, str], stage: str, base_pct: int, end_pct: int) -> int:
    kwargs: Dict[str, Any] = {
        "stdout": subprocess.PIPE,
        "stderr": subprocess.STDOUT,
        "text": True,
        "env": env,
        "bufsize": 1,
    }
    if sys.platform == "win32":
        kwargs["creationflags"] = getattr(subprocess, "CREATE_NO_WINDOW", 0)
    proc = subprocess.Popen(cmd, **kwargs)
    seen = 0
    assert proc.stdout is not None
    for line in proc.stdout:
        ln = line.strip()
        if not ln:
            continue
        seen += 1
        pct = min(end_pct - 1, base_pct + min(end_pct - base_pct - 1, seen // 2))
        emit(stage, pct, ln[:220])
    return proc.wait()


def cmd_probe(args: argparse.Namespace) -> int:
    install_dir = Path(args.install_dir).resolve()
    hw = detect_hardware(install_dir)
    fit = evaluate_model_fit(
        args.embed_size,
        args.embed_precision,
        hw,
        rerank_enabled=bool(args.with_rerank),
        rerank_size=args.rerank_size,
        rerank_precision=args.rerank_precision,
        device_pref=args.device,
    )
    spec = choose_torch_install_spec(hw, force_flavor="auto" if args.flavor == "auto" else args.flavor)
    print(json.dumps({"hardware": hw, "model_fit": fit, "install_spec": spec}, indent=2, ensure_ascii=False))
    return 0


def cmd_setup(args: argparse.Namespace) -> int:
    install_dir = Path(args.install_dir).resolve()
    install_dir.mkdir(parents=True, exist_ok=True)
    env = _setup_env(install_dir)

    emit("probe", 5, f"Detecting hardware & free disk space in {install_dir}...")
    hw = detect_hardware(install_dir)
    fit = evaluate_model_fit(
        args.embed_size,
        args.embed_precision,
        hw,
        rerank_enabled=bool(args.with_rerank),
        rerank_size=args.rerank_size,
        rerank_precision=args.rerank_precision,
        device_pref=args.device,
    )
    target_flavor = args.flavor
    if target_flavor == "auto":
        target_flavor = fit["recommended_device"] if fit["fits_gpu"] else "cpu"
    spec = choose_torch_install_spec(hw, force_flavor=target_flavor)
    emit(
        "probe",
        10,
        f"Hardware: GPU={fit['gpu_name'] or 'None'} ({fit['available_vram_gb']} GB VRAM), "
        f"RAM={hw['ram_gb']} GB, Disk={hw['disk_free_gb']} GB -> installing {spec['flavor'].upper()}",
        hardware=hw,
        model_fit=fit,
        install_spec=spec,
    )

    min_disk_needed = fit["required_disk_gb"] + 2.5
    if hw["disk_free_gb"] > 0 and hw["disk_free_gb"] < min_disk_needed:
        emit(
            "error",
            10,
            f"Not enough disk space in {install_dir}: {hw['disk_free_gb']:.1f} GB free, "
            f"need ~{min_disk_needed:.1f} GB (deps + model cache). Choose another drive!",
        )
        return 2

    venv_dir = install_dir / ".venv"
    py_bin = _venv_python(venv_dir)
    uv_bin = shutil.which("uv")

    if not py_bin.exists():
        emit("venv", 15, f"Creating isolated virtual environment at {venv_dir}...")
        if uv_bin:
            rc = _stream_cmd([uv_bin, "venv", str(venv_dir), "--python", sys.executable], env, "venv", 15, 24)
            if rc != 0:
                emit("error", 20, f"uv venv failed (exit {rc})")
                return rc
        else:
            venv.create(str(venv_dir), with_pip=True)
    emit("venv", 25, f"Virtual environment ready: {py_bin}")

    if not args.skip_install:
        emit("install", 28, f"Installing {spec['flavor'].upper()} libraries ({', '.join(spec['packages'])})...")
        # On Windows, pip avoids intermittent Defender/NTFS `os error 5` locks seen in uv cache extraction.
        prefer_pip = sys.platform == "win32" or not uv_bin
        if not prefer_pip and uv_bin:
            cmd = [uv_bin, "pip", "install", "--python", str(py_bin), "--link-mode=copy"]
            if spec["index_url"]:
                cmd += ["--index-url", spec["index_url"]]
            cmd += spec["packages"]
            rc = _stream_cmd(cmd, env, "install", 28, 66)
            if rc != 0:
                emit("install", 55, f"uv returned {rc} — retrying install via python -m pip...")
                pip_cmd = [str(py_bin), "-m", "pip", "install", "--no-cache-dir", "--upgrade", *spec["packages"]]
                if spec["index_url"]:
                    pip_cmd += ["--index-url", spec["index_url"]]
                rc = _stream_cmd(pip_cmd, env, "install", 55, 72)
        else:
            # Ensure pip exists inside venv (uv-created venvs may omit pip)
            has_pip = _stream_cmd([str(py_bin), "-m", "pip", "--version"], env, "install", 28, 30)
            if has_pip != 0:
                _stream_cmd([str(py_bin), "-m", "ensurepip", "--upgrade"], env, "install", 29, 32)
            cmd = [str(py_bin), "-m", "pip", "install", "--no-cache-dir", "--upgrade", *spec["packages"]]
            if spec["index_url"]:
                cmd += ["--index-url", spec["index_url"]]
            rc = _stream_cmd(cmd, env, "install", 32, 72)
        if rc != 0 and spec["flavor"] != "cpu":
            emit("install", 60, f"{spec['flavor'].upper()} install failed (exit {rc}) — retrying lightweight CPU wheel...")
            cpu_spec = choose_torch_install_spec(hw, force_flavor="cpu")
            if uv_bin:
                cmd2 = [uv_bin, "pip", "install", "--python", str(py_bin), "--link-mode=copy"]
                if cpu_spec["index_url"]:
                    cmd2 += ["--index-url", cpu_spec["index_url"]]
                cmd2 += cpu_spec["packages"]
            else:
                cmd2 = [str(py_bin), "-m", "pip", "install", "--upgrade", *cpu_spec["packages"]]
                if cpu_spec["index_url"]:
                    cmd2 += ["--index-url", cpu_spec["index_url"]]
            rc = _stream_cmd(cmd2, env, "install", 60, 75)
        if rc != 0:
            emit("error", 70, f"Package installation failed (exit {rc}).")
            return rc
    emit("install", 75, "Python ML libraries verified.")

    if not args.skip_models:
        emit("download", 78, f"Downloading AAR-AnimeEmbed {args.embed_size}/{args.embed_precision}...")
        dl_code = (
            "from huggingface_hub import snapshot_download; "
            f"v='{args.embed_size}/{args.embed_precision}'; "
            "p=snapshot_download('AARecords/AAR-AnimeEmbed', allow_patterns=[v+'/*','inference.py','LICENSE'], "
            f"cache_dir=r'{install_dir / 'hf_cache'}'); "
            "print('EMBED_OK:', p)"
        )
        rc = _stream_cmd([str(py_bin), "-c", dl_code], env, "download", 78, 88)
        if rc != 0:
            emit("error", 85, f"Embed model download failed (exit {rc}).")
            return rc
        if args.with_rerank:
            emit("download", 89, f"Downloading AAR-AnimeRerank {args.rerank_size}/{args.rerank_precision}...")
            dl_rr = (
                "from huggingface_hub import snapshot_download; "
                f"v='{args.rerank_size}/{args.rerank_precision}'; "
                "p=snapshot_download('AARecords/AAR-AnimeRerank', allow_patterns=[v+'/*','inference.py','LICENSE'], "
                f"cache_dir=r'{install_dir / 'hf_cache'}'); "
                "print('RERANK_OK:', p)"
            )
            rc = _stream_cmd([str(py_bin), "-c", dl_rr], env, "download", 89, 97)
            if rc != 0:
                emit("error", 95, f"Rerank model download failed (exit {rc}).")
                return rc

    # Save setup marker inside install_dir so plugin knows what is installed
    marker = {
        "python": str(py_bin),
        "install_dir": str(install_dir),
        "hf_cache": str(install_dir / "hf_cache"),
        "torch_flavor": spec["flavor"],
        "embed_variant": f"{args.embed_size}/{args.embed_precision}",
        "rerank_variant": f"{args.rerank_size}/{args.rerank_precision}" if args.with_rerank else "",
        "recommended_device": fit["recommended_device"],
        "gpu_name": fit["gpu_name"],
        "available_vram_gb": fit["available_vram_gb"],
    }
    (install_dir / "setup_state.json").write_text(json.dumps(marker, indent=2), encoding="utf-8")
    emit("done", 100, "Local engine environment & model ready!", state=marker)
    return 0


def cmd_serve(args: argparse.Namespace) -> int:
    """Launch the local AAR server with isolated HF_HOME / TMP / TEMP strictly inside install_dir."""
    install_dir = Path(args.install_dir).resolve()
    install_dir.mkdir(parents=True, exist_ok=True)
    for sub in ("hf_cache", "tmp", "local_data"):
        (install_dir / sub).mkdir(parents=True, exist_ok=True)
    os.environ["HF_HOME"] = str(install_dir / "hf_cache")
    os.environ["TMP"] = str(install_dir / "tmp")
    os.environ["TEMP"] = str(install_dir / "tmp")
    os.environ["PYTHONUTF8"] = "1"
    os.environ["PYTHONUNBUFFERED"] = "1"
    engine_root = str(_HERE.parent)
    if engine_root not in sys.path:
        sys.path.insert(0, engine_root)
    from aar_local.cli import main as cli_main

    cli_args = [
        "serve",
        "--host", str(args.host),
        "--port", str(args.port),
        "--data-dir", str(install_dir / "local_data"),
        "--model-backend", str(args.model_backend),
        "--vector-backend", str(args.vector_backend),
        "--embed-size", str(args.embed_size),
        "--embed-precision", str(args.embed_precision),
        "--embed-dim", str(args.embed_dim),
        "--max-context-chars", str(args.max_context_chars),
        "--device", str(args.device),
    ]
    if args.rerank:
        cli_args.append("--rerank")
    return int(cli_main(cli_args))


def main(argv: List[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="AAR Local Engine Bootstrapper")
    sub = ap.add_subparsers(dest="cmd", required=True)

    for name in ("probe", "setup"):
        p = sub.add_parser(name)
        p.add_argument("--install-dir", required=True)
        p.add_argument("--embed-size", default="0.6b", choices=("0.6b", "4b"))
        p.add_argument("--embed-precision", default="fp16", choices=("fp16", "fp8"))
        p.add_argument("--with-rerank", action="store_true")
        p.add_argument("--rerank-size", default="0.6b", choices=("0.6b", "4b"))
        p.add_argument("--rerank-precision", default="fp16", choices=("fp16", "fp8"))
        p.add_argument("--device", default="auto", choices=("auto", "cuda", "dml", "mps", "cpu"))
        p.add_argument("--flavor", default="auto", choices=("auto", "cuda", "dml", "rocm", "mps", "cpu"))
        if name == "setup":
            p.add_argument("--skip-install", action="store_true")
            p.add_argument("--skip-models", action="store_true")

    ps = sub.add_parser("serve")
    ps.add_argument("--install-dir", required=True)
    ps.add_argument("--host", default="127.0.0.1")
    ps.add_argument("--port", type=int, default=43220)
    ps.add_argument("--model-backend", default="auto", choices=("auto", "aar_local", "lexical_hash"))
    ps.add_argument("--vector-backend", default="qdrant", choices=("sqlite", "qdrant"))
    ps.add_argument("--embed-size", default="0.6b", choices=("0.6b", "4b"))
    ps.add_argument("--embed-precision", default="fp16", choices=("fp16", "fp8"))
    ps.add_argument("--embed-dim", type=int, default=512, choices=(512, 1024, 2560))
    ps.add_argument("--max-context-chars", type=int, default=1024)
    ps.add_argument("--device", default="auto", choices=("auto", "cuda", "dml", "mps", "cpu", "rocm"))
    ps.add_argument("--rerank", action="store_true")

    args = ap.parse_args(argv)
    if args.cmd == "probe":
        return cmd_probe(args)
    if args.cmd == "serve":
        return cmd_serve(args)
    return cmd_setup(args)


if __name__ == "__main__":
    raise SystemExit(main())
