function isModifierKey(key: string): boolean {
  return key === 'Control' || key === 'Shift' || key === 'Alt' || key === 'Meta'
}

/** Live label while recording (modifiers and/or key currently held). */
export function keyboardEventToLiveLabel(e: KeyboardEvent): string {
  const parts: string[] = []
  if (e.ctrlKey || e.metaKey) parts.push('Ctrl')
  if (e.altKey) parts.push('Alt')
  if (e.shiftKey) parts.push('Shift')

  if (!isModifierKey(e.key)) {
    const mapped = mapKey(e.key, e.code)
    if (mapped) {
      parts.push(
        mapped
          .replace(/^Return$/i, 'Enter')
          .replace(/^num(\d)$/i, 'Num$1')
      )
    }
  }

  return parts.length > 0 ? parts.join(' + ') : 'Press a shortcut…'
}

/** Convert a browser KeyboardEvent into an Electron accelerator string. */
export function keyboardEventToAccelerator(e: KeyboardEvent): string | null {
  if (isModifierKey(e.key)) return null

  const parts: string[] = []
  if (e.ctrlKey || e.metaKey) parts.push('CommandOrControl')
  if (e.altKey) parts.push('Alt')
  if (e.shiftKey) parts.push('Shift')

  const mapped = mapKey(e.key, e.code)
  if (!mapped) return null

  // Require at least one modifier for global shortcuts (avoids eating typing)
  if (parts.length === 0) return null

  parts.push(mapped)
  return parts.join('+')
}

function mapKey(key: string, code: string): string | null {
  if (key.length === 1 && /[a-zA-Z]/.test(key)) return key.toUpperCase()
  if (key.length === 1 && /[0-9]/.test(key)) return key

  const byKey: Record<string, string> = {
    ' ': 'Space',
    Enter: 'Return',
    Escape: 'Escape',
    Tab: 'Tab',
    Backspace: 'Backspace',
    Delete: 'Delete',
    Insert: 'Insert',
    ArrowUp: 'Up',
    ArrowDown: 'Down',
    ArrowLeft: 'Left',
    ArrowRight: 'Right',
    Home: 'Home',
    End: 'End',
    PageUp: 'PageUp',
    PageDown: 'PageDown',
    '+': 'Plus',
    '=': 'Plus',
    '-': '-',
    _: '-',
    ',': ',',
    '.': '.',
    '/': '/',
    '\\': '\\',
    ';': ';',
    "'": "'",
    '[': '[',
    ']': ']',
    '`': '`'
  }

  if (byKey[key]) return byKey[key]

  if (/^F([1-9]|1[0-9]|2[0-4])$/i.test(key)) return key.toUpperCase()

  // Numpad via code
  if (code.startsWith('Numpad')) {
    const n = code.replace('Numpad', '')
    if (/^\d$/.test(n)) return `num${n}`
    if (n === 'Add') return 'Plus'
    if (n === 'Subtract') return '-'
    if (n === 'Decimal') return 'numdec'
    if (n === 'Divide') return 'numdiv'
    if (n === 'Multiply') return 'nummult'
  }

  return null
}

/** Human-readable shortcut for UI copy (Windows-oriented). */
export function formatHotkeyLabel(accelerator: string): string {
  return accelerator
    .replace(/CommandOrControl/gi, 'Ctrl')
    .replace(/Command/gi, 'Cmd')
    .replace(/Control/gi, 'Ctrl')
    .replace(/Return/gi, 'Enter')
    .replace(/\+/g, ' + ')
}

export const LEGACY_HOTKEYS = ['CommandOrControl+Shift+R', 'Control+Shift+R', 'Command+Shift+R']
