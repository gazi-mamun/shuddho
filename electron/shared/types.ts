export type RewriteMode =
  | 'rephrase'
  | 'grammar'
  | 'professional'
  | 'casual'
  | 'clear'
  | 'concise'
  | 'expand'
  | 'improve'
  | 'custom'

export type Tone =
  | 'neutral'
  | 'professional'
  | 'friendly'
  | 'casual'
  | 'formal'
  | 'confident'
  | 'polite'
  | 'persuasive'
  | 'direct'
  | 'diplomatic'
  | 'academic'
  | 'creative'

export type ThemeMode = 'light' | 'dark' | 'system'

export type RefineHint =
  | 'more-natural'
  | 'more-concise'
  | 'more-professional'
  | 'keep-my-wording'

export interface AppSettings {
  theme: ThemeMode
  model: string
  ollamaBaseUrl: string
  hotkey: string
  defaultTone: Tone
  defaultMode: RewriteMode
  launchAtStartup: boolean
  historyEnabled: boolean
  alwaysOnTop: boolean
}

export interface OllamaModelInfo {
  name: string
  size: number
  sizeLabel: string
  modifiedAt?: string
  digest?: string
  family?: string
  parameterSize?: string
  quantization?: string
  contextLength?: number
  installed: boolean
  recommended: boolean
  recommendationReason?: string
}

export interface RewriteRequest {
  text: string
  mode: RewriteMode
  tone: Tone
  customInstruction?: string
  previousOutput?: string
  refineHint?: RefineHint
  contextHint?: string
}

export interface RewriteResult {
  text: string
  model: string
  mode: RewriteMode
  tone: Tone
  durationMs: number
}

export interface CaptureResult {
  text: string
  source: 'selection' | 'clipboard' | 'empty'
  /** True when text was cut with Ctrl+X (caret ready for paste-back) */
  cut?: boolean
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  model: '',
  ollamaBaseUrl: 'http://127.0.0.1:11434',
  // Avoid Ctrl+Shift+R — Chrome uses that for hard reload
  hotkey: 'Alt+Shift+S',
  defaultTone: 'neutral',
  defaultMode: 'improve',
  launchAtStartup: false,
  historyEnabled: false,
  alwaysOnTop: true
}

export const REWRITE_MODES: { id: RewriteMode; label: string; short: string }[] = [
  { id: 'rephrase', label: 'Rephrase', short: 'Rephrase' },
  { id: 'grammar', label: 'Grammar', short: 'Grammar' },
  { id: 'professional', label: 'Professional', short: 'Pro' },
  { id: 'casual', label: 'Casual', short: 'Casual' },
  { id: 'clear', label: 'Clear', short: 'Clear' },
  { id: 'concise', label: 'Concise', short: 'Concise' },
  { id: 'expand', label: 'Expand', short: 'Expand' },
  { id: 'improve', label: 'Improve', short: 'Improve' },
  { id: 'custom', label: 'Custom', short: 'Custom' }
]

export const TONES: { id: Tone; label: string }[] = [
  { id: 'neutral', label: 'Neutral' },
  { id: 'professional', label: 'Professional' },
  { id: 'friendly', label: 'Friendly' },
  { id: 'casual', label: 'Casual' },
  { id: 'formal', label: 'Formal' },
  { id: 'confident', label: 'Confident' },
  { id: 'polite', label: 'Polite' },
  { id: 'persuasive', label: 'Persuasive' },
  { id: 'direct', label: 'Direct' },
  { id: 'diplomatic', label: 'Diplomatic' },
  { id: 'academic', label: 'Academic' },
  { id: 'creative', label: 'Creative' }
]

export const FLOATING_ACTIONS: RewriteMode[] = [
  'rephrase',
  'grammar',
  'professional',
  'casual',
  'concise',
  'clear',
  'improve'
]
