import { BrowserWindow, screen, shell } from 'electron'
import { join } from 'path'
import { getSettings } from './settingsStore'

let floatingWindow: BrowserWindow | null = null
let settingsWindow: BrowserWindow | null = null

function preloadPath(): string {
  return join(__dirname, '../preload/index.js')
}

function rendererPage(page: 'index' | 'settings'): string {
  if (process.env.ELECTRON_RENDERER_URL) {
    const base = process.env.ELECTRON_RENDERER_URL
    return page === 'index' ? base : `${base}/settings.html`
  }
  return join(__dirname, `../renderer/${page === 'index' ? 'index' : 'settings'}.html`)
}

export function getFloatingWindow(): BrowserWindow | null {
  return floatingWindow
}

export function getSettingsWindow(): BrowserWindow | null {
  return settingsWindow
}

export function createFloatingWindow(): BrowserWindow {
  if (floatingWindow && !floatingWindow.isDestroyed()) {
    return floatingWindow
  }

  const settings = getSettings()
  const display = screen.getPrimaryDisplay()
  const width = 440
  const height = 520
  const x = Math.round(display.workArea.x + display.workArea.width - width - 24)
  const y = Math.round(display.workArea.y + 72)

  // Avoid transparent windows on Windows — they often render as a blank white surface.
  floatingWindow = new BrowserWindow({
    width,
    height,
    x,
    y,
    show: false,
    frame: false,
    transparent: false,
    resizable: true,
    movable: true,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: settings.alwaysOnTop,
    hasShadow: true,
    backgroundColor: '#f3f7f4',
    webPreferences: {
      preload: preloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  floatingWindow.setAlwaysOnTop(settings.alwaysOnTop, 'screen-saver')
  floatingWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })

  const page = rendererPage('index')
  if (page.startsWith('http')) {
    void floatingWindow.loadURL(page)
  } else {
    void floatingWindow.loadFile(page)
  }

  floatingWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })

  floatingWindow.webContents.on('did-fail-load', (_e, code, desc, url) => {
    console.error('Floating window failed to load', { code, desc, url })
  })

  floatingWindow.webContents.on('console-message', (_e, level, message, line, sourceId) => {
    if (level >= 2) {
      console.error(`[renderer] ${message} (${sourceId}:${line})`)
    }
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    floatingWindow.webContents.openDevTools({ mode: 'detach' })
  }

  floatingWindow.once('ready-to-show', () => {
    floatingWindow?.show()
    floatingWindow?.focus()
  })

  floatingWindow.on('closed', () => {
    floatingWindow = null
  })

  return floatingWindow
}

export function showFloatingWindow(): void {
  const win = createFloatingWindow()
  const settings = getSettings()
  // Re-apply after Replace temporarily disables always-on-top
  win.setAlwaysOnTop(settings.alwaysOnTop, 'screen-saver')
  if (!win.isVisible()) win.show()
  win.focus()
}

export function hideFloatingWindow(): void {
  if (floatingWindow && !floatingWindow.isDestroyed()) {
    floatingWindow.hide()
  }
}

export function toggleFloatingWindow(): void {
  const win = createFloatingWindow()
  if (win.isVisible()) hideFloatingWindow()
  else showFloatingWindow()
}

export function createSettingsWindow(): BrowserWindow {
  if (settingsWindow && !settingsWindow.isDestroyed()) {
    settingsWindow.focus()
    return settingsWindow
  }

  settingsWindow = new BrowserWindow({
    width: 720,
    height: 640,
    show: false,
    title: 'Shuddho Settings',
    autoHideMenuBar: true,
    backgroundColor: '#0f1412',
    webPreferences: {
      preload: preloadPath(),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  const page = rendererPage('settings')
  if (page.startsWith('http')) {
    void settingsWindow.loadURL(page)
  } else {
    void settingsWindow.loadFile(page)
  }

  if (process.env.ELECTRON_RENDERER_URL) {
    settingsWindow.webContents.openDevTools({ mode: 'detach' })
  }

  settingsWindow.once('ready-to-show', () => {
    settingsWindow?.show()
  })

  settingsWindow.on('closed', () => {
    settingsWindow = null
  })

  return settingsWindow
}

export function applyAlwaysOnTop(enabled: boolean): void {
  if (floatingWindow && !floatingWindow.isDestroyed()) {
    floatingWindow.setAlwaysOnTop(enabled, 'screen-saver')
  }
}
