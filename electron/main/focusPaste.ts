import { execFile } from 'child_process'
import { promisify } from 'util'
import { writeFile, unlink } from 'fs/promises'
import { join } from 'path'
import { tmpdir } from 'os'
import { clipboard } from 'electron'

const execFileAsync = promisify(execFile)

let lastTargetHwnd = '0'
let lastTargetPid = 0
/** Child HWND that had keyboard focus at capture (e.g. Chrome render widget). */
let lastFocusHwnd = '0'
/** Screen coordinates of the caret at capture — used to click-focus the input. */
let lastCaretX = 0
let lastCaretY = 0
let hasCaretPoint = false

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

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

/**
 * Snapshot the focused control + caret AFTER a successful cut/copy,
 * while Chrome still has the input focused.
 */
export async function snapshotInputFocus(): Promise<void> {
  const name = typeName('ShuddhoCaret')
  const script = `
$ErrorActionPreference = 'Stop'
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class ${name} {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll")] public static extern bool GetGUIThreadInfo(uint idThread, ref GUITHREADINFO info);
  [StructLayout(LayoutKind.Sequential)]
  public struct RECT { public int left, top, right, bottom; }
  [StructLayout(LayoutKind.Sequential)]
  public struct GUITHREADINFO {
    public int cbSize; public int flags;
    public IntPtr hwndActive; public IntPtr hwndFocus; public IntPtr hwndCapture;
    public IntPtr hwndMenuOwner; public IntPtr hwndMoveSize; public IntPtr hwndCaret;
    public RECT rcCaret;
  }
  public static string Snapshot() {
    uint unused = 0;
    IntPtr fg = GetForegroundWindow();
    uint tid = GetWindowThreadProcessId(fg, out unused);
    GUITHREADINFO info = new GUITHREADINFO();
    info.cbSize = Marshal.SizeOf(typeof(GUITHREADINFO));
    if (!GetGUIThreadInfo(tid, ref info)) return "0|0|0|0";
    IntPtr focus = info.hwndFocus != IntPtr.Zero ? info.hwndFocus : info.hwndCaret;
    int cx = 0; int cy = 0; int has = 0;
    if (info.rcCaret.right > info.rcCaret.left || info.rcCaret.bottom > info.rcCaret.top) {
      cx = info.rcCaret.left + Math.Max(1, (info.rcCaret.right - info.rcCaret.left) / 2);
      cy = info.rcCaret.top + Math.Max(1, (info.rcCaret.bottom - info.rcCaret.top) / 2);
      has = 1;
    }
    long f = focus != IntPtr.Zero ? focus.ToInt64() : 0;
    return f.ToString() + "|" + cx.ToString() + "|" + cy.ToString() + "|" + has.ToString();
  }
}
"@
Write-Output ([${name}]::Snapshot())
`
  const file = join(tmpdir(), `shuddho-caret-${Date.now()}.ps1`)
  try {
    await writeFile(file, script, 'utf8')
    const { stdout } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', file],
      { windowsHide: true, timeout: 4000 }
    )
    const line = (stdout || '').trim().split(/\r?\n/).filter(Boolean).pop() || ''
    const [focus, x, y, has] = line.split('|')
    lastFocusHwnd = focus && focus !== '0' ? focus : '0'
    lastCaretX = Number(x) || 0
    lastCaretY = Number(y) || 0
    hasCaretPoint = has === '1' && lastCaretX !== 0 && lastCaretY !== 0
    console.log('[shuddho] snapshot input', {
      focus: lastFocusHwnd,
      caret: hasCaretPoint ? { x: lastCaretX, y: lastCaretY } : null
    })
  } catch (err) {
    console.error('[shuddho] snapshotInputFocus failed', err)
  } finally {
    unlink(file).catch(() => undefined)
  }
}

export function getLastTargetHwnd(): string {
  return lastTargetHwnd
}

export function getLastTargetPid(): number {
  return lastTargetPid
}

/**
 * Bring Chrome/WhatsApp back and put keyboard focus into the original input.
 * Does NOT paste — caller must send Ctrl+V with the same SendKeys path as cut.
 */
export async function activateTargetForPaste(): Promise<void> {
  if ((!lastTargetHwnd || lastTargetHwnd === '0') && !lastTargetPid) {
    throw new Error(
      'No target window remembered. Select text in WhatsApp, press Ctrl+Shift+R, then Replace.'
    )
  }

  const hwnd = lastTargetHwnd
  const procId = lastTargetPid
  const focusHwnd = lastFocusHwnd
  const caretX = lastCaretX
  const caretY = lastCaretY
  const clickCaret = hasCaretPoint ? 1 : 0
  const name = typeName('ShuddhoAct')
  const scriptFile = join(tmpdir(), `shuddho-activate-${Date.now()}.ps1`)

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
  [DllImport("user32.dll")] public static extern bool SetFocus(IntPtr hWnd);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint dwFlags, uint dx, uint dy, uint dwData, UIntPtr dwExtraInfo);
  [DllImport("user32.dll")] public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();

  public const int SW_RESTORE = 9;
  public const uint MOUSEEVENTF_LEFTDOWN = 0x0002;
  public const uint MOUSEEVENTF_LEFTUP = 0x0004;
  public const byte VK_SHIFT = 0x10;
  public const byte VK_CONTROL = 0x11;
  public const byte VK_MENU = 0x12;
  public const byte VK_LWIN = 0x5B;
  public const byte VK_RWIN = 0x5C;
  public const uint KEYEVENTF_KEYUP = 0x0002;

  public static void ReleaseModifiers() {
    keybd_event(VK_CONTROL, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
    keybd_event(VK_SHIFT, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
    keybd_event(VK_MENU, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
    keybd_event(VK_LWIN, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
    keybd_event(VK_RWIN, 0, KEYEVENTF_KEYUP, UIntPtr.Zero);
  }

  public static string Activate(IntPtr hWnd, uint targetPid, IntPtr focusHwnd, int caretX, int caretY, int doClick) {
    ReleaseModifiers();
    uint unused1 = 0;
    uint unused2 = 0;
    AllowSetForegroundWindow(-1);
    if (hWnd != IntPtr.Zero && IsIconic(hWnd)) ShowWindow(hWnd, SW_RESTORE);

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

    string step = "fg";
    if (focusHwnd != IntPtr.Zero) {
      SetFocus(focusHwnd);
      step = "setfocus";
    }

    if (doClick == 1 && caretX > 0 && caretY > 0) {
      SetCursorPos(caretX, caretY);
      System.Threading.Thread.Sleep(30);
      mouse_event(MOUSEEVENTF_LEFTDOWN, 0, 0, 0, UIntPtr.Zero);
      System.Threading.Thread.Sleep(20);
      mouse_event(MOUSEEVENTF_LEFTUP, 0, 0, 0, UIntPtr.Zero);
      step = "click";
    }

    if (fgTid != 0) AttachThreadInput(curTid, fgTid, false);
    if (targetTid != 0) AttachThreadInput(curTid, targetTid, false);
    if (targetPid != 0) AllowSetForegroundWindow(unchecked((int)targetPid));
    if (hWnd != IntPtr.Zero) SetForegroundWindow(hWnd);
    ReleaseModifiers();
    return step;
  }
}
"@

$hwnd = [IntPtr]${hwnd}
$procId = ${procId}
$focus = [IntPtr]${focusHwnd}
$caretX = ${caretX}
$caretY = ${caretY}
$doClick = ${clickCaret}

$ok = $false
try {
  $wshell = New-Object -ComObject WScript.Shell
  if ($procId -ne 0) { $ok = [bool]$wshell.AppActivate($procId) }
} catch {}

$step = [${name}]::Activate($hwnd, [uint32]$procId, $focus, $caretX, $caretY, $doClick)
Start-Sleep -Milliseconds 280
Write-Output ("activate=ok step=" + $step + " appActivate=" + $ok)
`

  try {
    await writeFile(scriptFile, script, 'utf8')
    const { stdout, stderr } = await execFileAsync(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptFile],
      { windowsHide: true, timeout: 10000 }
    )
    const out = (stdout || '').trim()
    console.log('[shuddho] activate', out, stderr ? String(stderr).trim() : '')
    if (!out.includes('activate=ok')) {
      throw new Error('Could not focus the other app.')
    }
  } catch (err) {
    console.error('[shuddho] activate failed', err)
    throw new Error(
      'Could not focus WhatsApp/Chrome. Click the message box and press Ctrl+V — text is already copied.'
    )
  } finally {
    unlink(scriptFile).catch(() => undefined)
  }
}

/**
 * Activate the original input, then paste with the SAME SendKeys Ctrl+V path as cut.
 * WM_PASTE is unreliable in Chrome (reports success, pastes nothing).
 */
export async function focusTargetAndPaste(
  text: string,
  sendKeys: (keys: string) => Promise<void>
): Promise<void> {
  clipboard.writeText(text)
  await sleep(120)
  await activateTargetForPaste()
  await sleep(200)
  // Same mechanism that successfully cuts text from WhatsApp/Chrome
  await sendKeys('ctrl+v')
  await sleep(120)
  console.log('[shuddho] paste sent via sendKeys ctrl+v')
}
