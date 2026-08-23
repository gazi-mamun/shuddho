import Store from 'electron-store'
import { DEFAULT_SETTINGS, type AppSettings } from '../shared/types'

const store = new Store<{ settings: AppSettings }>({
  name: 'shuddho-settings',
  defaults: {
    settings: { ...DEFAULT_SETTINGS }
  }
})

export function getSettings(): AppSettings {
  return { ...DEFAULT_SETTINGS, ...store.get('settings') }
}

export function updateSettings(partial: Partial<AppSettings>): AppSettings {
  const next = { ...getSettings(), ...partial }
  store.set('settings', next)
  return next
}

export function resetSettings(): AppSettings {
  store.set('settings', { ...DEFAULT_SETTINGS })
  return getSettings()
}
