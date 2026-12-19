from sentence_transformers import SentenceTransformer

# Load the pretrained model onto the CPU
model = SentenceTransformer(
    "sentence-transformers/all-MiniLM-L6-v2",
    device="cpu"
)

def generate(chunks):
    texts = []
    for chunck in chunks:
        texts.append(chunck["text"])
    embedding = model.encode(texts)
    return embedding
def embeded_Ques(question):
    return model.encode([question])