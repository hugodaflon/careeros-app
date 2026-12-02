export const LANGUAGE_OPTIONS = [
  'Português',
  'Inglês',
  'Espanhol',
  'Francês',
  'Alemão',
  'Italiano',
  'Japonês',
  'Mandarim',
  'Libras',
  'Outro',
] as const

export const LANGUAGE_LEVEL_OPTIONS = [
  'Nativo',
  'Fluente (C2)',
  'Avançado (C1)',
  'Intermediário (B1-B2)',
  'Básico (A1-A2)',
] as const

export const DI_PRONOUN_OPTIONS = [
  'Ele/Dele',
  'Ela/Dela',
  'Elu/Delu',
  'Qualquer pronome',
  'Prefiro não informar',
  'Outro',
] as const

export const DI_GENDER_OPTIONS = [
  'Homem cisgênero',
  'Mulher cisgênero',
  'Homem transgênero',
  'Mulher transgênero',
  'Pessoa não-binária',
  'Agênero',
  'Prefiro não informar',
  'Outro',
] as const

export const DI_RACE_OPTIONS = [
  'Branca',
  'Preta',
  'Parda',
  'Amarela',
  'Indígena',
  'Prefiro não informar',
  'Outro',
] as const

export const DI_ORIENTATION_OPTIONS = [
  'Heterossexual',
  'Homossexual / Gay / Lésbica',
  'Bissexual',
  'Pansexual',
  'Assexual',
  'Queer',
  'Prefiro não informar',
  'Outro',
] as const

export interface LanguageEntry {
  language: string
  customLanguage: string
  level: string
}

export function formatCepInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8)
  if (digits.length <= 5) return digits
  return `${digits.slice(0, 5)}-${digits.slice(5)}`
}

export function extractCepDigits(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, 8)
}

export async function fetchCityStateByCep(
  cepRaw: string,
): Promise<{ city: string; state: string; formatted: string } | null> {
  const digits = extractCepDigits(cepRaw)
  if (digits.length !== 8) return null

  try {
    const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`, {
      signal: AbortSignal.timeout(5000),
    })
    if (res.ok) {
      const data = (await res.json()) as {
        erro?: boolean
        localidade?: string
        uf?: string
      }
      if (!data.erro && data.localidade && data.uf) {
        return {
          city: data.localidade,
          state: data.uf,
          formatted: `${data.localidade} - ${data.uf}`,
        }
      }
      if (data.erro) return null
    }
  } catch {
    // Fallback below
  }

  try {
    const res = await fetch(`https://brasilapi.com.br/api/cep/v1/${digits}`, {
      signal: AbortSignal.timeout(5000),
    })
    if (res.ok) {
      const data = (await res.json()) as { city?: string; state?: string }
      if (data.city && data.state) {
        return {
          city: data.city,
          state: data.state,
          formatted: `${data.city} - ${data.state}`,
        }
      }
    }
  } catch {
    // Ignore network failure
  }

  return null
}

export function formatPhoneBRInput(raw: string): string {
  const trimmed = raw.trimStart()
  if (!trimmed) return ''

  if (trimmed.startsWith('+') && !trimmed.startsWith('+55') && !/^\+5?$/.test(trimmed)) {
    return trimmed.replace(/[^\d+\s()-]/g, '').slice(0, 24)
  }

  let digits = trimmed.replace(/\D/g, '')
  if (!digits) return ''

  if (trimmed.startsWith('+55') || (digits.startsWith('55') && digits.length > 11)) {
    digits = digits.slice(2)
  } else if (trimmed === '+5' || trimmed === '+') {
    return ''
  }

  digits = digits.slice(0, 11)
  if (!digits) return ''

  if (digits.length <= 2) {
    return `+55 (${digits}`
  }
  const ddd = digits.slice(0, 2)
  const rest = digits.slice(2)
  if (rest.length <= 4) {
    return `+55 (${ddd}) ${rest}`
  }
  if (rest.length <= 8) {
    return `+55 (${ddd}) ${rest.slice(0, 4)}-${rest.slice(4)}`
  }
  return `+55 (${ddd}) ${rest.slice(0, 5)}-${rest.slice(5)}`
}

export function formatPhoneDisplay(raw: string | null | undefined): string {
  const trimmed = String(raw || '').trim()
  if (!trimmed) return ''

  if (trimmed.startsWith('+') && !trimmed.startsWith('+55')) {
    return trimmed
  }

  let digits = trimmed.replace(/\D/g, '')
  if (!digits) return ''

  if (digits.startsWith('55') && (digits.length === 12 || digits.length === 13)) {
    digits = digits.slice(2)
  }

  if (digits.length === 11) {
    return `+55 (${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`
  }
  if (digits.length === 10) {
    return `+55 (${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`
  }
  return trimmed
}

export function normalizeLinkedInUrl(raw: string | null | undefined): string {
  const trimmed = String(raw || '').trim()
  if (!trimmed) return ''

  const cleaned = trimmed.replace(/^@+/, '')

  const fullMatch = cleaned.match(/linkedin\.com\/in\/([^/?#\s]+)/i)
  if (fullMatch?.[1]) {
    const handle = fullMatch[1].replace(/\/+$/, '')
    return `https://www.linkedin.com/in/${handle}`
  }

  const shortInMatch = cleaned.match(/^in\/([^/?#\s]+)/i)
  if (shortInMatch?.[1]) {
    const handle = shortInMatch[1].replace(/\/+$/, '')
    return `https://www.linkedin.com/in/${handle}`
  }

  if (/^https?:\/\//i.test(cleaned)) {
    return cleaned.replace(/\/+$/, '')
  }

  if (/^(www\.)?linkedin\.com\//i.test(cleaned)) {
    return `https://${cleaned.replace(/^www\./i, 'www.').replace(/\/+$/, '')}`
  }

  if (/^[a-zA-Z0-9._-]+$/.test(cleaned)) {
    return `https://www.linkedin.com/in/${cleaned}`
  }

  return cleaned
}

export function formatLinkedInCompact(raw: string | null | undefined): string {
  const normalized = normalizeLinkedInUrl(raw)
  if (!normalized) return ''
  return normalized.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/+$/, '')
}

function normalizeLookup(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

function matchLanguageOption(rawLang: string): { language: string; customLanguage: string } {
  const target = normalizeLookup(rawLang)
  const found = LANGUAGE_OPTIONS.find((opt) => opt !== 'Outro' && normalizeLookup(opt) === target)
  if (found) return { language: found, customLanguage: '' }
  return { language: 'Outro', customLanguage: rawLang.trim() }
}

function matchLevelOption(rawLevel: string): string {
  const norm = normalizeLookup(rawLevel)
  if (!norm) return 'Intermediário (B1-B2)'
  if (norm.includes('nativ') || norm.includes('materno')) return 'Nativo'
  if (norm.includes('fluent') || norm.includes('c2') || norm.includes('biling')) return 'Fluente (C2)'
  if (norm.includes('avanc') || norm.includes('c1') || norm.includes('advanced')) return 'Avançado (C1)'
  if (norm.includes('intermed') || norm.includes('b1') || norm.includes('b2')) return 'Intermediário (B1-B2)'
  if (norm.includes('basic') || norm.includes('iniciant') || norm.includes('a1') || norm.includes('a2')) {
    return 'Básico (A1-A2)'
  }
  const exact = LANGUAGE_LEVEL_OPTIONS.find((opt) => normalizeLookup(opt) === norm)
  return exact || 'Intermediário (B1-B2)'
}

export function parseLanguagesString(raw: string | null | undefined): LanguageEntry[] {
  const text = String(raw || '').trim()
  if (!text) return []

  const chunks = text
    .split(/[|;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean)

  const entries: LanguageEntry[] = []
  for (const chunk of chunks) {
    let langPart = chunk
    let levelPart = ''

    const parenMatch = chunk.match(/^([^(]+)\(([^)]+)\)\s*$/)
    if (parenMatch) {
      langPart = parenMatch[1].trim()
      levelPart = parenMatch[2].trim()
    } else {
      const sepMatch = chunk.match(/^(.+?)\s*(?:[–—:]|\s-\s)\s*(.+)$/)
      if (sepMatch) {
        langPart = sepMatch[1].trim()
        levelPart = sepMatch[2].trim()
      }
    }

    if (!langPart) continue
    const matched = matchLanguageOption(langPart)
    entries.push({
      language: matched.language,
      customLanguage: matched.customLanguage,
      level: matchLevelOption(levelPart),
    })
  }

  return entries
}

export function serializeLanguages(entries: LanguageEntry[]): string {
  const parts: string[] = []
  const seen = new Set<string>()
  for (const entry of entries) {
    const lang = (entry.language === 'Outro' ? entry.customLanguage : entry.language).trim()
    if (!lang) continue
    const key = normalizeLookup(lang)
    if (seen.has(key)) continue
    seen.add(key)
    const level = entry.level.trim()
    parts.push(level ? `${lang} – ${level}` : lang)
  }
  return parts.join(' | ')
}

export function resolveSelectWithOther(
  saved: string | null | undefined,
  options: readonly string[],
): { selected: string; custom: string } {
  const val = String(saved || '').trim()
  if (!val) return { selected: '', custom: '' }

  const norm = normalizeLookup(val)
  const exact = options.find((opt) => opt !== 'Outro' && normalizeLookup(opt) === norm)
  if (exact) return { selected: exact, custom: '' }

  if (norm === 'homem cis') return { selected: 'Homem cisgênero', custom: '' }
  if (norm === 'mulher cis') return { selected: 'Mulher cisgênero', custom: '' }
  if (norm === 'homem trans') return { selected: 'Homem transgênero', custom: '' }
  if (norm === 'mulher trans') return { selected: 'Mulher transgênero', custom: '' }
  if (norm === 'nao-binario' || norm === 'nao binario' || norm === 'nao-binaria') {
    return { selected: 'Pessoa não-binária', custom: '' }
  }
  if (norm === 'branco') return { selected: 'Branca', custom: '' }
  if (norm === 'preto' || norm === 'negro' || norm === 'negra') return { selected: 'Preta', custom: '' }
  if (norm === 'pardo') return { selected: 'Parda', custom: '' }
  if (norm === 'amarelo') return { selected: 'Amarela', custom: '' }
  if (norm === 'hetero') return { selected: 'Heterossexual', custom: '' }
  if (norm === 'gay' || norm === 'lesbica' || norm === 'homossexual') {
    return { selected: 'Homossexual / Gay / Lésbica', custom: '' }
  }
  if (norm === 'bi') return { selected: 'Bissexual', custom: '' }

  return { selected: 'Outro', custom: val }
}
