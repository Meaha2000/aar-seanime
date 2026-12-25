# AAR Local Offline Engine (`local-engine`)

100% local, offline semantic search, recommendation, and scene-indexing sidecar for **`aar-seanime`** — zero cloud API calls, zero API key required.

## Backends
- **Models (`model_backend`):**
  - `auto` (default): Uses official **`aarecords[local]`** Hugging Face models (`AARecords/AAR-AnimeEmbed`, `AARecords/AAR-AnimeRerank`) when installed; otherwise falls back seamlessly to a zero-download `lexical_hash` embedder.
  - `aar_local`: Strictly uses official open-weight models (`0.6b`/`4b`, `fp16`/`fp8`, Matryoshka dims `512`/`1024`/`2560`).
  - `lexical_hash`: Zero-download deterministic mode (great for testing and ultra-low-RAM PCs).
- **Vector Store (`vector_backend`):**
  - `sqlite` (default): Portable single-file SQLite + FTS5 BM25 + float32 cosine vectors (zero Docker required).
  - `qdrant` (optional): Connects to a local Qdrant server or embedded disk path (`pip install qdrant-client`).

## Quick Start
```bash
cd local-engine
# Optional: install official open-weight models
pip install -e ".[models]"
# Optional: install local Qdrant support
pip install -e ".[qdrant]"

# Start local sidecar on http://127.0.0.1:43220
python -m aar_local.cli serve --embed-size 0.6b --embed-dim 512 --max-context-chars 1024
```

## Endpoints (AAR V2 Compatible)
- `GET /health`
- `GET /v2/balance`
- `POST /v2/search`
- `POST /v2/recommend` · `GET /v2/recommend/{work_id}`
- `GET /advanced-search` · `POST /lore-ask`
- `GET /local/status` · `GET /local/config` · `POST /local/config`
- `POST /local/index` · `POST /local/index/scenes` · `POST /local/index/anilist`
- `POST /local/unload` · `POST /local/clear`

## Run Tests
```bash
python -m unittest discover -s tests -v
```
