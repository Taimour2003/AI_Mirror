import logging
import pickle
from pathlib import Path
from typing import Dict, List, Any

import numpy as np
from sentence_transformers import SentenceTransformer

logger = logging.getLogger(__name__)


class MemoryStore:
    _embedder = None

    def __init__(self, dimension: int = 384):
        self.dimension = dimension
        self.index = None
        self.metadata: Dict[int, Dict[str, Any]] = {}
        self._next_id = 0

        base_dir = Path(__file__).resolve().parents[2]
        self.storage_dir = base_dir / "memory_index"
        self.storage_dir.mkdir(parents=True, exist_ok=True)
        self.index_path = self.storage_dir / "faiss.index.v1"
        self.metadata_path = self.storage_dir / "metadata.v1.pkl"

        self._load_or_initialize()

    @classmethod
    def _get_embedder(cls) -> SentenceTransformer:
        if cls._embedder is None:
            cls._embedder = SentenceTransformer("all-MiniLM-L6-v2")
        return cls._embedder

    def _load_or_initialize(self) -> None:
        try:
            import faiss  # type: ignore

            if self.index_path.exists() and self.metadata_path.exists():
                self.index = faiss.read_index(str(self.index_path))
                with open(self.metadata_path, "rb") as handle:
                    payload = pickle.load(handle)
                self.metadata = payload.get("metadata", {})
                self._next_id = payload.get("next_id", len(self.metadata))
                logger.info("✅ Loaded FAISS index with %s vectors", self.index.ntotal)
            else:
                self.index = faiss.IndexFlatIP(self.dimension)
                self.metadata = {}
                self._next_id = 0
                logger.info("ℹ️ Initialized empty FAISS index")

            self._faiss = faiss
        except Exception as error:
            logger.warning("⚠️ FAISS load failed (%s). Falling back to empty in-memory index.", error)
            self._faiss = None
            self.index = None
            self.metadata = {}
            self._next_id = 0

    def _normalize(self, vector: np.ndarray) -> np.ndarray:
        norm = np.linalg.norm(vector)
        if norm == 0:
            return vector
        return vector / norm

    def create_embedding(self, text: str) -> np.ndarray:
        clean_text = (text or "").strip()
        if not clean_text:
            return np.zeros(self.dimension, dtype=np.float32)

        embedder = self._get_embedder()
        vector = embedder.encode(
            clean_text,
            normalize_embeddings=True,
            convert_to_numpy=True,
        ).astype(np.float32)

        # Keep strict dimensionality expected by the FAISS index.
        if vector.shape[0] != self.dimension:
            raise ValueError(
                f"Embedding dimension mismatch: expected {self.dimension}, got {vector.shape[0]}"
            )

        return vector

    def add_summary(self, summary_text: str, metadata: Dict[str, Any]) -> bool:
        if self.index is None or self._faiss is None:
            logger.warning("FAISS unavailable: summary embedding was not stored")
            return False

        try:
            vector = self.create_embedding(summary_text).astype(np.float32).reshape(1, -1)
            self.index.add(vector)
            self.metadata[self._next_id] = metadata
            self._next_id += 1
            self.save()
            return True
        except Exception as error:
            logger.exception("Failed to store summary embedding: %s", error)
            return False

    def search(self, query_text: str, user_id: int, k: int = 3) -> List[Dict[str, Any]]:
        if self.index is None or self._faiss is None or self.index.ntotal == 0:
            return []

        overfetch = k * 5
        query = self.create_embedding(query_text).astype(np.float32).reshape(1, -1)
        scores, ids = self.index.search(query, min(overfetch, self.index.ntotal))

        filtered: List[Dict[str, Any]] = []
        for score, idx in zip(scores[0], ids[0]):
            if idx < 0:
                continue
            item = self.metadata.get(int(idx))
            if not item:
                continue
            if int(item.get("user_id", -1)) != int(user_id):
                continue
            filtered.append(
                {
                    "score": float(score),
                    "summary": item.get("summary", ""),
                    "session_id": item.get("session_id"),
                    "emotion": item.get("emotion"),
                    "created_at": item.get("created_at"),
                }
            )
            if len(filtered) >= k:
                break

        return filtered

    def save(self) -> None:
        if self.index is None or self._faiss is None:
            return

        self._faiss.write_index(self.index, str(self.index_path))
        with open(self.metadata_path, "wb") as handle:
            pickle.dump({"metadata": self.metadata, "next_id": self._next_id}, handle)


_memory_store = None


def get_memory_store() -> MemoryStore:
    global _memory_store
    if _memory_store is None:
        _memory_store = MemoryStore()
    return _memory_store
