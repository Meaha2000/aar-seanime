"""AAR Local Offline Engine for Seanime (powered by official `aarecords[local]` models)."""

from .config import LocalEngineConfig
from .embeddings import LocalModelManager, check_aar_local_available
from .indexer import LocalIndexer
from .search_engine import LocalSearchEngine
from .server import LocalAppState, create_server
from .store import QdrantVectorStore, SQLiteVectorStore, create_vector_store

__version__ = "0.1.0"

__all__ = [
    "LocalEngineConfig",
    "LocalModelManager",
    "LocalIndexer",
    "LocalSearchEngine",
    "LocalAppState",
    "SQLiteVectorStore",
    "QdrantVectorStore",
    "check_aar_local_available",
    "create_vector_store",
    "create_server",
]
