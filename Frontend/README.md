# Marginalia

Marginalia is a reading workspace for PDFs. Open a document, ask a question, and follow the answer's page citations to the original PDF. Excerpts mode uses the backend's search endpoint directly. If the answer service returns a generation error, the workspace shows matching excerpts instead.

## Run locally

1. Start FastAPI from the project’s `Backend` directory using its existing Python environment: `python -m uvicorn main:app --reload`. Generated answers use the backend's `GEMINI_API_KEY` and `GEMINI_MODEL` configuration. Excerpts mode works without those settings.
2. From `Frontend`, install the locked dependencies with `npm ci`, then run `npm run dev` and open the URL Vite prints.
3. Upload a text-based PDF up to 25 MB, or select **Try a sample**. The sample is fictional and includes two questions with known answers.

Vite proxies `/api` to `http://127.0.0.1:8000` in development and preview. To use a different backend locally, set `API_PROXY_TARGET` in the shell before starting Vite. For production, run `npm run build`, serve `dist`, and route `/api/*` to FastAPI with the prefix stripped. A separate API origin can be configured at build time with `VITE_API_BASE` if that server allows requests from the frontend origin.

The current PDF preview and question history live in the tab. FastAPI stores uploaded text and the vector index on disk. Answer mode sends the question and retrieved text to Gemini.

Run `npm run lint` and `npm run build` to check a change.
