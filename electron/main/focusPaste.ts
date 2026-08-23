import { execFile } from 'child_process'
import { promisify } from 'util'
import { writeFile, unlink } from 'fs/promises'
import { join } from 'path'
import { tmpdir } from 'os'
import { clipboard } from 'electron'

const execFileAsync = promisify(execFile)

let lastTargetHwnd = '0'
let lastTargetPid = 0

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** Unique type name so Add-Type never collides across runs. */
function typeName(prefix: string): string {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

/**
 * Remember the foreground window + PID before Shuddho steals focus.
 */
export async function rememberForegroundWindow(): Promise<string> {
  const name = typeName('ShuddhoFocus')
  const script = `
$ErrorActionPreference = 'Stop'
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class ${name} {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
}
"@
$h = [${name}]::GetForegroundWindow()
$procId = 0
[void][${name}]::GetWindowThreadProcessId($h, [ref]$procId)
Write-Output ($h.ToInt64().ToString() + "|" + $procId.ToString())
`
  const file = join(tmpdir(), `shuddho-hwnd-get-${Date.now()}.ps1`)
  try {
    await writeFile(file, script, 'utf8')
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', file],
      { windowsHide: true, timeout: 4000 }
    )
    const line = (stdout || '').trim().split(/\r?\n/).filter(Boolean).pop() || ''
    const [hwnd, pidStr] = line.split('|')
    if (hwnd && hwnd !== '0') {
      lastTargetHwnd = hwnd
      lastTargetPid = Number(pidStr) || 0
      console.log('[shuddho] remembered target', { hwnd: lastTargetHwnd, pid: lastTargetPid })
      return hwnd
    }
  } catch (err) {
    console.error('[shuddho] rememberForegroundWindow failed', err)
  } finally {
    unlink(file).catch(() => undefined)
  }
  return lastTargetHwnd
}

export function getLastTargetHwnd(): string {
  return lastTargetHwnd
}

export function getLastTargetPid(): number {
  return lastTargetPid
}

/**
 * Bring the source app (Chrome / WhatsApp) to the foreground.
 */
export async function activateTargetWindow(): Promise<void> {
  if ((!lastTargetHwnd || lastTargetHwnd === '0') && !lastTargetPid) {
    throw new Error(
      'No target window remembered. Select text in WhatsApp, press Ctrl+Shift+R, then Replace.'
    )
  }

  const hwnd = lastTargetHwnd
  const procId = lastTargetPid
  const name = typeName('ShuddhoAct')
  const scriptFile = join(tmpdir(), `shuddho-activate-${Date.now()}.ps1`)

  // PowerShell Add-Type uses an older C# compiler — never use `out _` discards.
  const script = `
$ErrorActionPreference = 'Stop'
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class ${name} {
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool AllowSetForegroundWindow(int dwProcessId);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  public const int SW_RESTORE = 9;
  public const int SW_SHOW = 5;

  public static void Force(IntPtr hWnd, uint targetPid) {
    uint unused1 = 0;
    uint unused2 = 0;
    AllowSetForegroundWindow(-1);
    if (hWnd != IntPtr.Zero) {
      if (IsIconic(hWnd)) ShowWindow(hWnd, SW_RESTORE);
      else ShowWindow(hWnd, SW_SHOW);
    }
    IntPtr fg = GetForegroundWindow();
    uint fgTid = GetWindowThreadProcessId(fg, out unused1);
    uint targetTid = hWnd != IntPtr.Zero ? GetWindowThreadProcessId(hWnd, out unused2) : 0;
    uint curTid = GetCurrentThreadId();
    if (fgTid != 0) AttachThreadInput(curTid, fgTid, true);
    if (targetTid != 0) AttachThreadInput(curTid, targetTid, true);
    if (hWnd != IntPtr.Zero) {
      BringWindowToTop(hWnd);
      SetForegroundWindow(hWnd);
    }
    if (fgTid != 0) AttachThreadInput(curTid, fgTid, false);
    if (targetTid != 0) AttachThreadInput(curTid, targetTid, false);
    if (targetPid != 0) AllowSetForegroundWindow(unchecked((int)targetPid));
    if (hWnd != IntPtr.Zero) SetForegroundWindow(hWnd);
  }
}
"@

$hwnd = [IntPtr]${hwnd}
$procId = ${procId}

$ok = $false
try {
  $wshell = New-Object -ComObject WScript.Shell
  if ($procId -ne 0) { $ok = [bool]$wshell.AppActivate($procId) }
  if (-not $ok -and $hwnd -ne [IntPtr]::Zero) {
    try { $ok = [bool]$wshell.AppActivate($hwnd.ToInt32()) } catch {}
  }
} catch {}

[${name}]::Force($hwnd, [uint32]$procId)
Start-Sleep -Milliseconds 200
Write-Output ("ok=" + $ok)
`

  try {
    await writeFile(scriptFile, script, 'utf8')
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptFile],
      { windowsHide: true, timeout: 8000 }
    )
    console.log('[shuddho] activate', (stdout || '').trim())
  } catch (err) {
    console.error('[shuddho] activate failed', err)
    throw new Error('Could not focus WhatsApp/Chrome. Click it, then press Ctrl+V — text is copied.')
  } finally {
    unlink(scriptFile).catch(() => undefined)
  }
}

/**
 * Activate target + Ctrl+V via keybd_event (not SendKeys).
 * SendKeys '^v' typed plain "v" when Add-Type failed / focus was wrong.
 * PowerShell Add-Type cannot use C# `out _` — use real out variables.
 */
export async function focusTargetAndPaste(
  text: string,
  _sendKeys: (keys: string) => Promise<void>
): Promise<void> {
  if ((!lastTargetHwnd || lastTargetHwnd === '0') && !lastTargetPid) {
    throw new Error(
      'No target window remembered. Select text in WhatsApp, press Ctrl+Shift+R, then Replace.'
    )
  }

  clipboard.writeText(text)
  await sleep(80)

  const hwnd = lastTargetHwnd
  const procId = lastTargetPid
  const name = typeName('ShuddhoPaste')
  const scriptFile = join(tmpdir(), `shuddho-paste-${Date.now()}.ps1`)

  const script = `
$ErrorActionPreference = 'Stop'
Add-Type @"
using System;
using System.Runtime.InteropServices;

public class ${name} {
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool BringWindowToTop(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool AllowSetForegroundWindow(int dwProcessId);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);

  public const int SW_RESTORE = 9;
  public const int SW_SHOW = 5;
  public const byte VK_CONTROL = 0x11;
  public const byte VK_V = 0x56;
  public const uint KEYEVENTF_KEYUP = 0x0002;

  public static void Force(IntPtr hWnd, uint targetPid) {
    uint unused1 = 0;
    uint unused2 = 0;
    AllowSetForegroundWindow(-1);
    if (hWnd != IntPtr.Zero) {
      if (IsIconic(hWnd)) ShowWindow(hWnd, SW_RESTORE);
      else ShowWindow(hWnd, SW_SHOW);
    }
    IntPtr fg = GetForegroundWindow();
    uint fgTid = GetWindowThreadProcessId(fg, out unused1);
    uint targetTid = hWnd != IntPtr.Zero ? GetWindowThreadProcessId(hWnd, out unused2) : 0;
    uint curTid = GetCurrentThreadId();
    if (fgTid != 0) AttachThreadInput(curTid, fgTid, true);
    if (targetTid != 0) AttachThreadInput(curTid, targetTid, true);
    if (hWnd != IntPtr.Zero) {
      BringWindowToTop(hWnd);
      SetForegroundWindow(hWnd);
    }
    if (fgTid != 0) AttachThreadInput(curTid, fgTid, false);
    if (targetTid != 0) AttachThreadInput(curTid, targetTid, false);
    if (targetPid != 0) AllowSetForegroundWindow(unchecked((int)targetPid));
    if (hWnd != IntPtr.Zero) SetForegroundWindow(hWnd);
  }

  public static void CtrlV() {
    keybd_event(VK_CONTROL, 0, 0, UIntPtr.Zero);
    System.Threading.Thread.Sleep(40);
    keybd_event(VK_V, 0, 0, UIntPtr.Zero);
    System.Threading.Thread.Sleep(40);
    keybd_event(VK_V, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
    System.Threading.Thread.Sleep(20);
    keybd_event(VK_CONTROL, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
  }
}
"@

$hwnd = [IntPtr]${hwnd}
$procId = ${procId}

$ok = $false
$wshell = New-Object -ComObject WScript.Shell
if ($procId -ne 0) { $ok = [bool]$wshell.AppActivate($procId) }
if (-not $ok -and $hwnd -ne [IntPtr]::Zero) {
  try { $ok = [bool]$wshell.AppActivate($hwnd.ToInt32()) } catch {}
}

[${name}]::Force($hwnd, [uint32]$procId)
Start-Sleep -Milliseconds 550
[${name}]::CtrlV()
Start-Sleep -Milliseconds 120
Write-Output ("paste=ok appActivate=" + $ok)
`

  try {
    await writeFile(scriptFile, script, 'utf8')
    const { stdout, stderr } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptFile],
      { windowsHide: true, timeout: 12000 }
    )
    const out = (stdout || '').trim()
    const errOut = stderr ? String(stderr).trim() : ''
    console.log('[shuddho] paste', out, errOut)
    if (!out.includes('paste=ok')) {
      throw new Error(errOut || 'Paste did not complete.')
    }
  } catch (err) {
    console.error('[shuddho] paste failed', err)
    throw new Error(
      'Could not paste into the other app. Click the WhatsApp message box and press Ctrl+V — text is already copied.'
    )
  } finally {
    unlink(scriptFile).catch(() => undefined)
  }
}
