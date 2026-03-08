import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import client from '../api/client'
import { useAuth } from '../context/AuthContext'

function TypingIndicator() {
  return (
    <div className="d-flex align-items-end gap-2 mb-3">
      <div className="rounded-circle bg-warning d-flex align-items-center justify-content-center"
        style={{ width: 32, height: 32, flexShrink: 0 }}>
        <i className="bi bi-mortarboard-fill text-dark" style={{ fontSize: 14 }}></i>
      </div>
      <div className="card border-0 shadow-sm px-3 py-2" style={{ background: '#f8f9fa' }}>
        <div className="d-flex gap-1 align-items-center" style={{ height: 20 }}>
          {[0, 1, 2].map(i => (
            <div key={i} className="rounded-circle bg-secondary"
              style={{
                width: 7, height: 7,
                animation: 'bounce 1.2s infinite',
                animationDelay: `${i * 0.2}s`,
              }} />
          ))}
        </div>
      </div>
    </div>
  )
}

function Message({ msg, isUser }) {
  let sources = []
  try {
    sources = msg.sources ? JSON.parse(msg.sources) : []
  } catch {}

  return (
    <div className={`d-flex align-items-end gap-2 mb-3 ${isUser ? 'flex-row-reverse' : ''}`}>
      {/* Avatar */}
      <div className={`rounded-circle d-flex align-items-center justify-content-center flex-shrink-0
        ${isUser ? 'bg-dark' : 'bg-warning'}`}
        style={{ width: 32, height: 32 }}>
        <i className={`bi ${isUser ? 'bi-person-fill text-white' : 'bi-mortarboard-fill text-dark'}`}
          style={{ fontSize: 14 }}></i>
      </div>

      <div style={{ maxWidth: '78%' }}>
        {/* Bubble */}
        <div className={`rounded-3 px-3 py-2 shadow-sm ${isUser
          ? 'bg-dark text-white'
          : 'border-0'}`}
          style={!isUser ? { background: '#f8f9fa' } : {}}>
          <div className="small" style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>
            {msg.content}
          </div>
        </div>

        {/* Sources */}
        {!isUser && sources.length > 0 && (
          <div className="mt-1 d-flex flex-wrap gap-1">
            {sources.map((s, i) => (
              <span key={i} className="badge bg-light text-muted border" style={{ fontSize: '0.68rem' }}>
                <i className="bi bi-file-earmark-text me-1"></i>
                {s.source}{s.page ? `, p.${s.page}` : ''}
              </span>
            ))}
          </div>
        )}

        <div className={`text-muted mt-1 ${isUser ? 'text-end' : ''}`} style={{ fontSize: '0.7rem' }}>
          {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </div>
      </div>
    </div>
  )
}

export default function ChatPage() {
  const { courseId } = useParams()
  const { user } = useAuth()

  const [course, setCourse] = useState(null)
  const [messages, setMessages] = useState([])
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const messagesEndRef = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => {
    const fetchAll = async () => {
      const [courseRes, historyRes] = await Promise.all([
        client.get(`/api/courses/${courseId}`),
        client.get(`/api/chat/${courseId}/history`),
      ])
      setCourse(courseRes.data)
      setMessages(historyRes.data)
    }
    fetchAll().catch(() => setError('Failed to load chat'))
  }, [courseId])

  // Auto-scroll to bottom
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, sending])

  const sendMessage = async () => {
    const text = input.trim()
    if (!text || sending) return

    const optimisticMsg = {
      id: Date.now(),
      role: 'user',
      content: text,
      created_at: new Date().toISOString(),
      sources: null,
    }
    setMessages(prev => [...prev, optimisticMsg])
    setInput('')
    setSending(true)
    setError('')

    try {
      const { data } = await client.post(`/api/chat/${courseId}/message`, { content: text })
      setMessages(prev => [...prev, data.message])
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to get response. Is SGLang running?')
      // Remove optimistic message on error
      setMessages(prev => prev.filter(m => m.id !== optimisticMsg.id))
    } finally {
      setSending(false)
      inputRef.current?.focus()
    }
  }

  const clearHistory = async () => {
    if (!confirm('Clear all chat history for this course?')) return
    await client.delete(`/api/chat/${courseId}/history`)
    setMessages([])
  }

  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  return (
    <div className="d-flex flex-column" style={{ height: 'calc(100vh - 56px)' }}>
      {/* Chat header */}
      <div className="bg-white border-bottom shadow-sm px-3 py-2 d-flex justify-content-between align-items-center">
        <div className="d-flex align-items-center gap-3">
          <Link to="/student/dashboard" className="btn btn-sm btn-outline-secondary">
            <i className="bi bi-arrow-left"></i>
          </Link>
          <div>
            <div className="fw-bold mb-0">{course?.name || '…'}</div>
            <small className="text-muted">
              <i className="bi bi-mortarboard me-1"></i>
              Lab Assistant · {['', 'Minimal hints', 'Balanced', 'Generous'][course?.hint_level || 2]}
            </small>
          </div>
        </div>
        <button className="btn btn-sm btn-outline-danger" onClick={clearHistory} title="Clear chat">
          <i className="bi bi-trash me-1"></i>Clear
        </button>
      </div>

      {/* Messages area */}
      <div className="flex-grow-1 overflow-auto px-3 py-4"
        style={{ background: 'linear-gradient(180deg, #fff 0%, #fafafa 100%)' }}>
        <div style={{ maxWidth: 760, margin: '0 auto' }}>

          {/* Welcome message */}
          {messages.length === 0 && !sending && (
            <div className="text-center py-5">
              <div className="rounded-circle bg-warning d-inline-flex align-items-center justify-content-center mb-3"
                style={{ width: 64, height: 64 }}>
                <i className="bi bi-mortarboard-fill fs-3 text-dark"></i>
              </div>
              <h5 className="fw-bold">Welcome to {course?.name}</h5>
              <p className="text-muted" style={{ maxWidth: 400, margin: '0 auto' }}>
                I'm your lab assistant. Ask me anything about this course — I'll guide you
                to the answer rather than just telling you directly. Let's learn together!
              </p>
              <div className="mt-3 d-flex flex-wrap justify-content-center gap-2">
                {['Help me understand this concept', 'I'm stuck on a problem', 'Can you explain…', 'What formula should I use?'].map(hint => (
                  <button
                    key={hint}
                    className="btn btn-sm btn-outline-warning"
                    onClick={() => { setInput(hint); inputRef.current?.focus() }}
                  >
                    {hint}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Message list */}
          {messages.map(m => (
            <Message key={m.id} msg={m} isUser={m.role === 'user'} />
          ))}

          {/* Typing indicator */}
          {sending && <TypingIndicator />}

          {/* Error */}
          {error && (
            <div className="alert alert-danger py-2 small">
              <i className="bi bi-exclamation-triangle me-2"></i>{error}
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Input bar */}
      <div className="bg-white border-top px-3 py-3">
        <div style={{ maxWidth: 760, margin: '0 auto' }}>
          <div className="input-group shadow-sm">
            <textarea
              ref={inputRef}
              className="form-control border-end-0"
              rows={1}
              placeholder="Ask a question about the course material…"
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKey}
              style={{ resize: 'none', maxHeight: 120 }}
              disabled={sending}
            />
            <button
              className="btn btn-warning px-4 border border-start-0"
              onClick={sendMessage}
              disabled={!input.trim() || sending}
              style={{ borderLeft: 'none' }}
            >
              {sending
                ? <span className="spinner-border spinner-border-sm" />
                : <i className="bi bi-send-fill"></i>
              }
            </button>
          </div>
          <div className="text-muted mt-1" style={{ fontSize: '0.72rem' }}>
            <i className="bi bi-info-circle me-1"></i>
            Press <kbd>Enter</kbd> to send · <kbd>Shift+Enter</kbd> for new line
          </div>
        </div>
      </div>

      {/* Bounce animation */}
      <style>{`
        @keyframes bounce {
          0%, 60%, 100% { transform: translateY(0); }
          30% { transform: translateY(-6px); }
        }
      `}</style>
    </div>
  )
}
