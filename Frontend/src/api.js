const base = (import.meta.env.VITE_API_BASE || '/api').replace(/\/$/, '')

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export async function api(path, options = {}) {
  let response
  try {
    response = await fetch(base + path, options)
  } catch (error) {
    if (error.name === 'AbortError' || error.name === 'TimeoutError') throw error
    throw new ApiError('Could not reach the backend. Check that FastAPI is running.')
  }

  const data = await response.json().catch(() => null)
  if (!response.ok || !data) {
    if (typeof data?.detail === 'string') throw new ApiError(data.detail, response.status)
    throw new ApiError(
      response.status >= 500 ? 'The backend is unavailable. Check that FastAPI is running.' : 'The backend returned an unexpected response.',
      response.status,
    )
  }
  return data
}

export function uploadDocument(file) {
  const body = new FormData()
  body.append('file', file)
  return api('/upload', { method: 'POST', body, signal: AbortSignal.timeout(120_000) })
}

export function queryDocument(mode, documentId, question) {
  return api(mode === 'excerpts' ? '/search' : '/ask', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ document_id: documentId, question }),
    signal: AbortSignal.timeout(90_000),
  })
}
