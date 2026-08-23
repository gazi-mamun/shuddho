import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { FloatingApp } from './FloatingApp'
import type { ThemeMode } from '../electron/shared/types'
import './styles/app.css'

function useThemeBootstrap(): void {
  const [theme, setTheme] = useState<ThemeMode>('system')

  useEffect(() => {
    if (!window.shuddho) return
    let unsub = (): void => undefined
    void (async () => {
      try {
        const settings = await window.shuddho.getSettings()
        setTheme(settings.theme)
        unsub = window.shuddho.onSettingsChanged((s) => setTheme(s.theme))
      } catch (err) {
        console.error('Failed to load settings', err)
      }
    })()
    return () => unsub()
  }, [])

  useEffect(() => {
    const root = document.documentElement
    const apply = (): void => {
      const dark =
        theme === 'dark' ||
        (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
      root.dataset.theme = dark ? 'dark' : 'light'
    }
    apply()
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [theme])
}

function MissingApi(): React.JSX.Element {
  return (
    <div className="shell">
      <div className="panel" style={{ padding: 24 }}>
        <div className="brand-name">Shuddho</div>
        <p style={{ color: 'var(--muted)', marginTop: 12 }}>
          The desktop bridge did not load. Close any browser tab at localhost:5173 and use the
          Electron window from <code>npm run dev</code>, or click the tray icon.
        </p>
      </div>
    </div>
  )
}

function Root(): React.JSX.Element {
  useThemeBootstrap()
  if (!window.shuddho) return <MissingApi />
  return <FloatingApp />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>
)
