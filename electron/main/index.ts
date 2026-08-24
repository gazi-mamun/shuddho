import {
  app,
  BrowserWindow,
  clipboard,
  globalShortcut,
  ipcMain,
  nativeTheme,
  screen
} from 'electron'
import { OllamaClient, pickRecommendedModel } from '../shared/ollama'
import type {
  AppSettings,
  RefineHint,
  RewriteMode,
  RewriteRequest,
  Tone
} from '../shared/types'
import { sendKeysWindows } from './sendKeys'
import { getSettings, updateSettings } from './settingsStore'
import { captureSelectedText, replaceSelectedText } from './textCapture'
import { rememberForegroundWindow } from './focusPaste'
import { createTray } from './tray'
import {
  applyAlwaysOnTop,
  createFloatingWindow,
  createSettingsWindow,
  getFloatingWindow,
  hideFloatingWindow,
  showFloatingWindow
} from './windows'

const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
}

let ollama = new OllamaClient(getSettings().ollamaBaseUrl)
let lastCapturedText = ''
let lastResultText = ''
/** When capture used Cut, restore this text if the user closes without Replace */
let pendingCutRestore: string | null = null

app.whenReady().then(() => {
  applyTheme(getSettings().theme)
  createFloatingWindow()
  // Do not steal focus at startup — wait for hotkey
  createTray()
  registerHotkey(getSettings().hotkey)
  registerIpc()

  app.on('activate', () => {
    showFloatingWindow()
  })
})

app.on('second-instance', () => {
  showFloatingWindow()
})

app.on('will-quit', () => {
  globalShortcut.unregisterAll()
})

app.on('window-all-closed', () => {
  // Stay in tray on Windows
})

function applyTheme(theme: AppSettings['theme']): void {
  if (theme === 'system') nativeTheme.themeSource = 'system'
  else nativeTheme.themeSource = theme
}

function registerHotkey(accelerator: string): boolean {
  globalShortcut.unregisterAll()
  try {
    const ok = globalShortcut.register(accelerator, () => {
      void handleGlobalInvoke()
    })
    if (!ok) console.error('Failed to register hotkey', accelerator)
    return ok
  } catch (err) {
    console.error('Hotkey error', err)
    return false
  }
}

async function handleGlobalInvoke(): Promise<void> {
  // Must run while Chrome/WhatsApp still has focus
  await rememberForegroundWindow()

  const panel = getFloatingWindow()
  if (panel?.isVisible()) {
    panel.hide()
    await sleep(150)
  }

  const capture = await captureSelectedText(sendKeysWindows)
  lastCapturedText = capture.text.trim()
  pendingCutRestore = capture.cut && lastCapturedText ? lastCapturedText : null

  console.log('[shuddho] invoke', {
    len: lastCapturedText.length,
    cut: capture.cut,
    source: capture.source
  })

  showFloatingWindow()
  const win = getFloatingWindow()
  const settings = getSettings()
  win?.webContents.send('shuddho:capture', {
    text: lastCapturedText,
    source: capture.source,
    cut: capture.cut,
    autoRewrite: Boolean(lastCapturedText),
    mode: settings.defaultMode,
    tone: settings.defaultTone
  })
}

async function restoreCutIfNeeded(): Promise<void> {
  if (!pendingCutRestore) return
  const text = pendingCutRestore
  pendingCutRestore = null
  try {
    const win = getFloatingWindow()
    if (win && !win.isDestroyed()) {
      win.setAlwaysOnTop(false)
      win.hide()
    }
    await sleep(300)
    await replaceSelectedText(text, sendKeysWindows)
  } catch (err) {
    clipboard.writeText(text)
    console.error('[shuddho] restore cut failed — left on clipboard', err)
  }
}

function registerIpc(): void {
  ipcMain.handle('settings:get', () => getSettings())

  ipcMain.handle('settings:update', (_e, partial: Partial<AppSettings>) => {
    const prev = getSettings()
    const next = updateSettings(partial)
    ollama.setBaseUrl(next.ollamaBaseUrl)
    applyTheme(next.theme)

    if (partial.hotkey && partial.hotkey !== prev.hotkey) {
      const ok = registerHotkey(next.hotkey)
      if (!ok) {
        // Revert to previous working shortcut
        updateSettings({ hotkey: prev.hotkey })
        registerHotkey(prev.hotkey)
        throw new Error(
          `Could not register shortcut "${partial.hotkey}". It may already be in use. Previous shortcut restored.`
        )
      }
    }
    if (typeof partial.alwaysOnTop === 'boolean') {
      applyAlwaysOnTop(next.alwaysOnTop)
    }
    if (typeof partial.launchAtStartup === 'boolean') {
      app.setLoginItemSettings({ openAtLogin: next.launchAtStartup })
    }

    const current = getSettings()
    BrowserWindow.getAllWindows().forEach((w) => {
      w.webContents.send('settings:changed', current)
    })
    return current
  })

  ipcMain.handle('ollama:status', async () => {
    const available = await ollama.isAvailable()
    return { available, baseUrl: getSettings().ollamaBaseUrl }
  })

  ipcMain.handle('ollama:list-models', async () => {
    const models = await ollama.listModels()
    const settings = getSettings()
    const recommended = pickRecommendedModel(models, settings.model)
    if (!settings.model && recommended) {
      updateSettings({ model: recommended })
    }
    return models
  })

  ipcMain.handle('rewrite:run', async (_e, request: RewriteRequest) => {
    const settings = getSettings()
    const result = await ollama.rewrite(settings.model, request)
    lastResultText = result.text
    lastCapturedText = request.text
    return result
  })

  ipcMain.handle(
    'rewrite:retry',
    async (
      _e,
      payload: {
        text: string
        mode: RewriteMode
        tone: Tone
        previousOutput?: string
        refineHint?: RefineHint
        customInstruction?: string
      }
    ) => {
      const settings = getSettings()
      const result = await ollama.rewrite(settings.model, {
        text: payload.text,
        mode: payload.mode,
        tone: payload.tone,
        previousOutput: payload.previousOutput,
        refineHint: payload.refineHint,
        customInstruction: payload.customInstruction
      })
      lastResultText = result.text
      return result
    }
  )

  ipcMain.handle('text:capture', async () => {
    await rememberForegroundWindow()
    const panel = getFloatingWindow()
    const wasVisible = panel?.isVisible() ?? false
    if (panel && wasVisible) {
      panel.hide()
      await sleep(120)
    }
    const capture = await captureSelectedText(sendKeysWindows)
    lastCapturedText = capture.text.trim()
    pendingCutRestore = capture.cut && lastCapturedText ? lastCapturedText : null
    if (wasVisible) showFloatingWindow()
    return capture
  })

  ipcMain.handle('text:replace', async (_e, text: string) => {
    if (!text?.trim()) {
      throw new Error('Nothing to replace.')
    }

    clipboard.writeText(text)
    console.log('[shuddho] replace start', { len: text.length })

    const win = getFloatingWindow()
    const settings = getSettings()
    if (win && !win.isDestroyed()) {
      win.setAlwaysOnTop(false)
      win.blur()
      win.hide()
    }

    // Leave our window + let any Enter/modifier keyup finish before focusing Chrome
    await sleep(700)

    try {
      await replaceSelectedText(text, sendKeysWindows)
      pendingCutRestore = null
      console.log('[shuddho] replace ok')
      return true
    } catch (err) {
      clipboard.writeText(text)
      console.error('[shuddho] replace failed', err)
      // Bring Shuddho back so the user sees the error
      if (win && !win.isDestroyed()) {
        win.setAlwaysOnTop(settings.alwaysOnTop, 'screen-saver')
        win.show()
        win.focus()
      }
      const message = err instanceof Error ? err.message : 'Replace failed'
      // Message already tells user text is on clipboard when paste fails
      throw new Error(message)
    }
  })

  ipcMain.handle('text:copy', (_e, text: string) => {
    clipboard.writeText(text)
    return true
  })

  ipcMain.handle('window:hide-floating', async () => {
    await restoreCutIfNeeded()
    hideFloatingWindow()
  })

  ipcMain.handle('window:show-floating', () => {
    showFloatingWindow()
  })

  ipcMain.handle('window:open-settings', () => {
    createSettingsWindow()
  })

  ipcMain.handle('window:close-settings', () => {
    for (const w of BrowserWindow.getAllWindows()) {
      if (w.getTitle().includes('Settings')) w.close()
    }
  })

  const dragState = new WeakMap<
    BrowserWindow,
    { offsetX: number; offsetY: number; timer: NodeJS.Timeout }
  >()

  ipcMain.on('window:drag-start', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win || win.isDestroyed()) return
    const existing = dragState.get(win)
    if (existing) clearInterval(existing.timer)
    const cursor = screen.getCursorScreenPoint()
    const [wx, wy] = win.getPosition()
    const offsetX = cursor.x - wx
    const offsetY = cursor.y - wy
    const timer = setInterval(() => {
      if (win.isDestroyed()) {
        clearInterval(timer)
        dragState.delete(win)
        return
      }
      const c = screen.getCursorScreenPoint()
      win.setPosition(c.x - offsetX, c.y - offsetY)
    }, 16)
    dragState.set(win, { offsetX, offsetY, timer })
  })

  ipcMain.on('window:drag-end', (event) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win) return
    const existing = dragState.get(win)
    if (existing) {
      clearInterval(existing.timer)
      dragState.delete(win)
    }
  })

  ipcMain.handle('app:get-version', () => app.getVersion())
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
