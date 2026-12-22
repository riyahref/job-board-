"""Compares short texts by meaning with a small model that runs inside this service. Nothing is sent anywhere.

The model is a table of word-piece vectors (minishlab/potion-base-8M, MIT licence, stored with 8-bit numbers). A text
is the average of its pieces, so one comparison takes well under a millisecond and no accelerator is needed.
`evaluation/build_semantic_model.py` makes the files.
"""
import os
import unicodedata
from functools import lru_cache
from pathlib import Path

# One thread is plenty here. By default numpy sets memory aside for one per processor, over 300 MB on a large machine.
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")

import numpy as np  # noqa: E402

MODEL_DIR = Path(__file__).resolve().parents[2] / "data" / "semantic"
MAX_PIECES = 512
MAX_WORD_CHARS = 100


@lru_cache(maxsize=1)
def _model() -> tuple[dict[str, int], np.ndarray, np.ndarray]:
    vocabulary = (MODEL_DIR / "vocab.txt").read_text(encoding="utf-8").split("\n")
    with np.load(MODEL_DIR / "vectors.npz") as data:
        return {piece: i for i, piece in enumerate(vocabulary) if piece}, data["vectors"], data["scale"]


def _is_separate(char: str) -> bool:
    """Punctuation and Chinese characters are pieces of their own, as in the BERT vocabulary."""
    code = ord(char)
    if 33 <= code <= 47 or 58 <= code <= 64 or 91 <= code <= 96 or 123 <= code <= 126 or 0x4E00 <= code <= 0x9FFF:
        return True
    return unicodedata.category(char).startswith("P")


def pieces(text: str) -> list[int]:
    vocabulary = _model()[0]
    plain = "".join(c for c in unicodedata.normalize("NFD", text.lower()) if unicodedata.category(c) != "Mn")
    spaced = "".join(f" {c} " if _is_separate(c) else " " if unicodedata.category(c)[0] in "CZ" else c for c in plain)
    found: list[int] = []
    for word in spaced.split():
        if len(word) > MAX_WORD_CHARS:
            continue
        parts, start = [], 0
        while start < len(word):
            end = len(word)
            while end > start and (part := ("##" if start else "") + word[start:end]) not in vocabulary:
                end -= 1
            if end == start:
                parts = []  # A word with an unknown part says nothing.
                break
            parts.append(vocabulary[part])
            start = end
        found += parts
        if len(found) >= MAX_PIECES:
            break
    return found[:MAX_PIECES]


@lru_cache(maxsize=4096)
def embed(text: str) -> np.ndarray | None:
    """A unit vector, or None when no word is known."""
    ids = pieces(text)
    if not ids:
        return None
    _, vectors, scale = _model()
    mean = (vectors[ids] * scale[ids].astype(np.float32)).mean(axis=0)
    length = float(np.linalg.norm(mean))
    return mean / length if length else None


def similarity(query: str, texts: list[str]) -> list[float]:
    """Cosine similarity of each text to the query."""
    wanted = embed(query)
    if wanted is None:
        return [0.0] * len(texts)
    return [0.0 if (v := embed(text)) is None else float(wanted @ v) for text in texts]
