import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { SettingsApp } from './SettingsApp'
import type { ThemeMode } from '../electron/shared/types'
import './styles/app.css'

function useThemeBootstrap(): void {
  const [theme, setTheme] = useState<ThemeMode>('system')

  useEffect(() => {
    let unsub = (): void => undefined
    void (async () => {
      const settings = await window.shuddho.getSettings()
      setTheme(settings.theme)
      unsub = window.shuddho.onSettingsChanged((s) => setTheme(s.theme))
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

function Root(): React.JSX.Element {
  useThemeBootstrap()
  return <SettingsApp />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>
)
