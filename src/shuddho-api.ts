import type {
  AppSettings,
  CaptureResult,
  OllamaModelInfo,
  RefineHint,
  RewriteMode,
  RewriteRequest,
  RewriteResult,
  Tone
} from '../electron/shared/types'

export interface ShuddhoApi {
  getSettings: () => Promise<AppSettings>
  updateSettings: (partial: Partial<AppSettings>) => Promise<AppSettings>
  onSettingsChanged: (cb: (settings: AppSettings) => void) => () => void
  ollamaStatus: () => Promise<{ available: boolean; baseUrl: string }>
  listModels: () => Promise<OllamaModelInfo[]>
  rewrite: (request: RewriteRequest) => Promise<RewriteResult>
  retry: (payload: {
    text: string
    mode: RewriteMode
    tone: Tone
    previousOutput?: string
    refineHint?: RefineHint
    customInstruction?: string
  }) => Promise<RewriteResult>
  captureText: () => Promise<CaptureResult>
  replaceText: (text: string) => Promise<boolean>
  copyText: (text: string) => Promise<boolean>
  hideFloating: () => Promise<void>
  showFloating: () => Promise<void>
  openSettings: () => Promise<void>
  closeSettings: () => Promise<void>
  getVersion: () => Promise<string>
  startWindowDrag: () => void
  endWindowDrag: () => void
  onCapture: (
    cb: (payload: {
      text: string
      source: CaptureResult['source']
      autoRewrite?: boolean
      mode?: RewriteMode
      tone?: Tone
    }) => void
  ) => () => void
}
