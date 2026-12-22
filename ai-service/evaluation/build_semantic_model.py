"""Makes app/data/semantic from the published model. Only needed to change the model.

    pip install safetensors
    python -m evaluation.build_semantic_model <folder with model.safetensors and tokenizer.json>

Source: https://huggingface.co/minishlab/potion-base-8M at revision bf8b056651a2c21b8d2565580b8569da283cab23.
"""
import json
import sys
from pathlib import Path

import numpy as np

from app.services.search.semantic import MODEL_DIR


def main(source: Path) -> None:
    from safetensors.numpy import load_file

    vectors = load_file(source / "model.safetensors")["embeddings"].astype(np.float32)
    scale = np.abs(vectors).max(axis=1, keepdims=True) / 127
    scale[scale == 0] = 1
    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(
        MODEL_DIR / "vectors.npz", vectors=np.round(vectors / scale).astype(np.int8), scale=scale.astype(np.float16)
    )
    vocabulary = json.loads((source / "tokenizer.json").read_text(encoding="utf-8"))["model"]["vocab"]
    words = sorted(vocabulary, key=vocabulary.get)
    if [vocabulary[w] for w in words] != list(range(len(vectors))):
        raise SystemExit("The vocabulary and the vectors do not belong together.")
    (MODEL_DIR / "vocab.txt").write_text("\n".join(words), encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
