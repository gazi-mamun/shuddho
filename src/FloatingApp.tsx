import { useCallback, useEffect, useRef, useState } from 'react'
import { TONES, type Tone } from '../electron/shared/types'
import { formatHotkeyLabel } from './hotkey'

export function FloatingApp(): React.JSX.Element {
  const [sourceText, setSourceText] = useState('')
  const [result, setResult] = useState('')
  const [tone, setTone] = useState<Tone>('neutral')
  const [chatMessage, setChatMessage] = useState('')
  const [showRefine, setShowRefine] = useState(false)
  const [loading, setLoading] = useState(false)
  const [replacing, setReplacing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ollamaOn, setOllamaOn] = useState(false)
  const [modelName, setModelName] = useState('')
  const [durationMs, setDurationMs] = useState<number | null>(null)
  const [hotkeyLabel, setHotkeyLabel] = useState('Alt + Shift + S')
  const requestSeq = useRef(0)

  const refreshStatus = useCallback(async () => {
    try {
      const status = await window.shuddho.ollamaStatus()
      setOllamaOn(status.available)
      const settings = await window.shuddho.getSettings()
      setModelName(settings.model)
      setTone(settings.defaultTone)
      setHotkeyLabel(formatHotkeyLabel(settings.hotkey))
    } catch {
      setOllamaOn(false)
    }
  }, [])

  const runRewrite = useCallback(
    async (
      nextTone: Tone,
      text: string,
      options?: {
        previousOutput?: string
        customInstruction?: string
      }
    ) => {
      if (!text.trim()) {
        setError(`Select text in any app, then press ${hotkeyLabel}.`)
        return
      }

      const seq = ++requestSeq.current
      setLoading(true)
      setError(null)

      try {
        const instruction = options?.customInstruction?.trim()
        const isFollowUp = Boolean(options?.previousOutput || instruction)
        const response = isFollowUp
          ? await window.shuddho.retry({
              text,
              mode: instruction ? 'custom' : 'improve',
              tone: nextTone,
              previousOutput: options?.previousOutput,
              customInstruction: instruction
            })
          : await window.shuddho.rewrite({
              text,
              mode: 'improve',
              tone: nextTone
            })

        if (seq !== requestSeq.current) return
        setResult(response.text)
        setDurationMs(response.durationMs)
        setModelName(response.model)
      } catch (err) {
        if (seq !== requestSeq.current) return
        setError(err instanceof Error ? err.message : 'Rewrite failed.')
      } finally {
        if (seq === requestSeq.current) setLoading(false)
      }
    },
    [hotkeyLabel]
  )

  const doReplace = useCallback(async () => {
    if (!result || loading || replacing) return
    setReplacing(true)
    setError(null)
    try {
      await window.shuddho.replaceText(result)
      await window.shuddho.hideFloating()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Replace failed. Click WhatsApp and press Ctrl+V — text is already copied.'
      )
    } finally {
      setReplacing(false)
    }
  }, [result, loading, replacing])

  const sendChat = useCallback(() => {
    const instruction = chatMessage.trim()
    if (!instruction || loading || !sourceText.trim()) return
    setChatMessage('')
    void runRewrite(tone, sourceText, {
      previousOutput: result || sourceText,
      customInstruction: instruction
    })
  }, [chatMessage, loading, sourceText, tone, result, runRewrite])

  useEffect(() => {
    void refreshStatus()
    const id = window.setInterval(() => void refreshStatus(), 8000)
    return () => window.clearInterval(id)
  }, [refreshStatus])

  useEffect(() => {
    const offCapture = window.shuddho.onCapture(({ text, source, autoRewrite, tone: t }) => {
      setSourceText(text)
      setResult('')
      setError(null)
      setDurationMs(null)
      setShowRefine(false)
      setChatMessage('')
      if (!text) {
        setError(
          source === 'clipboard'
            ? 'No selection found. Copied clipboard text was empty.'
            : `No text selected. Select text, then press ${hotkeyLabel}.`
        )
        return
      }
      if (autoRewrite) {
        const nextTone = t ?? tone
        setTone(nextTone)
        void runRewrite(nextTone, text)
      }
    })
    return () => offCapture()
  }, [runRewrite, tone, hotkeyLabel])

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        if (replacing) return
        e.preventDefault()
        void window.shuddho.hideFloating()
        return
      }
      if (e.key === 'Enter' && !e.shiftKey && !e.altKey && !e.metaKey) {
        const target = e.target as HTMLElement | null
        if (target && (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT')) return
        if (!result || loading || replacing) return
        // Wait for Enter keyup so it does not leak into Chrome (send message / close UI)
        e.preventDefault()
        e.stopPropagation()
        let done = false
        const run = (): void => {
          if (done) return
          done = true
          window.removeEventListener('keyup', onUp)
          void doReplace()
        }
        const onUp = (ev: KeyboardEvent): void => {
          if (ev.key === 'Enter') run()
        }
        window.addEventListener('keyup', onUp)
        window.setTimeout(run, 350)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [result, loading, replacing, doReplace])

  const onToneChange = (next: Tone): void => {
    setTone(next)
    if (sourceText.trim()) {
      void runRewrite(next, sourceText)
    }
  }

  const toneLabel = TONES.find((t) => t.id === tone)?.label ?? tone

  const onDragStart = (e: React.MouseEvent): void => {
    if (e.button !== 0) return
    const target = e.target as HTMLElement | null
    if (target?.closest('button, a, input, select, textarea, .no-drag')) return
    window.shuddho.startWindowDrag()
    const end = (): void => {
      window.shuddho.endWindowDrag()
      window.removeEventListener('mouseup', end)
      window.removeEventListener('blur', end)
    }
    window.addEventListener('mouseup', end)
    window.addEventListener('blur', end)
  }

  return (
    <div className="shell">
      <div className="panel">
        <header className="titlebar" onMouseDown={onDragStart}>
          <div className="titlebar-grip" aria-hidden>
            <span />
            <span />
            <span />
          </div>
          <div className="titlebar-brand">Shuddho</div>
          <div className="titlebar-actions no-drag">
            <div className="status" title={ollamaOn ? 'Ollama reachable' : 'Ollama offline'}>
              <span className={`status-dot ${ollamaOn ? 'on' : 'off'}`} />
              Local
            </div>
            <button
              className="icon-btn"
              title="Settings"
              onClick={() => void window.shuddho.openSettings()}
              aria-label="Settings"
              disabled={replacing}
            >
              <GearIcon />
            </button>
            <button
              className="icon-btn"
              title="Close"
              onClick={() => void window.shuddho.hideFloating()}
              aria-label="Close"
              disabled={replacing}
            >
              <CloseIcon />
            </button>
          </div>
        </header>

        <div className="panel-body">
          <p className="privacy">
            <strong>Your writing never leaves your computer.</strong>
          </p>

          <div className="tone-row no-drag">
            <label htmlFor="tone">Tone</label>
            <select
              id="tone"
              value={tone}
              onChange={(e) => onToneChange(e.target.value as Tone)}
              disabled={loading || replacing}
            >
              {TONES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <section className="result no-drag">
            <div className="result-label">
              <span>{loading ? 'Refining…' : result ? `${toneLabel} result` : 'Result'}</span>
              <span className="meta">
                {modelName || 'No model'}
                {durationMs != null && !loading ? ` · ${(durationMs / 1000).toFixed(1)}s` : ''}
              </span>
            </div>

            <div
              className={`result-box ${!result && !loading ? 'placeholder' : ''} ${loading ? 'loading' : ''}`}
            >
              {loading ? (
                <div className="skeleton" aria-hidden>
                  <span />
                  <span />
                </div>
              ) : result ? (
                result
              ) : (
                `Select text anywhere, then press ${hotkeyLabel}.`
              )}
            </div>

            {error && <div className="error">{error}</div>}
          </section>

          <div className="panel-bottom no-drag">
            {result && !loading && (
              <div className="refine-toggle">
                {!showRefine ? (
                  <button
                    type="button"
                    className="btn btn-ghost refine-open"
                    onClick={() => setShowRefine(true)}
                  >
                    Refine further…
                  </button>
                ) : (
                  <div className="chat-box">
                    <div className="chat-box-head">
                      <label htmlFor="chat-refine">Refine with the model</label>
                      <button
                        type="button"
                        className="link-btn"
                        onClick={() => {
                          setShowRefine(false)
                          setChatMessage('')
                        }}
                      >
                        Hide
                      </button>
                    </div>
                    <div className="chat-row">
                      <textarea
                        id="chat-refine"
                        rows={2}
                        placeholder="e.g. Make it warmer, keep it short…"
                        value={chatMessage}
                        disabled={loading || !sourceText.trim()}
                        onChange={(e) => setChatMessage(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault()
                            sendChat()
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="btn btn-secondary chat-send"
                        disabled={loading || !sourceText.trim() || !chatMessage.trim()}
                        onClick={sendChat}
                      >
                        Send
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <footer className="footer">
              <button
                type="button"
                className={`btn btn-primary${replacing ? ' is-busy' : ''}`}
                disabled={!result || loading || replacing}
                onClick={() => void doReplace()}
                title="Enter"
                aria-busy={replacing}
              >
                {replacing ? (
                  <>
                    <span className="btn-spinner" aria-hidden />
                    Replacing…
                  </>
                ) : (
                  'Replace'
                )}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={!result || loading || replacing}
                onClick={() => void window.shuddho.copyText(result)}
                title="Copy"
              >
                Copy
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                disabled={!sourceText.trim() || loading || replacing}
                onClick={() => void runRewrite(tone, sourceText)}
              >
                Retry
              </button>
            </footer>
          </div>
        </div>
      </div>
    </div>
  )
}

function GearIcon(): React.JSX.Element {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Z"
        stroke="currentColor"
        strokeWidth="1.7"
      />
      <path
        d="M19.4 13a7.8 7.8 0 0 0 .1-2l2-1.2-2-3.4-2.3.6a7.7 7.7 0 0 0-1.7-1L15 3h-4l-.5 2.9a7.7 7.7 0 0 0-1.7 1L6.5 6.4l-2 3.4 2 1.2a7.8 7.8 0 0 0 0 2l-2 1.2 2 3.4 2.3-.6a7.7 7.7 0 0 0 1.7 1L11 21h4l.5-2.9a7.7 7.7 0 0 0 1.7-1l2.3.6 2-3.4-2-1.2Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function CloseIcon(): React.JSX.Element {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M6 6l12 12M18 6 6 18" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  )
}
