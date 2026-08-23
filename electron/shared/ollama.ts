import { cleanModelOutput, looksLikeUsefulRewrite } from './cleanOutput'
import { buildSystemPrompt, buildUserPrompt } from './prompts'
import type {
  OllamaModelInfo,
  RewriteRequest,
  RewriteResult
} from './types'

export interface OllamaTagsResponse {
  models?: Array<{
    name: string
    size?: number
    modified_at?: string
    digest?: string
    details?: {
      family?: string
      parameter_size?: string
      quantization_level?: string
    }
  }>
}

export interface OllamaShowResponse {
  model_info?: Record<string, unknown>
  details?: {
    family?: string
    parameter_size?: string
    quantization_level?: string
  }
}

const RECOMMENDED_PATTERNS: Array<{
  test: RegExp
  reason: string
  score: number
}> = [
  {
    test: /(llama3\.3|llama3\.1|qwen2\.5|qwen3|mistral-small|mistral-nemo|gemma2|gemma3|phi4|command-r|deepseek-r1)/i,
    reason: 'Strong instruction-following model for rewriting',
    score: 100
  },
  {
    test: /(llama3|mistral|qwen|gemma|phi|command)/i,
    reason: 'Capable general instruction model',
    score: 70
  },
  {
    test: /(llama2|tinyllama|orca-mini)/i,
    reason: 'Older or lighter model — usable, but less ideal for writing quality',
    score: 20
  }
]

export class OllamaClient {
  constructor(private baseUrl: string) {}

  setBaseUrl(url: string): void {
    this.baseUrl = url.replace(/\/$/, '')
  }

  async isAvailable(): Promise<boolean> {
    try {
      const res = await fetch(`${this.baseUrl}/api/tags`, {
        method: 'GET',
        signal: AbortSignal.timeout(2500)
      })
      return res.ok
    } catch {
      return false
    }
  }

  async listModels(): Promise<OllamaModelInfo[]> {
    const res = await fetch(`${this.baseUrl}/api/tags`)
    if (!res.ok) {
      throw new Error(`Ollama returned ${res.status}`)
    }
    const data = (await res.json()) as OllamaTagsResponse
    const models = data.models ?? []

    const enriched = await Promise.all(
      models.map(async (m) => {
        const size = m.size ?? 0
        let contextLength: number | undefined
        try {
          const show = await this.showModel(m.name)
          contextLength = extractContextLength(show)
        } catch {
          // ignore show failures
        }

        const recommendation = scoreModel(m.name)
        return {
          name: m.name,
          size,
          sizeLabel: formatBytes(size),
          modifiedAt: m.modified_at,
          digest: m.digest,
          family: m.details?.family,
          parameterSize: m.details?.parameter_size,
          quantization: m.details?.quantization_level,
          contextLength,
          installed: true,
          recommended: recommendation.score >= 70,
          recommendationReason: recommendation.reason
        } satisfies OllamaModelInfo
      })
    )

    return enriched.sort((a, b) => {
      const as = scoreModel(a.name).score
      const bs = scoreModel(b.name).score
      if (bs !== as) return bs - as
      return a.name.localeCompare(b.name)
    })
  }

  async showModel(name: string): Promise<OllamaShowResponse> {
    const res = await fetch(`${this.baseUrl}/api/show`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name })
    })
    if (!res.ok) throw new Error(`Failed to show model ${name}`)
    return (await res.json()) as OllamaShowResponse
  }

  async rewrite(model: string, request: RewriteRequest): Promise<RewriteResult> {
    if (!model) {
      throw new Error('No model selected. Open Settings and choose a local Ollama model.')
    }
    if (!request.text.trim()) {
      throw new Error('No text to rewrite.')
    }

    const started = Date.now()
    const system = buildSystemPrompt({
      mode: request.mode,
      tone: request.tone,
      customInstruction: request.customInstruction,
      refineHint: request.refineHint,
      contextHint: request.contextHint
    })
    const prompt = buildUserPrompt({
      text: request.text,
      previousOutput: request.previousOutput,
      refineHint: request.refineHint,
      customInstruction: request.customInstruction
    })

    const res = await fetch(`${this.baseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        system,
        prompt,
        stream: false,
        options: {
          temperature: temperatureForMode(request.mode, request.refineHint),
          top_p: 0.9,
          repeat_penalty: 1.1
        }
      })
    })

    if (!res.ok) {
      const body = await res.text().catch(() => '')
      throw new Error(`Ollama generate failed (${res.status}): ${body || res.statusText}`)
    }

    const data = (await res.json()) as { response?: string }
    const cleaned = cleanModelOutput(data.response ?? '', request.text)

    if (!looksLikeUsefulRewrite(cleaned, request.text)) {
      throw new Error('The model returned an unusable response. Try Retry or another model.')
    }

    return {
      text: cleaned,
      model,
      mode: request.mode,
      tone: request.tone,
      durationMs: Date.now() - started
    }
  }
}

function temperatureForMode(
  mode: RewriteRequest['mode'],
  refine?: RewriteRequest['refineHint']
): number {
  if (refine === 'keep-my-wording' || mode === 'grammar') return 0.2
  if (mode === 'concise' || mode === 'clear' || mode === 'professional') return 0.35
  if (mode === 'expand' || mode === 'rephrase') return 0.55
  if (mode === 'custom') return 0.45
  return 0.4
}

function scoreModel(name: string): { score: number; reason: string } {
  for (const entry of RECOMMENDED_PATTERNS) {
    if (entry.test.test(name)) {
      return { score: entry.score, reason: entry.reason }
    }
  }
  return { score: 40, reason: 'Installed local model' }
}

function extractContextLength(show: OllamaShowResponse): number | undefined {
  const info = show.model_info ?? {}
  for (const [key, value] of Object.entries(info)) {
    if (/context_length|context_window|num_ctx/i.test(key) && typeof value === 'number') {
      return value
    }
  }
  return undefined
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes < 0) return '—'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let n = bytes
  let i = 0
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024
    i += 1
  }
  return `${n.toFixed(i === 0 ? 0 : 1)} ${units[i]}`
}

export function pickRecommendedModel(models: OllamaModelInfo[], current?: string): string {
  if (current && models.some((m) => m.name === current)) return current
  const recommended = models.find((m) => m.recommended)
  return recommended?.name ?? models[0]?.name ?? ''
}
