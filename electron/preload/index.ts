import { contextBridge, ipcRenderer } from 'electron'
import type {
  AppSettings,
  CaptureResult,
  OllamaModelInfo,
  RefineHint,
  RewriteMode,
  RewriteRequest,
  RewriteResult,
  Tone
} from '../shared/types'

const api = {
  getSettings: (): Promise<AppSettings> => ipcRenderer.invoke('settings:get'),
  updateSettings: (partial: Partial<AppSettings>): Promise<AppSettings> =>
    ipcRenderer.invoke('settings:update', partial),
  onSettingsChanged: (cb: (settings: AppSettings) => void): (() => void) => {
    const listener = (_: Electron.IpcRendererEvent, settings: AppSettings): void => cb(settings)
    ipcRenderer.on('settings:changed', listener)
    return () => ipcRenderer.removeListener('settings:changed', listener)
  },

  ollamaStatus: (): Promise<{ available: boolean; baseUrl: string }> =>
    ipcRenderer.invoke('ollama:status'),
  listModels: (): Promise<OllamaModelInfo[]> => ipcRenderer.invoke('ollama:list-models'),

  rewrite: (request: RewriteRequest): Promise<RewriteResult> =>
    ipcRenderer.invoke('rewrite:run', request),
  retry: (payload: {
    text: string
    mode: RewriteMode
    tone: Tone
    previousOutput?: string
    refineHint?: RefineHint
    customInstruction?: string
  }): Promise<RewriteResult> => ipcRenderer.invoke('rewrite:retry', payload),

  captureText: (): Promise<CaptureResult> => ipcRenderer.invoke('text:capture'),
  replaceText: (text: string): Promise<boolean> => ipcRenderer.invoke('text:replace', text),
  copyText: (text: string): Promise<boolean> => ipcRenderer.invoke('text:copy', text),

  hideFloating: (): Promise<void> => ipcRenderer.invoke('window:hide-floating'),
  showFloating: (): Promise<void> => ipcRenderer.invoke('window:show-floating'),
  openSettings: (): Promise<void> => ipcRenderer.invoke('window:open-settings'),
  closeSettings: (): Promise<void> => ipcRenderer.invoke('window:close-settings'),
  getVersion: (): Promise<string> => ipcRenderer.invoke('app:get-version'),
  startWindowDrag: (): void => {
    ipcRenderer.send('window:drag-start')
  },
  endWindowDrag: (): void => {
    ipcRenderer.send('window:drag-end')
  },

  onCapture: (
    cb: (payload: {
      text: string
      source: CaptureResult['source']
      autoRewrite?: boolean
      mode?: RewriteMode
      tone?: Tone
    }) => void
  ): (() => void) => {
    const listener = (
      _: Electron.IpcRendererEvent,
      payload: {
        text: string
        source: CaptureResult['source']
        autoRewrite?: boolean
        mode?: RewriteMode
        tone?: Tone
      }
    ): void => cb(payload)
    ipcRenderer.on('shuddho:capture', listener)
    return () => ipcRenderer.removeListener('shuddho:capture', listener)
  }
}

contextBridge.exposeInMainWorld('shuddho', api)