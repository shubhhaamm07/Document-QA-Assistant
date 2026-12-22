from fastapi import FastAPI, File, UploadFile, HTTPException
from uuid import UUID
from pydantic import BaseModel, Field
import logging
from llm import GeminiUnavailableError, generate_answer
from embedding import embeded_Ques, generate
from vector_store import save_document, search_document

import pymupdf


app = FastAPI()


@app.get("/")
def home():
    return {"message": "Backend is running"}


def create_chunks(pages):
    chunks = []
    chunk_size = 800
    overlap = 150
    step = chunk_size - overlap

    for page in pages:
        text = page["text"]

        for start in range(0, len(text), step):
            end = start + chunk_size
            chunk_text = text[start:end]

            if chunk_text.strip():
                chunks.append({
                    "chunk_id": len(chunks) + 1,
                    "page_number": page["page_number"],
                    "text": chunk_text
                })

            if end >= len(text):
                break

    return chunks


@app.post("/upload")
def upload_File(file: UploadFile = File(...)):
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=400,
            detail="Please upload a PDF file"
        )

    contents = file.file.read()

    if not contents:
        raise HTTPException(
            status_code=400,
            detail="The uploaded file is empty"
        )

    try:
        document = pymupdf.open(stream=contents, filetype="pdf")
    except (pymupdf.FileDataError, ValueError):
        raise HTTPException(
            status_code=400,
            detail="Cannot read this PDF"
        )

    with document:
        if document.needs_pass:
            raise HTTPException(
                status_code=400,
                detail="Upload a PDF without password protection"
            )

        pages = []

        for page in document:
            pages.append({
                "page_number": page.number + 1,
                "text": page.get_text()
            })

    chunks = create_chunks(pages)

    if not chunks:
        raise HTTPException(
            status_code=400,
            detail="No readable text found in this PDF"
        )

    chunks_embedding = generate(chunks)

    document_id = save_document(chunks, chunks_embedding)

    return {
        "document_id": document_id,
        "filename": file.filename,
        "total_pages": len(pages),
        "total_chunks": len(chunks),
        "total_embeddings": len(chunks_embedding),
        "embedding_dimensions": int(chunks_embedding.shape[1]),
        "first_embedding_preview": chunks_embedding[0][:5].tolist()
    }


class SearchRequest(BaseModel):
    document_id: UUID
    question: str = Field(min_length=1, max_length=2000)


@app.post("/search")
def search_pdf(request: SearchRequest):
    question = request.question.strip()

    if not question:
        raise HTTPException(
            status_code=400,
            detail="Question cannot be blank"
        )

    question_embedding = embeded_Ques(question)

    try:
        results = search_document(
            request.document_id.hex,
            question_embedding
        )
    except FileNotFoundError:
        raise HTTPException(
            status_code=404,
            detail="Document not found. Upload it first."
        )

    return {
        "question": question,
        "results": results
    }
@app.post("/ask")
def ask_pdf(request: SearchRequest):
    question = request.question.strip()

    if not question:
        raise HTTPException(
            status_code=400,
            detail="Question cannot be blank"
        )

    # Convert the question into an embedding.
    question_embedding = embeded_Ques(question)

    # Retrieve matching chunks from this document.
    try:
        chunks = search_document(
            request.document_id.hex,
            question_embedding
        )
    except FileNotFoundError:
        raise HTTPException(
            status_code=404,
            detail="Document not found. Upload it first."
        )

    # Generate an answer from the retrieved text.
    try:
        answer = generate_answer(question, chunks)
    except GeminiUnavailableError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error
    except Exception:
        logging.exception("Answer generation failed")
        raise HTTPException(
            status_code=502,
            detail="Answer generation failed. Check the backend terminal."
        )

    return {
        "question": question,
        "answer": answer,
        "retrieved_pages": sorted({
            chunk["page_number"] for chunk in chunks
        })
    }