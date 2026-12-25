"""Cross-platform hardware detection & GPU/VRAM compatibility checks.

Works with **zero** third-party dependencies so it can run BEFORE PyTorch is
installed (to decide whether to install CUDA, DirectML, ROCm, MPS, or CPU-only
wheels) AND after installation (to guard against OOM by falling back to CPU).
"""

from __future__ import annotations

import ctypes
import os
import platform
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

# Approximate disk size (GB), minimum GPU VRAM (GB), and minimum System RAM (GB)
# required to run each model variant comfortably without thrashing or OOM.
MODEL_REQUIREMENTS: Dict[Tuple[str, str], Dict[str, float]] = {
    ("0.6b", "fp8"): {"disk_gb": 0.75, "min_vram_gb": 2.2, "recommended_vram_gb": 3.0, "min_ram_gb": 4.0},
    ("0.6b", "fp16"): {"disk_gb": 1.15, "min_vram_gb": 3.0, "recommended_vram_gb": 4.0, "min_ram_gb": 5.0},
    ("4b", "fp8"): {"disk_gb": 4.5, "min_vram_gb": 6.5, "recommended_vram_gb": 8.0, "min_ram_gb": 10.0},
    ("4b", "fp16"): {"disk_gb": 8.0, "min_vram_gb": 10.5, "recommended_vram_gb": 12.0, "min_ram_gb": 16.0},
}


def _run_quiet(cmd: List[str], timeout: int = 8) -> str:
    try:
        kwargs: Dict[str, Any] = {
            "stdout": subprocess.PIPE,
            "stderr": subprocess.DEVNULL,
            "text": True,
            "timeout": timeout,
        }
        if sys.platform == "win32":
            kwargs["creationflags"] = getattr(subprocess, "CREATE_NO_WINDOW", 0)
        out = subprocess.run(cmd, **kwargs)
        if out.returncode == 0:
            return (out.stdout or "").strip()
    except Exception:
        pass
    return ""


def get_system_ram_gb() -> float:
    sys_name = platform.system().lower()
    if sys_name == "windows":
        try:
            class MEMORYSTATUSEX(ctypes.Structure):
                _fields_ = [
                    ("dwLength", ctypes.c_ulong),
                    ("dwMemoryLoad", ctypes.c_ulong),
                    ("ullTotalPhys", ctypes.c_ulonglong),
                    ("ullAvailPhys", ctypes.c_ulonglong),
                    ("ullTotalPageFile", ctypes.c_ulonglong),
                    ("ullAvailPageFile", ctypes.c_ulonglong),
                    ("ullTotalVirtual", ctypes.c_ulonglong),
                    ("ullAvailVirtual", ctypes.c_ulonglong),
                    ("sullAvailExtendedVirtual", ctypes.c_ulonglong),
                ]

            stat = MEMORYSTATUSEX()
            stat.dwLength = ctypes.sizeof(MEMORYSTATUSEX)
            if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(stat)):
                return round(stat.ullTotalPhys / (1024**3), 2)
        except Exception:
            pass
    elif sys_name == "linux":
        try:
            for line in Path("/proc/meminfo").read_text(encoding="utf-8").splitlines():
                if line.startswith("MemTotal:"):
                    kb = float(line.split()[1])
                    return round(kb / (1024**2), 2)
        except Exception:
            pass
    elif sys_name == "darwin":
        txt = _run_quiet(["sysctl", "-n", "hw.memsize"])
        if txt.isdigit():
            return round(int(txt) / (1024**3), 2)
    return 0.0


def get_disk_free_gb(target_path: Optional[str | Path] = None) -> float:
    try:
        p = Path(target_path or Path.cwd()).resolve()
        while not p.exists() and p != p.parent:
            p = p.parent
        usage = shutil.disk_usage(str(p))
        return round(usage.free / (1024**3), 2)
    except Exception:
        return 0.0


def _detect_nvidia_gpus() -> List[Dict[str, Any]]:
    raw = _run_quiet(
        [
            "nvidia-smi",
            "--query-gpu=name,memory.total,driver_version",
            "--format=csv,noheader,nounits",
        ]
    )
    gpus: List[Dict[str, Any]] = []
    for line in raw.splitlines():
        parts = [x.strip() for x in line.split(",")]
        if len(parts) >= 2:
            try:
                vram_mb = float(parts[1])
            except ValueError:
                vram_mb = 0.0
            gpus.append(
                {
                    "name": parts[0],
                    "vendor": "nvidia",
                    "vram_gb": round(vram_mb / 1024.0, 2),
                    "driver": parts[2] if len(parts) >= 3 else "",
                    "preferred_backend": "cuda",
                }
            )
    return gpus


def _detect_windows_gpus() -> List[Dict[str, Any]]:
    # Read exact 64-bit HardwareInformation.qwMemorySize from Display adapter registry
    # (WMI AdapterRAM overflows at 4 GB on 6GB/8GB/12GB/16GB GPUs!).
    ps_script = (
        "$ErrorActionPreference='SilentlyContinue'; "
        "$out=@(); "
        "$keys=Get-ChildItem 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}' "
        "| Where-Object { $_.PSChildName -match '^\\d{4}$' }; "
        "foreach ($k in $keys) { "
        "$p=Get-ItemProperty $k.PSPath; "
        "$desc=$p.DriverDesc; if (-not $desc) { continue }; "
        "$mem=$p.'HardwareInformation.qwMemorySize'; "
        "if (-not $mem) { $mem=$p.'HardwareInformation.MemorySize' }; "
        "if ($mem -is [byte[]]) { $mem=[BitConverter]::ToUInt32($mem,0) }; "
        "$out += \"$desc|$mem\" }; "
        "$out -join \"`n\""
    )
    raw = _run_quiet(["powershell", "-NoProfile", "-Command", ps_script], timeout=10)
    gpus: List[Dict[str, Any]] = []
    for line in raw.splitlines():
        if "|" not in line:
            continue
        name, mem_s = line.split("|", 1)
        name = name.strip()
        if not name:
            continue
        low = name.lower()
        if any(skip in low for skip in ("microsoft basic", "virtual", "parsec", "iddsample", "meta virtual")):
            continue
        try:
            mem_bytes = float(mem_s.strip()) if mem_s.strip() else 0.0
        except ValueError:
            mem_bytes = 0.0
        vram_gb = round(mem_bytes / (1024**3), 2) if mem_bytes > 0 else 0.0
        if "nvidia" in low or "geforce" in low or "rtx" in low or "gtx" in low:
            vendor, backend = "nvidia", "cuda"
        elif "amd" in low or "radeon" in low:
            vendor, backend = "amd", "dml"
        elif "intel" in low or "arc" in low:
            vendor, backend = "intel", "dml"
        else:
            vendor, backend = "other", "dml"
        gpus.append(
            {
                "name": name,
                "vendor": vendor,
                "vram_gb": vram_gb,
                "driver": "",
                "preferred_backend": backend,
            }
        )
    return gpus


def _detect_linux_rocm_gpus() -> List[Dict[str, Any]]:
    raw = _run_quiet(["rocm-smi", "--showproductname", "--showmeminfo", "vram", "--csv"])
    gpus: List[Dict[str, Any]] = []
    if not raw:
        return gpus
    lines = [ln.strip() for ln in raw.splitlines() if ln.strip()]
    if len(lines) < 2:
        return gpus
    # Best-effort parse without failing on varying rocm-smi formats
    for ln in lines[1:]:
        if "card" in ln.lower():
            gpus.append(
                {
                    "name": "AMD ROCm GPU",
                    "vendor": "amd",
                    "vram_gb": 0.0,
                    "driver": "",
                    "preferred_backend": "rocm",
                }
            )
    return gpus


def detect_hardware(target_path: Optional[str | Path] = None) -> Dict[str, Any]:
    """Return full machine capability report usable before or after PyTorch install."""
    sys_name = platform.system().lower()
    arch = platform.machine().lower()
    ram_gb = get_system_ram_gb()
    free_gb = get_disk_free_gb(target_path)

    gpus: List[Dict[str, Any]] = []
    nv = _detect_nvidia_gpus()
    if nv:
        gpus.extend(nv)
    if sys_name == "windows":
        for g in _detect_windows_gpus():
            # Avoid duplicating NVIDIA GPUs already detected with nvidia-smi
            if g["vendor"] == "nvidia" and any(x["vendor"] == "nvidia" for x in gpus):
                continue
            gpus.append(g)
    elif sys_name == "linux" and not nv:
        gpus.extend(_detect_linux_rocm_gpus())
    elif sys_name == "darwin" and "arm" in arch:
        gpus.append(
            {
                "name": "Apple Silicon GPU (Metal/MPS)",
                "vendor": "apple",
                "vram_gb": round(ram_gb * 0.65, 2),
                "driver": "",
                "preferred_backend": "mps",
            }
        )

    # Sort best GPU first: NVIDIA CUDA > Apple MPS > ROCm > DirectML, then highest VRAM
    prio = {"cuda": 4, "mps": 3, "rocm": 2, "dml": 1}
    gpus.sort(key=lambda g: (prio.get(g["preferred_backend"], 0), g.get("vram_gb", 0.0)), reverse=True)
    primary = gpus[0] if gpus else None

    return {
        "os": sys_name,
        "arch": arch,
        "python": sys.version.split()[0],
        "cpu_cores": os.cpu_count() or 1,
        "ram_gb": ram_gb,
        "disk_free_gb": free_gb,
        "disk_target": str(Path(target_path or Path.cwd()).resolve()),
        "gpus": gpus,
        "primary_gpu": primary,
        "recommended_torch_flavor": primary["preferred_backend"] if primary else "cpu",
    }


def evaluate_model_fit(
    embed_size: str,
    embed_precision: str,
    hw: Optional[Dict[str, Any]] = None,
    *,
    rerank_enabled: bool = False,
    rerank_size: str = "0.6b",
    rerank_precision: str = "fp16",
    device_pref: str = "auto",
) -> Dict[str, Any]:
    """Check whether the GPU can hold the requested model(s) and recommend safe device/precision."""
    info = hw or detect_hardware()
    key = (embed_size.lower().strip(), embed_precision.lower().strip())
    req = MODEL_REQUIREMENTS.get(key, MODEL_REQUIREMENTS[("0.6b", "fp16")])

    # If user keeps both Embed + Rerank loaded together, sum their requirements conservatively
    rr_req = MODEL_REQUIREMENTS.get((rerank_size.lower().strip(), rerank_precision.lower().strip()), req)
    needed_vram_gb = req["min_vram_gb"] + (rr_req["min_vram_gb"] * 0.85 if rerank_enabled else 0.0)
    needed_ram_gb = req["min_ram_gb"] + (rr_req["min_ram_gb"] * 0.5 if rerank_enabled else 0.0)
    needed_disk_gb = req["disk_gb"] + (rr_req["disk_gb"] if rerank_enabled else 0.0)

    primary = info.get("primary_gpu")
    pref = (device_pref or "auto").lower().strip()
    ram_ok = info.get("ram_gb", 0.0) == 0.0 or info["ram_gb"] >= needed_ram_gb
    disk_ok = info.get("disk_free_gb", 0.0) == 0.0 or info["disk_free_gb"] >= (needed_disk_gb + 1.5)

    gpu_fits = False
    chosen_device = "cpu"
    reason = ""

    if pref == "cpu":
        chosen_device = "cpu"
        reason = "CPU explicitly requested by user."
    elif primary is None:
        chosen_device = "cpu"
        reason = "No compatible discrete GPU detected — running on CPU."
    else:
        vram = float(primary.get("vram_gb") or 0.0)
        g_backend = str(primary.get("preferred_backend") or "cpu")
        g_name = str(primary.get("name") or "GPU")

        # Validate explicit device override first
        if pref == "cuda" and g_backend != "cuda":
            reason = f"CUDA requested, but primary GPU is {g_name} ({g_backend}) — falling back to CPU."
        elif pref == "dml" and g_backend not in ("dml", "cuda"):
            reason = f"DirectML requested, but primary GPU is {g_name} ({g_backend}) — falling back to CPU."
        elif pref == "mps" and g_backend != "mps":
            reason = f"MPS requested, but primary GPU is {g_name} — falling back to CPU."
        else:
            target = g_backend if pref == "auto" else pref
            # Unknown VRAM (e.g. some Linux ROCm cards) → allow optimistic attempt with runtime OOM fallback
            if vram <= 0.0 or vram >= needed_vram_gb:
                gpu_fits = True
                chosen_device = target
                reason = (
                    f"{g_name} ({vram:.1f} GB VRAM) can run {embed_size}/{embed_precision}"
                    + (f" + rerank {rerank_size}/{rerank_precision}" if rerank_enabled else "")
                    + f" via {target.upper()}."
                )
            else:
                gpu_fits = False
                chosen_device = "cpu"
                reason = (
                    f"{g_name} has {vram:.1f} GB VRAM, below the ~{needed_vram_gb:.1f} GB needed for "
                    f"{embed_size}/{embed_precision}"
                    + (f" + rerank {rerank_size}/{rerank_precision}" if rerank_enabled else "")
                    + " — automatically falling back to CPU."
                )

    return {
        "fits_gpu": gpu_fits,
        "recommended_device": chosen_device,
        "ram_ok": ram_ok,
        "disk_ok": disk_ok,
        "required_vram_gb": round(needed_vram_gb, 2),
        "required_ram_gb": round(needed_ram_gb, 2),
        "required_disk_gb": round(needed_disk_gb, 2),
        "available_vram_gb": float(primary.get("vram_gb") or 0.0) if primary else 0.0,
        "available_ram_gb": float(info.get("ram_gb") or 0.0),
        "available_disk_gb": float(info.get("disk_free_gb") or 0.0),
        "gpu_name": str(primary.get("name") or "") if primary else "",
        "reason": reason,
    }


def choose_torch_install_spec(hw: Optional[Dict[str, Any]] = None, force_flavor: str = "auto") -> Dict[str, Any]:
    """Select the exact pip/uv install command for NVIDIA CUDA, AMD DirectML, ROCm, MPS, or CPU."""
    info = hw or detect_hardware()
    flavor = force_flavor.lower().strip()
    if flavor == "auto":
        flavor = str(info.get("recommended_torch_flavor") or "cpu")
    sys_name = str(info.get("os") or "").lower()

    common = ["transformers>=4.45,<5", "safetensors", "huggingface_hub", "numpy", "qdrant-client"]
    if flavor == "cuda":
        return {
            "flavor": "cuda",
            "packages": ["torch", *common],
            "index_url": "https://download.pytorch.org/whl/cu124",
            "extra_note": "NVIDIA CUDA 12.4 wheel (supports BF16 & native FP8 Tensor Cores on Ada/Hopper).",
        }
    if flavor == "dml" and sys_name == "windows":
        return {
            "flavor": "dml",
            "packages": ["torch-directml", *common],
            "index_url": None,
            "extra_note": "Windows DirectML wheel (supports AMD Radeon RX & Intel Arc GPUs).",
        }
    if flavor == "rocm" and sys_name == "linux":
        return {
            "flavor": "rocm",
            "packages": ["torch", *common],
            "index_url": "https://download.pytorch.org/whl/rocm6.2",
            "extra_note": "AMD ROCm 6.2 Linux wheel.",
        }
    if flavor == "mps" and sys_name == "darwin":
        return {
            "flavor": "mps",
            "packages": ["torch", *common],
            "index_url": None,
            "extra_note": "Apple Silicon Metal/MPS PyTorch wheel.",
        }
    return {
        "flavor": "cpu",
        "packages": ["torch", *common],
        "index_url": "https://download.pytorch.org/whl/cpu" if sys_name != "darwin" else None,
        "extra_note": "Lightweight CPU-only PyTorch wheel.",
    }
