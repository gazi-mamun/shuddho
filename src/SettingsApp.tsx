import { useCallback, useEffect, useState } from 'react'
import {
  REWRITE_MODES,
  TONES,
  type AppSettings,
  type OllamaModelInfo,
  type RewriteMode,
  type ThemeMode,
  type Tone
} from '../electron/shared/types'

export function SettingsApp(): React.JSX.Element {
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [models, setModels] = useState<OllamaModelInfo[]>([])
  const [ollamaOn, setOllamaOn] = useState(false)
  const [loadingModels, setLoadingModels] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [version, setVersion] = useState('')

  const refresh = useCallback(async () => {
    const s = await window.shuddho.getSettings()
    setSettings(s)
    const status = await window.shuddho.ollamaStatus()
    setOllamaOn(status.available)
    setVersion(await window.shuddho.getVersion())

    if (status.available) {
      setLoadingModels(true)
      setError(null)
      try {
        const list = await window.shuddho.listModels()
        setModels(list)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not list models.')
        setModels([])
      } finally {
        setLoadingModels(false)
      }
    } else {
      setModels([])
    }
  }, [])

  useEffect(() => {
    void refresh()
    return window.shuddho.onSettingsChanged((s) => setSettings(s))
  }, [refresh])

  if (!settings) {
    return <div className="settings-page" />
  }

  const update = async (partial: Partial<AppSettings>): Promise<void> => {
    const next = await window.shuddho.updateSettings(partial)
    setSettings(next)
  }

  return (
    <div className="settings-page">
      <div className="settings-inner">
        <header className="settings-hero">
          <h1>Shuddho</h1>
          <p>
            100% local AI writing assistant. Your writing never leaves your computer. No accounts,
            no cloud, no telemetry.
          </p>
        </header>

        <section className="settings-card">
          <h2>Local AI</h2>
          <div className="status" style={{ width: 'fit-content' }}>
            <span className={`status-dot ${ollamaOn ? 'on' : 'off'}`} />
            {ollamaOn ? 'Ollama connected' : 'Ollama not detected'}
          </div>
          <div className="field">
            <label htmlFor="baseUrl">Ollama base URL</label>
            <input
              id="baseUrl"
              value={settings.ollamaBaseUrl}
              onChange={(e) => void update({ ollamaBaseUrl: e.target.value })}
              placeholder="http://127.0.0.1:11434"
            />
          </div>
          <button className="btn btn-secondary" style={{ width: 'fit-content' }} onClick={() => void refresh()}>
            Refresh models
          </button>
          {error && <div className="error">{error}</div>}
          {!ollamaOn && (
            <div className="empty-models">
              Install and run <strong>Ollama</strong>, then pull a capable instruction model such as{' '}
              <code>qwen2.5:14b</code>, <code>llama3.1:8b</code>, or <code>mistral-small</code>.
            </div>
          )}
          {ollamaOn && (
            <div className="model-list">
              {loadingModels && <div className="meta">Loading models…</div>}
              {!loadingModels && models.length === 0 && (
                <div className="empty-models">
                  No models installed yet. In a terminal, run{' '}
                  <code>ollama pull qwen2.5:14b</code>
                </div>
              )}
              {models.map((m) => (
                <button
                  key={m.name}
                  className={`model-item ${settings.model === m.name ? 'active' : ''}`}
                  onClick={() => void update({ model: m.name })}
                >
                  <div>
                    <strong>{m.name}</strong>
                    <div className="meta-row">
                      <span>{m.sizeLabel}</span>
                      {m.parameterSize && <span>{m.parameterSize}</span>}
                      {m.quantization && <span>{m.quantization}</span>}
                      {m.contextLength ? <span>{m.contextLength.toLocaleString()} ctx</span> : null}
                    </div>
                    {m.recommendationReason && (
                      <div className="meta-row">{m.recommendationReason}</div>
                    )}
                  </div>
                  {m.recommended && <span className="badge">Recommended</span>}
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="settings-card">
          <h2>Writing defaults</h2>
          <div className="field">
            <label htmlFor="defaultMode">Default mode</label>
            <select
              id="defaultMode"
              value={settings.defaultMode}
              onChange={(e) => void update({ defaultMode: e.target.value as RewriteMode })}
            >
              {REWRITE_MODES.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="defaultTone">Default tone</label>
            <select
              id="defaultTone"
              value={settings.defaultTone}
              onChange={(e) => void update({ defaultTone: e.target.value as Tone })}
            >
              {TONES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
        </section>

        <section className="settings-card">
          <h2>Appearance & shortcuts</h2>
          <div className="field">
            <label htmlFor="theme">Theme</label>
            <select
              id="theme"
              value={settings.theme}
              onChange={(e) => void update({ theme: e.target.value as ThemeMode })}
            >
              <option value="system">System</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="hotkey">Global shortcut</label>
            <input
              id="hotkey"
              value={settings.hotkey}
              onChange={(e) => void update({ hotkey: e.target.value })}
              placeholder="CommandOrControl+Shift+R"
            />
            <div className="meta">Uses Electron accelerator syntax. Default: Ctrl+Shift+R</div>
          </div>
          <Toggle
            title="Always on top"
            description="Keep the floating panel above other windows."
            on={settings.alwaysOnTop}
            onChange={(on) => void update({ alwaysOnTop: on })}
          />
          <Toggle
            title="Launch at startup"
            description="Start Shuddho when Windows signs in."
            on={settings.launchAtStartup}
            onChange={(on) => void update({ launchAtStartup: on })}
          />
          <Toggle
            title="Local history"
            description="Off by default. History storage is not enabled in this MVP."
            on={settings.historyEnabled}
            onChange={(on) => void update({ historyEnabled: on })}
          />
        </section>

        <section className="settings-card">
          <h2>Privacy</h2>
          <p style={{ margin: 0, color: 'var(--muted)', fontSize: 13 }}>
            All rewriting runs through your local Ollama instance. Shuddho does not upload text, create
            accounts, or send analytics.
          </p>
          <div className="meta">Version {version || '0.1.0'}</div>
        </section>
      </div>
    </div>
  )
}

function Toggle(props: {
  title: string
  description: string
  on: boolean
  onChange: (on: boolean) => void
}): React.JSX.Element {
  return (
    <div className="toggle-row">
      <div>
        <strong>{props.title}</strong>
        <p>{props.description}</p>
      </div>
      <button
        className={`switch ${props.on ? 'on' : ''}`}
        onClick={() => props.onChange(!props.on)}
        aria-pressed={props.on}
        aria-label={props.title}
      >
        <span />
      </button>
    </div>
  )
}
