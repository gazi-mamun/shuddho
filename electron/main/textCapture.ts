import { clipboard, type BrowserWindow } from 'electron'
import {
  focusTargetAndPaste,
  rememberForegroundWindow,
  snapshotInputFocus
} from './focusPaste'

export interface CaptureResult {
  text: string
  source: 'selection' | 'clipboard' | 'empty'
  cut: boolean
}

/**
 * Capture selected text.
 * Prefer Ctrl+X so the caret stays ready for paste in Chrome / WhatsApp Web.
 */
export async function captureSelectedText(
  sendKeys: (keys: string) => Promise<void>
): Promise<CaptureResult> {
  await rememberForegroundWindow()

  const previous = safeReadClipboard()
  const previousHtml = clipboard.readHTML()
  const previousRtf = clipboard.readRTF()
  const marker = `__shuddho_${Date.now()}_${Math.random().toString(36).slice(2)}__`

  clipboard.writeText(marker)
  await sleep(40)

  await sendKeys('ctrl+x')
  await sleep(220)

  let captured = safeReadClipboard()
  let cut = true

  if (!captured || captured === marker) {
    cut = false
    clipboard.writeText(marker)
    await sleep(40)
    await sendKeys('ctrl+c')
    await sleep(220)
    captured = safeReadClipboard()
  }

  // While Chrome still has the compose box focused, remember where to paste back
  if (captured && captured !== marker) {
    await snapshotInputFocus()
  }

  restoreClipboard(previous, previousHtml, previousRtf)

  if (!captured || captured === marker) {
    if (previous?.trim() && previous !== marker) {
      return { text: previous, source: 'clipboard', cut: false }
    }
    return { text: '', source: 'empty', cut: false }
  }

  console.log('[shuddho] captured', { len: captured.length, cut })
  return { text: captured, source: 'selection', cut }
}

/**
 * Paste replacement: restore input focus, then Ctrl+V (same path as cut).
 */
export async function replaceSelectedText(
  text: string,
  sendKeys: (keys: string) => Promise<void>
): Promise<void> {
  await focusTargetAndPaste(text, sendKeys)
}

function safeReadClipboard(): string {
  try {
    return clipboard.readText()
  } catch {
    return ''
  }
}

function restoreClipboard(text: string, html: string, rtf: string): void {
  try {
    if (html) {
      clipboard.write({ text: text || ' ', html })
      return
    }
    if (rtf) {
      clipboard.write({ text: text || ' ', rtf })
      return
    }
    clipboard.writeText(text ?? '')
  } catch {
    // best-effort
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function withHiddenPanel<T>(
  panel: BrowserWindow | null,
  fn: () => Promise<T>
): Promise<T> {
  const wasVisible = panel?.isVisible() ?? false
  if (panel && wasVisible) {
    panel.hide()
    await sleep(80)
  }
  try {
    return await fn()
  } finally {
    // caller decides
  }
}
