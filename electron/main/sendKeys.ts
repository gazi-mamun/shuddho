import { execFile } from 'child_process'
import { promisify } from 'util'
import { writeFile, unlink } from 'fs/promises'
import { join } from 'path'
import { tmpdir } from 'os'

const execFileAsync = promisify(execFile)

/**
 * Send keystrokes on Windows via PowerShell + WinForms SendKeys.
 */
export async function sendKeysWindows(keys: string): Promise<void> {
  const mapped = mapKeys(keys)
  const script = `
Add-Type -AssemblyName System.Windows.Forms
Start-Sleep -Milliseconds 60
[System.Windows.Forms.SendKeys]::SendWait('${mapped}')
`
  const file = join(tmpdir(), `shuddho-keys-${Date.now()}.ps1`)
  try {
    await writeFile(file, script, 'utf8')
    await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', file],
      { windowsHide: true, timeout: 5000 }
    )
  } finally {
    unlink(file).catch(() => undefined)
  }
}

function mapKeys(keys: string): string {
  const k = keys.toLowerCase().replace(/\s+/g, '')
  if (k === 'ctrl+c' || k === 'control+c') return '^c'
  if (k === 'ctrl+x' || k === 'control+x') return '^x'
  if (k === 'ctrl+v' || k === 'control+v') return '^v'
  if (k === 'ctrl+a' || k === 'control+a') return '^a'
  if (k === 'enter') return '{ENTER}'
  if (k === 'esc' || k === 'escape') return '{ESC}'
  return keys.replace(/([+^%~(){}])/g, '{$1}')
}
