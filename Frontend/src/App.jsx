import { useEffect, useRef, useState } from 'react'
import './App.css'

const healthLabels = {
  checking: 'Checking backend',
  online: 'Backend online',
  offline: 'Backend unavailable',
}

const metrics = [
  ['total_pages', 'PDF pages'],
  ['total_chunks', 'Text chunks'],
  ['total_embeddings', 'Embeddings'],
  ['embedding_dimensions', 'Dimensions'],
]

const numberFormat = new Intl.NumberFormat()

function formatSize(bytes) {
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 ** 2) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / 1024 ** 2).toFixed(1) + ' MB'
}

function isAnalysis(data) {
  return (
    typeof data?.filename === 'string' &&
    metrics.every(([key]) => Number.isInteger(data[key]) && data[key] >= 0) &&
    Array.isArray(data.first_embedding_preview) &&
    data.first_embedding_preview.every(Number.isFinite)
  )
}

function DocumentMark({ className = '' }) {
  return <span aria-hidden="true" className={'document-mark ' + className}><span /></span>
}

function ScanIllustration() {
  return (
    <div className="scan-art" aria-hidden="true">
      <div className="scan-grid" />
      <div className="scan-orbit scan-orbit-outer" />
      <div className="scan-orbit" />
      <div className="scan-stack">
        <div className="scan-sheet scan-sheet-back" />
        <div className="scan-sheet scan-sheet-middle" />
        <div className="scan-sheet scan-sheet-front">
          <span className="scan-fold" />
          <span className="scan-pdf">PDF</span>
          <span className="scan-text-lines" />
        </div>
        <div className="scan-beam" />
      </div>
      <div className="scan-nodes"><i /><i /><i /><i /><i /><i /><i /><i /><i /></div>
    </div>
  )
}

function AnalysisResults({ result, processing }) {
  return (
    <section className="panel panel-enter panel-delay" aria-labelledby="result-heading">
      <div className="panel-heading">
        <span className="panel-icon" aria-hidden="true"><span className="chart-mark"><i /><i /><i /></span></span>
        <h2 id="result-heading">Analysis results</h2>
      </div>
      <p className="sr-only" role="status">
        {processing ? 'Processing PDF.' : result ? 'Analysis complete for ' + result.filename + '.' : ''}
      </p>
      <div aria-busy={processing}>
        {result ? (
          <div className="panel-enter">
            <div className="mt-6 flex items-center gap-2 text-sm font-bold text-accent">
              <span className="result-check" aria-hidden="true">✓</span>
              Analysis complete
            </div>
            <p className="mt-2 break-all text-sm text-muted">{result.filename}</p>
            <dl className="my-5 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
              {metrics.map(([key, label]) => (
                <div key={key} className="rounded-xl border border-line bg-paper px-3 py-3">
                  <dt className="text-xs font-semibold text-muted">{label}</dt>
                  <dd className="mt-1 text-[1.35rem] font-bold leading-tight tracking-tight text-ink">
                    {numberFormat.format(result[key])}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="rounded-xl bg-tint px-4 py-3">
              <h3 className="text-xs font-bold text-accent">First embedding preview</h3>
              <code className="mt-2 block break-words font-mono text-xs leading-relaxed text-ink">
                [{result.first_embedding_preview.map((value) => value.toFixed(5)).join(', ')}]
              </code>
            </div>
          </div>
        ) : (
          <div className="result-placeholder mt-6 grid min-h-60 place-items-center rounded-2xl border border-line bg-paper px-5 py-8 text-center">
            <div>
              {processing ? (
                <span className="result-visual"><span className="spinner" aria-hidden="true" /></span>
              ) : (
                <span className="result-visual"><span className="chart-mark" aria-hidden="true"><i /><i /><i /></span></span>
              )}
              <p className="mt-4 text-[0.95rem] font-bold text-ink">
                {processing ? 'Processing your PDF' : 'Waiting for a document'}
              </p>
              <p className="mx-auto mt-1.5 max-w-56 text-sm leading-relaxed text-muted">
                {processing ? 'Extracting text and generating embeddings.' : 'Upload a PDF to see its page, chunk, and embedding counts.'}
              </p>
              {processing && <span className="progress-track" aria-hidden="true" />}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}

export default function App() {
  const [health, setHealth] = useState('checking')
  const [healthCheck, setHealthCheck] = useState(0)
  const [file, setFile] = useState(null)
  const [dragging, setDragging] = useState(false)
  const [processing, setProcessing] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const fileInput = useRef(null)
  const dragDepth = useRef(0)
  const activeUpload = useRef(null)

  useEffect(() => {
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(5000)])

    async function checkBackend() {
      try {
        const response = await fetch('/api/', { signal })
        const data = response.ok ? await response.json() : null
        if (!controller.signal.aborted) {
          setHealth(typeof (data?.Message ?? data?.message) === 'string' ? 'online' : 'offline')
        }
      } catch {
        if (!controller.signal.aborted) setHealth('offline')
      }
    }

    checkBackend()
    return () => controller.abort()
  }, [healthCheck])

  useEffect(() => () => activeUpload.current?.abort(), [])

  function acceptFiles(files) {
    if (!files.length || activeUpload.current) return
    if (files.length !== 1) {
      setError('Choose one PDF at a time.')
      return
    }

    const [candidate] = files
    if (!candidate.name.toLowerCase().endsWith('.pdf')) {
      setError('Choose a file with a .pdf extension.')
      return
    }
    if (candidate.size === 0) {
      setError('This PDF is empty. Choose another file.')
      return
    }

    setFile(candidate)
    setResult(null)
    setError('')
  }

  function handleDrop(event) {
    event.preventDefault()
    dragDepth.current = 0
    setDragging(false)
    acceptFiles(Array.from(event.dataTransfer.files))
  }

  function clearFile() {
    setFile(null)
    setResult(null)
    setError('')
    fileInput.current.value = ''
  }

  async function analyze(event) {
    event.preventDefault()
    if (!file || activeUpload.current) return

    const controller = new AbortController()
    activeUpload.current = controller
    setError('')
    setResult(null)
    setProcessing(true)

    const body = new FormData()
    body.append('file', file)

    try {
      let response
      try {
        response = await fetch('/api/upload', { method: 'POST', body, signal: controller.signal })
      } catch (requestError) {
        if (controller.signal.aborted) throw requestError
        throw new Error('Could not reach the backend. Make sure it is running and try again.', { cause: requestError })
      }

      const data = await response.json().catch(() => null)
      if (controller.signal.aborted) return

      if (!response.ok) {
        const message = typeof data?.detail === 'string'
          ? data.detail
          : 'The server could not process this PDF (HTTP ' + response.status + ').'
        throw new Error(message)
      }
      if (!isAnalysis(data)) {
        throw new Error('The backend returned an unexpected analysis response.')
      }

      setResult(data)
      setHealth('online')
    } catch (uploadError) {
      if (!controller.signal.aborted) setError(uploadError.message)
    } finally {
      if (activeUpload.current === controller) {
        activeUpload.current = null
        setProcessing(false)
      }
    }
  }

  return (
    <div className="min-h-svh">
      <header className="border-b border-line bg-paper">
        <div className="mx-auto flex min-h-[4.65rem] max-w-[74rem] flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3 sm:px-8">
          <div className="inline-flex items-center gap-3 text-lg font-extrabold tracking-tight text-ink">
            <span className="brand-icon"><DocumentMark /></span>
            DocumentQA
          </div>
          <button
            type="button"
            title="Recheck backend connection"
            aria-label={healthLabels[health] + '. Recheck connection'}
            disabled={health === 'checking'}
            onClick={() => {
              setHealth('checking')
              setHealthCheck((current) => current + 1)
            }}
            className="health-indicator"
          >
            <span className={'health-dot health-' + health} aria-hidden="true" />
            <span role="status">{healthLabels[health]}</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[74rem] px-5 pb-14 pt-8 sm:px-8 sm:pt-10 lg:pt-12">
        <section className="hero panel-enter" aria-labelledby="workspace-heading">
          <ScanIllustration />
          <div className="hero-copy">
            <h1 id="workspace-heading" className="text-[clamp(2.65rem,6vw,4.35rem)] font-extrabold leading-[0.99] tracking-[-0.069em]">
              Analyze a PDF<span className="text-lime">.</span>
            </h1>
            <p className="mt-5 max-w-[24rem] text-[1.04rem] leading-relaxed text-[#d3e1d7] sm:text-[1.12rem]">
              Extract text from a document, see how many chunks it produces, and inspect an embedding preview.
            </p>
          </div>
        </section>

        <div className="mt-6 grid items-start gap-5 lg:grid-cols-[1.13fr_1fr] lg:gap-6">
          <section className="panel panel-enter panel-delay" aria-labelledby="upload-heading">
            <div className="panel-heading">
              <span className="panel-icon"><DocumentMark /></span>
              <h2 id="upload-heading">Upload a document</h2>
            </div>

            <form className="mt-6" onSubmit={analyze}>
              <div
                className={'drop-zone' + (dragging ? ' drop-active' : '')}
                onDragEnter={(event) => {
                  if (!event.dataTransfer.types.includes('Files') || processing) return
                  event.preventDefault()
                  dragDepth.current += 1
                  setDragging(true)
                }}
                onDragOver={(event) => {
                  event.preventDefault()
                  event.dataTransfer.dropEffect = processing ? 'none' : 'copy'
                }}
                onDragLeave={() => {
                  dragDepth.current = Math.max(0, dragDepth.current - 1)
                  if (!dragDepth.current) setDragging(false)
                }}
                onDrop={handleDrop}
              >
                <input
                  ref={fileInput}
                  type="file"
                  accept=".pdf,application/pdf"
                  aria-label="PDF document"
                  hidden
                  onChange={(event) => {
                    acceptFiles(Array.from(event.currentTarget.files))
                    event.currentTarget.value = ''
                  }}
                />
                {file ? (
                  <div className="w-full min-w-0">
                    <div className="flex items-center gap-3 rounded-xl border border-line bg-white p-3 text-left">
                      <span className="panel-icon shrink-0"><DocumentMark /></span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-ink" title={file.name}>{file.name}</p>
                        <p className="text-xs text-muted">{formatSize(file.size)}</p>
                      </div>
                      <button type="button" onClick={clearFile} disabled={processing} aria-label="Remove PDF" className="remove-button">
                        <span aria-hidden="true">×</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      className="secondary-button mt-3"
                      onClick={() => fileInput.current.click()}
                      disabled={processing}
                    >
                      Choose another PDF
                    </button>
                  </div>
                ) : (
                  <>
                    <span className="upload-mark" aria-hidden="true">↑</span>
                    <p className="mt-3 text-[0.95rem] font-bold text-ink">Drop your PDF here</p>
                    <button type="button" className="secondary-button mt-2" onClick={() => fileInput.current.click()}>
                      Browse files
                    </button>
                    <p className="mt-2 text-xs text-muted">One PDF with selectable text</p>
                  </>
                )}
              </div>

              {error && (
                <p role="alert" className="mt-3 rounded-lg border border-[#f2c9bd] bg-[#fff5f0] px-3 py-2.5 text-sm font-medium text-[#8c311e]">
                  {error}
                </p>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                <button type="submit" disabled={!file || processing} className="primary-button">
                  {processing && <span className="spinner spinner-small" aria-hidden="true" />}
                  {processing ? 'Analyzing PDF' : 'Analyze PDF'}
                  {!processing && <span className="button-arrow" aria-hidden="true">→</span>}
                </button>
                {processing && (
                  <button type="button" onClick={() => activeUpload.current?.abort()} className="cancel-button">
                    Stop waiting
                  </button>
                )}
              </div>
            </form>
          </section>

          <AnalysisResults result={result} processing={processing} />
        </div>
      </main>
    </div>
  )
}
