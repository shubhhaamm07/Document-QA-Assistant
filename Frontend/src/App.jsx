import { useEffect, useRef, useState } from 'react'
import { api, queryDocument, uploadDocument } from './api.js'
import Icon from './icons.jsx'
import './App.css'

const maxFileSize = 25 * 1024 * 1024
const maxQuestionLength = 2000
const sampleName = 'Field Notes — The Urban Canopy.pdf'
const asset = (filename) => import.meta.env.BASE_URL + filename
const suggestions = ['Summarize the main points', 'What are the key takeaways?']
const sampleSuggestions = ['Which three trees were planted?', 'How much cooler was Linden Lane?']

function errorMessage(error) {
  return error.name === 'TimeoutError' ? 'This took longer than expected. Please try again.' : error.message
}

function fileSize(bytes) {
  if (bytes >= 1024 ** 2) return (bytes / 1024 ** 2).toFixed(1) + ' MB'
  return Math.max(1, Math.round(bytes / 1024)) + ' KB'
}

function PageLink({ page, url }) {
  return (
    <a className="page-link" href={url + '#page=' + page} target="_blank" rel="noopener"
      aria-label={'Open page ' + page + ' of the source PDF in a new tab'}>
      <Icon name="file" size={13} /> p. {page}
    </a>
  )
}

function answerBlocks(answer) {
  const blocks = []
  for (const line of answer.trim().split(/\r?\n/)) {
    const text = line.trim()
    if (!text) {
      if (blocks.length) blocks.at(-1).closed = true
      continue
    }

    const bullet = text.match(/^[-*]\s+(.+)/)
    const numbered = text.match(/^\d+\.\s+(.+)/)
    const kind = bullet ? 'ul' : numbered ? 'ol' : 'p'
    const content = bullet?.[1] || numbered?.[1] || text.replace(/^#{1,6}\s+/, '')
    const last = blocks.at(-1)
    if (last?.kind === kind && (!last.closed || kind !== 'p')) last.lines.push(content)
    else blocks.push({ kind, lines: [content] })
  }
  return blocks
}

function Answer({ turn, url }) {
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState(false)
  const pages = new Set(turn.pages)

  async function copy() {
    try {
      await navigator.clipboard.writeText(turn.answer)
      setCopied(true)
      setCopyError(false)
    } catch {
      setCopyError(true)
    }
  }

  function inline(line) {
    return line.split(/(\[Page\s+\d+\]|\*\*[^*]+\*\*)/gi).map((part, index) => {
      const page = part.match(/^\[Page\s+(\d+)\]$/i)
      if (page && pages.has(Number(page[1]))) return <PageLink key={index} page={Number(page[1])} url={url} />
      if (part.startsWith('**') && part.endsWith('**')) return <strong key={index}>{part.slice(2, -2)}</strong>
      return part
    })
  }

  return (
    <div className="answer">
      <div className="answer-top">
        <span><Icon name="book" size={16} /> Document answer</span>
        <button className="icon-button" type="button" onClick={copy} aria-label={copied ? 'Answer copied' : 'Copy answer'}>
          <Icon name={copied ? 'check' : 'copy'} size={16} />
        </button>
      </div>
      {copyError && <p className="small-note" role="status">Clipboard access is unavailable.</p>}
      <div className="answer-body">
        {answerBlocks(turn.answer).map(({ kind: Element, lines }, index) => (
          <Element key={index}>
            {Element === 'p' ? inline(lines.join('\n')) : lines.map((line, row) => <li key={row}>{inline(line)}</li>)}
          </Element>
        ))}
      </div>
    </div>
  )
}

function Excerpts({ turn, url }) {
  return (
    <div className="answer excerpts">
      <div className="answer-top"><span><Icon name="quotes" size={17} /> Matching excerpts</span></div>
      {turn.notice && <p className="notice">{turn.notice}</p>}
      {turn.results.length ? turn.results.map((result) => (
        <details key={result.chunk_id} className="excerpt">
          <summary><Icon name="file" size={16} /> Page {result.page_number}<span>{result.text.trim().replace(/\s+/g, ' ')}</span></summary>
          <p>{result.text.trim()}</p>
          <PageLink page={result.page_number} url={url} />
        </details>
      )) : <p className="small-note">No excerpts were found in this document.</p>}
    </div>
  )
}

function App() {
  const [health, setHealth] = useState('checking')
  const [document, setDocument] = useState(null)
  const [loadingFile, setLoadingFile] = useState('')
  const [fileError, setFileError] = useState('')
  const [dragging, setDragging] = useState(false)
  const [mode, setMode] = useState('answer')
  const [question, setQuestion] = useState('')
  const [turns, setTurns] = useState([])
  const [pending, setPending] = useState('')
  const [questionError, setQuestionError] = useState('')
  const input = useRef(null)
  const composer = useRef(null)
  const thread = useRef(null)
  const help = useRef(null)
  const dragDepth = useRef(0)
  const active = useRef(false)

  useEffect(() => {
    const controller = new AbortController()
    api('/', { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]) })
      .then(() => setHealth('online'))
      .catch(() => { if (!controller.signal.aborted) setHealth('offline') })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const url = document?.url
    return () => { if (url) URL.revokeObjectURL(url) }
  }, [document])

  useEffect(() => {
    if (thread.current) thread.current.scrollTop = thread.current.scrollHeight
  }, [turns, pending, questionError])

  async function loadFile(file, sample = false) {
    if (active.current || (!file && !sample)) return
    setFileError('')
    if (file && (!/\.pdf$/i.test(file.name) || !file.size || file.size > maxFileSize)) {
      if (!/\.pdf$/i.test(file.name)) setFileError('Choose a PDF file.')
      else if (!file.size) setFileError('This PDF is empty. Choose another file.')
      else setFileError('Choose a PDF smaller than 25 MB.')
      return
    }

    active.current = true
    setLoadingFile(sample ? sampleName : file.name)
    try {
      if (sample) {
        const response = await fetch(asset('urban-canopy.pdf'), { signal: AbortSignal.timeout(15000) })
        if (!response.ok) throw new Error('The example PDF could not be loaded. Please try again.')
        file = new File([await response.blob()], sampleName, { type: 'application/pdf' })
      }

      const uploaded = await uploadDocument(file)
      setDocument({ id: uploaded.document_id, name: file.name, pages: uploaded.total_pages, size: file.size, sample, url: URL.createObjectURL(file) })
      setQuestion('')
      setQuestionError('')
      setTurns([])
      setMode('answer')
      setHealth('online')
    } catch (error) {
      setFileError(errorMessage(error))
      if (error.name === 'ApiError' && !error.status) setHealth('offline')
    } finally {
      setLoadingFile('')
      active.current = false
    }
  }

  function dropFile(event) {
    event.preventDefault()
    dragDepth.current = 0
    setDragging(false)
    if (active.current) return
    if (event.dataTransfer.files.length > 1) setFileError('Choose one PDF at a time.')
    else loadFile(event.dataTransfer.files[0])
  }

  async function ask(event) {
    event.preventDefault()
    const text = question.trim()
    if (!document || !text || active.current) return

    active.current = true
    setPending(text)
    setQuestionError('')
    setQuestion('')
    try {
      let turn
      if (mode === 'excerpts') {
        const data = await queryDocument('excerpts', document.id, text)
        turn = { results: data.results }
      } else {
        try {
          const data = await queryDocument('answer', document.id, text)
          turn = { answer: data.answer, pages: data.retrieved_pages }
        } catch (error) {
          if (error.status !== 502 && error.status !== 503) throw error
          const data = await queryDocument('excerpts', document.id, text)
          const notice = error.status === 503
            ? 'Gemini is temporarily busy. Here are the closest passages from your PDF. Try asking again shortly.'
            : 'The answer service is unavailable. Here are the closest passages from your PDF.'
          turn = { results: data.results, notice }
        }
      }
      setTurns((previous) => [...previous, { question: text, ...turn }])
      setHealth('online')
    } catch (error) {
      setQuestionError(errorMessage(error))
      setQuestion(text)
      if (error.name === 'ApiError' && !error.status) setHealth('offline')
    } finally {
      active.current = false
      setPending('')
    }
  }

  function chooseSuggestion(text) {
    setQuestion(text)
    composer.current?.focus()
  }

  const busy = Boolean(loadingFile || pending)
  const status = { checking: 'Connecting', online: 'Backend connected', offline: 'Backend offline' }[health]

  return (
    <>
      <a className="skip-link" href="#workspace">Skip to workspace</a>
      <header className="site-header">
        <div className="header-inner">
          <a className="brand" href="#" aria-label="Marginalia home">
            <span className="brand-mark"><Icon name="book" size={22} /></span>Marginalia<span className="brand-dot">.</span>
          </a>
          <nav aria-label="Main navigation">
            <a className="nav-current" href="#workspace">Workspace</a>
            <button type="button" className="nav-help" onClick={() => help.current.showModal()}>How it works <Icon name="diagonal" size={13} /></button>
          </nav>
          <span className={'connection ' + health} role="status"><span />{status}</span>
        </div>
      </header>

      <main className="layout">
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="eyebrow"><span /> YOUR PDF READING DESK</p>
            <h1 id="hero-title">Read between<br /><em>the lines.</em></h1>
            <p className="hero-description">Ask questions about any text-based PDF and follow each citation back to the page.</p>
            <div className="hero-actions">
              <button type="button" className="button primary" disabled={busy} onClick={() => input.current.click()}>
                <Icon name="upload" size={17} /> Open a PDF
              </button>
              <button type="button" className="button text-button" disabled={busy} onClick={() => {
                window.location.hash = 'workspace'
                loadFile(null, true)
              }}>Try a sample <Icon name="diagonal" size={16} /></button>
            </div>
          </div>
          <div className="hero-image" aria-hidden="true">
            <img src={asset('reading-desk.webp')} alt="" width="960" height="640" fetchPriority="high" />
          </div>
        </section>

        <section id="workspace" className="workspace" aria-labelledby="workspace-title">
          <div className="section-title">
            <h2 id="workspace-title">Workspace</h2>
            <span>{document ? 'Working from one PDF' : 'Upload a PDF to get started'}</span>
          </div>
          <div className="desk-grid">
            <section className="desk-card source-card" aria-labelledby="source-title">
              <div className="card-title">
                <span className="card-icon"><Icon name="file" size={19} /></span>
                <div><h3 id="source-title">Source document</h3><p>The PDF your answers are based on.</p></div>
              </div>
              <input ref={input} type="file" accept=".pdf,application/pdf" className="visually-hidden" tabIndex={-1} aria-label="Choose a PDF" onChange={(event) => {
                loadFile(event.target.files[0])
                event.target.value = ''
                window.location.hash = 'workspace'
              }} />
              <div className={'drop-zone' + (dragging ? ' dragging' : '') + (document && !loadingFile ? ' has-file' : '')}
                onDragEnter={(event) => {
                  event.preventDefault()
                  if (!busy && event.dataTransfer.types.includes('Files')) {
                    dragDepth.current += 1
                    setDragging(true)
                  }
                }}
                onDragOver={(event) => { event.preventDefault(); event.dataTransfer.dropEffect = busy ? 'none' : 'copy' }}
                onDragLeave={() => {
                  dragDepth.current = Math.max(0, dragDepth.current - 1)
                  if (!dragDepth.current) setDragging(false)
                }}
                onDrop={dropFile} aria-busy={Boolean(loadingFile)}>
                {loadingFile ? (
                  <div className="drop-content" role="status">
                    <span className="upload-icon spinner" />
                    <strong>Preparing your PDF</strong><span className="file-name">{loadingFile}</span>
                  </div>
                ) : document ? (
                  <div className="drop-content">
                    <span className="upload-icon"><Icon name="check" size={22} /></span>
                    <strong className="file-name">{document.name}</strong>
                    <span>{document.pages} {document.pages === 1 ? 'page' : 'pages'} · {fileSize(document.size)}{document.sample ? ' · Sample' : ''}</span>
                    <a className="text-button" href={document.url} target="_blank" rel="noopener">View PDF <Icon name="diagonal" size={14} /></a>
                  </div>
                ) : (
                  <div className="drop-content">
                    <span className="upload-icon"><Icon name="upload" size={23} /></span>
                    <strong>Drop your PDF here</strong>
                    <button className="text-button browse" type="button" onClick={() => input.current.click()} disabled={busy}>Browse files <Icon name="arrow" size={14} /></button>
                  </div>
                )}
              </div>
              <div className="source-bottom">
                <span>{document ? 'Answers use the active PDF.' : 'Text-based PDFs · up to 25 MB'}</span>
                {document && <button className="text-button" type="button" onClick={() => input.current.click()} disabled={busy}><Icon name="refresh" size={15} /> Replace</button>}
              </div>
              {fileError && <p className="error" role="alert">{fileError}</p>}
            </section>

            <section className="desk-card question-card" aria-labelledby="question-title">
              <div className="question-heading">
                <div className="card-title">
                  <span className="card-icon"><Icon name="ask" size={20} /></span>
                  <div><h3 id="question-title">Ask the document</h3><p>Get an answer or look up passages.</p></div>
                </div>
                <div className="mode-switch" role="group" aria-label="Question mode">
                  <button type="button" aria-pressed={mode === 'answer'} onClick={() => setMode('answer')} disabled={busy}>Answer</button>
                  <button type="button" aria-pressed={mode === 'excerpts'} onClick={() => setMode('excerpts')} disabled={busy}>Excerpts</button>
                </div>
              </div>
              <div ref={thread} className={'thread' + (!turns.length && !pending ? ' is-empty' : '')} aria-label="Question history" aria-live="polite">
                {!turns.length && !pending && <div className="empty-thread">
                  <span className="empty-icon"><Icon name={mode === 'answer' ? 'quotes' : 'search'} size={19} /></span>
                  <strong>{document ? (mode === 'answer' ? 'What would you like to know?' : 'What are you looking for?') : 'Your questions start here.'}</strong>
                  <p>{document ? (mode === 'answer' ? 'Write a question or start with a suggestion.' : 'Enter a question or phrase to find matching text.') : 'Open a PDF to start asking questions.'}</p>
                </div>}
                {turns.map((turn, index) => (
                  <article className="turn" key={index}>
                    <p className="user-question">{turn.question}</p>
                    {turn.answer ? <Answer turn={turn} url={document.url} /> : <Excerpts turn={turn} url={document.url} />}
                  </article>
                ))}
                {pending && <article className="turn">
                  <p className="user-question">{pending}</p>
                  <div className="pending"><span className="spinner" /> {mode === 'answer' ? 'Reading your PDF…' : 'Finding passages…'}</div>
                </article>}
              </div>
              {questionError && <p className="error" role="alert">{questionError}</p>}
              {document && !busy && !turns.length && mode === 'answer' && (
                <div className="suggestions" aria-label="Suggested questions">
                  {(document.sample ? sampleSuggestions : suggestions).map((text) => (
                    <button type="button" key={text} onClick={() => chooseSuggestion(text)}>{text}<Icon name="diagonal" size={13} /></button>
                  ))}
                </div>
              )}
              <form className="composer" onSubmit={ask}>
                <input ref={composer} aria-label={mode === 'answer' ? 'Ask a question about your PDF' : 'Search your PDF for excerpts'}
                  placeholder={mode === 'answer' ? 'Ask a question about your PDF…' : 'Search for passages in your PDF…'}
                  value={question} onChange={(event) => setQuestion(event.target.value)} disabled={!document || busy}
                  maxLength={maxQuestionLength} required />
                <button className="send-button" type="submit" disabled={!document || !question.trim() || busy}
                  aria-label={mode === 'answer' ? 'Send question' : 'Search passages'}>
                  <Icon name={mode === 'answer' ? 'send' : 'search'} size={20} />
                </button>
              </form>
            </section>
          </div>
        </section>
      </main>

      <footer className="site-footer">
        <div className="footer-inner"><span><Icon name="book" size={17} /> Marginalia</span><button className="text-button" type="button" onClick={() => help.current.showModal()}>How it works <Icon name="diagonal" size={14} /></button></div>
      </footer>

      <dialog className="help-dialog" ref={help} aria-labelledby="help-title">
        <div className="dialog-heading">
          <h2 id="help-title">How it works</h2>
          <form method="dialog"><button type="submit" className="icon-button" aria-label="Close help"><Icon name="close" /></button></form>
        </div>
        <ol>
          <li><strong>Open a PDF.</strong> Marginalia indexes the text, so pick a PDF with selectable text.</li>
          <li><strong>Ask a question.</strong> Answer mode sends your question and matching passages to Gemini. Excerpts mode searches the PDF directly.</li>
          <li><strong>Check the source.</strong> Open a citation to read the page in the original PDF.</li>
        </ol>
        <p className="small-note">Uploaded text and its index are stored by the backend. Replacing a PDF starts a new conversation in this tab.</p>
      </dialog>
    </>
  )
}

export default App
