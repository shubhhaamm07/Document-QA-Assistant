from fastapi import FastAPI, File, UploadFile, HTTPException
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
    return{
        "filename": file.filename,
        "total_pages": len(pages),
        "pages": pages
    }