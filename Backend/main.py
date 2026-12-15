from fastapi import FastAPI
app = FastAPI()
@app.get("/")
def home():
    return {"Message":"Backend is Running"}