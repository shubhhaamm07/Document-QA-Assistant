from fastapi import FastAPI, File, UploadFile, HTTPException
from embedding import generate
import pymupdf
app = FastAPI()
@app.get("/")
def home():
    return {"Message":"Backend is Running"}

@app.post("/upload")
def upload_File(file:UploadFile = File(...) ):
    # If the file is not there or .pdf extension is not there throw code error
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code = 400,
            detail = "File not Found or the file  is not .pdf"
        )
    contents = file.file.read()
    #if the file is empty => Send the code Error
    if not contents:
        raise HTTPException(
            status_code=400,
            detail="The uploaded file is empty"
        )

    # Try and except is used to handle error 
    try:
        document = pymupdf.open(stream = contents, filetype = "pdf" )
    except(pymupdf.FileDataError, ValueError):
        raise HTTPException(
            status_code= 400,
            detail="Cannot read This file"
        )

    with document:
        if document.needs_pass:
            raise HTTPException(
                status_code=400,
                detail="Upload the UnloackedPDF"
            )
        pages = []
        for page in document:
            pages.append({
                "page_number" : page.number + 1,
                 "text": page.get_text() 
            })
    # This is the functoion of converting the text into chunkcs 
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
    chunks = create_chunks(pages)
    
    if not chunks:
        raise HTTPException(
            status_code=400,
            detail="No readable text found in this PDF"
        )
    chunks_embedding = generate(chunks)
    return{
        "filename": file.filename,
        "total_pages": len(pages),
        "total_chunks": len(chunks),
        "total_embeddings": len(chunks_embedding),
        "embedding_dimensions": int(chunks_embedding.shape[1]),
        "first_embedding_preview": chunks_embedding[0][:5].tolist()
    }