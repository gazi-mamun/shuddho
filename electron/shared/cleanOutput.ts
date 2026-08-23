const PREAMBLE_PATTERNS = [
  /^(sure[!.,]?\s*)+/i,
  /^(here(?:'s| is)\s+(?:a |the )?(?:polished|improved|rewritten|revised|corrected|updated|final|better)?\s*(?:version|text|result|rewrite|copy)?\s*[:\-–—]?\s*)/i,
  /^(i(?:'ve| have)\s+(?:rewritten|revised|improved|polished|corrected)\s+(?:it|this|the text)\s*[:\-–—]?\s*)/i,
  /^(rewritten(?: text)?\s*[:\-–—]\s*)/i,
  /^(improved(?: text| version)?\s*[:\-–—]\s*)/i,
  /^(output\s*[:\-–—]\s*)/i,
  /^(result\s*[:\-–—]\s*)/i,
  /^(of course[!.,]?\s*)+/i,
  /^(absolutely[!.,]?\s*)+/i,
  /^(certainly[!.,]?\s*)+/i
]

const WRAPPER_FENCE = /^```(?:\w+)?\s*\n([\s\S]*?)\n```$/

export function cleanModelOutput(raw: string, original?: string): string {
  let text = raw.replace(/\r\n/g, '\n').trim()

  if (!text) return original?.trim() ?? ''

  const fenceMatch = text.match(WRAPPER_FENCE)
  if (fenceMatch) {
    text = fenceMatch[1].trim()
  }

  let changed = true
  let guard = 0
  while (changed && guard < 8) {
    changed = false
    guard += 1
    for (const pattern of PREAMBLE_PATTERNS) {
      const next = text.replace(pattern, '').trim()
      if (next !== text) {
        text = next
        changed = true
      }
    }
  }

  // Strip wrapping quotes if the whole response is a single quoted block
  // and the original wasn't primarily quote-wrapped the same way.
  if (
    ((text.startsWith('"') && text.endsWith('"')) ||
      (text.startsWith('“') && text.endsWith('”')) ||
      (text.startsWith("'") && text.endsWith("'"))) &&
    !originalLooksFullyQuoted(original)
  ) {
    text = text.slice(1, -1).trim()
  }

  // Avoid returning explanatory meta if model ignored instructions
  const metaLead =
    /^(as an ai|note:|explanation:|changes made:|i made the following)/i
  if (metaLead.test(text) && original) {
    return original
  }

  return text
}

function originalLooksFullyQuoted(original?: string): boolean {
  if (!original) return false
  const t = original.trim()
  return (
    (t.startsWith('"') && t.endsWith('"')) ||
    (t.startsWith('“') && t.endsWith('”')) ||
    (t.startsWith("'") && t.endsWith("'"))
  )
}

export function looksLikeUsefulRewrite(output: string, original: string): boolean {
  const a = output.trim()
  const b = original.trim()
  if (!a) return false
  // Extremely short replies that look like refusals
  if (/^(sorry|i can'?t|i cannot|unable to)\b/i.test(a) && a.length < b.length * 0.5) {
    return false
  }
  return true
}
