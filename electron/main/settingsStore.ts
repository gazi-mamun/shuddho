import Store from 'electron-store'
import { DEFAULT_SETTINGS, type AppSettings } from '../shared/types'

const LEGACY_HOTKEYS = new Set([
  'CommandOrControl+Shift+R',
  'Control+Shift+R',
  'Command+Shift+R'
])

const store = new Store<{ settings: AppSettings }>({
  name: 'shuddho-settings',
  defaults: {
    settings: { ...DEFAULT_SETTINGS }
  }
})

export function getSettings(): AppSettings {
  const stored = store.get('settings')
  const merged: AppSettings = { ...DEFAULT_SETTINGS, ...stored }

  // Migrate away from Chrome hard-reload conflict
  if (LEGACY_HOTKEYS.has(merged.hotkey)) {
    merged.hotkey = DEFAULT_SETTINGS.hotkey
    store.set('settings', merged)
  }

  return merged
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
