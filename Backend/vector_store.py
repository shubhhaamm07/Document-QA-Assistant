import faiss
import json
import numpy as np
from uuid import uuid4
from config import DATA_DIR

def save_document(chunks, embeddings):
    document_id = uuid4().hex

    document_folder = DATA_DIR / document_id
    document_folder.mkdir(parents=True, exist_ok=True)

    vectors = np.array(embeddings, dtype="float32")
    faiss.normalize_L2(vectors)

    dimensions = vectors.shape[1]
    index = faiss.IndexFlatIP(dimensions)
    index.add(vectors)

    faiss.write_index(
        index,
        str(document_folder / "index.faiss")
    )

    with open(
        document_folder / "chunks.json",
        "w",
        encoding="utf-8"
    ) as file:
        json.dump(chunks, file, ensure_ascii=False, indent=2)

    return document_id
def search_document(document_id, question_embedding):
    document_folder = DATA_DIR / document_id
    index_path = document_folder / "index.faiss"
    chunks_path = document_folder / "chunks.json"

    if not index_path.exists() or not chunks_path.exists():
        raise FileNotFoundError("Document not found")

    index = faiss.read_index(str(index_path))

    with open(chunks_path, "r", encoding="utf-8") as file:
        chunks = json.load(file)

    if index.ntotal == 0:
        return []

    query_vector = np.array(question_embedding, dtype="float32")
    faiss.normalize_L2(query_vector)

    number_of_results = min(3, index.ntotal)

    scores, positions = index.search(
        query_vector,
        number_of_results
    )

    results = []

    for score, position in zip(scores[0], positions[0]):
        chunk = chunks[int(position)]

        results.append({
            "chunk_id": chunk["chunk_id"],
            "page_number": chunk["page_number"],
            "text": chunk["text"],
            "similarity_score": float(score)
        })

    return results