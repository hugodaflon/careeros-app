import { formatPhoneDisplay, normalizeLinkedInUrl } from './lib/profileFormatters'

export interface FitAnalysis {
  score: number
  resumo: string
  pontos_fortes: string[]
  pontos_atencao: string[]
  proxima_acao_sugerida: string
  analisada_em?: string
  model?: string
}

export interface Persona {
  role: string
  name: string
  title: string
  linkedin_url: string
  status: string
  notes: string
}

export interface Job {
  id: string
  user_id: string
  empresa: string
  titulo: string
  eixo: string | null
  senioridade: string | null
  modelo: string | null
  localidade: string | null
  plataforma: string | null
  url_vaga: string | null
  etapa: StageKey
  motivo_descarte: string | null
  proxima_etapa: string | null
  regime_contratacao: string | null
  glassdoor_nota: number | null
  glassdoor_entidade: string | null
  glassdoor_salario_medio: number | null
  glassdoor_salario_faixa: string | null
  glassdoor_salario_fonte: string | null
  glassdoor_salario_status: string
  personas: Persona[]
  fit_analysis?: FitAnalysis | null
  notas: string | null
  verificada_em: string
  created_at: string
  updated_at: string
}

export interface UserProfile {
  user_id: string
  nome_completo: string | null
  localizacao: string | null
  cep: string | null
  telefone?: string | null
  linkedin_url?: string | null
  portfolio_url?: string | null
  formacao_academica: string | null
  experiencia_resumida: string | null
  idiomas: string | null
  autodeclaracao_di: {
    pronomes?: string
    genero?: string
    raca?: string
    orientacao?: string
  }
  eixos_alvo: string[]
  senioridade_alvo: string[]
  modelos_aceitos: string[]
  localidades_aceitas: string | null
  piso_pj: number | null
  piso_clt: number | null
  tolerancia_percentual: number
  glassdoor_nota_minima: number | null
  bloquear_banco_talentos: boolean
  janela_varredura_dias?: number
  palavras_chave_negativas?: string[]
  empresas_bloqueadas?: string[]
  travas_extras: string | null
  onboarding_completo: boolean
}

export type ResumeLanguage = 'pt-BR' | 'en'
export type ResumeGenerationMode = 'preserve' | 'light_ats'

export interface AtsExperienceItem {
  role: string
  company: string
  period: string
  location?: string
  bullets: string[]
}

export interface AtsEducationItem {
  degree: string
  institution: string
  period?: string
  details?: string
}

export interface AtsCertificationItem {
  name: string
  issuer?: string
  period?: string
  details?: string
}

export interface AtsCustomSection {
  title: string
  items: string[]
}

export interface AtsOmittedItem {
  role?: string
  company?: string
  text: string
  reason?: string
}

export interface AtsIntegrityWarning {
  section: 'experience' | 'location' | 'bullet' | 'certification' | 'truncation' | 'conflict'
  label: string
  detail: string
  experience_index?: number
  bullet_index?: number
}

export interface AtsSourceConflict {
  field: string
  structured_value: string
  free_text_excerpt: string
}

export interface AtsIntegrityReport {
  verified_items: number
  flagged_items: number
  auto_stripped_locations: number
  source_truncated: boolean
  source_char_count: number
  warnings: AtsIntegrityWarning[]
  conflicts: AtsSourceConflict[]
}

export interface AtsResumeContent {
  full_name: string
  headline: string
  contact: {
    email: string
    phone: string
    location: string
    linkedin: string
    portfolio: string
  }
  summary: string
  skills: string[]
  experiences: AtsExperienceItem[]
  education: AtsEducationItem[]
  certifications?: AtsCertificationItem[]
  custom_sections?: AtsCustomSection[]
  languages: string[]
  omitted_items?: AtsOmittedItem[]
  ats_notes: string[]
  generation_mode?: ResumeGenerationMode
  integrity_report?: AtsIntegrityReport | null
}

export interface AtsResumeRecord {
  id: string
  user_id: string
  eixo: string
  idioma: ResumeLanguage
  conteudo: AtsResumeContent
  palavras_chave_extras: string | null
  model: string | null
  generated_at: string
  created_at: string
  updated_at: string
}

export interface JdDirectMatch {
  term: string
  category: string
  evidence: string
}

export interface JdSynonymMatch {
  jd_term: string
  candidate_term: string
  evidence: string
  suggested_action: string
}

export interface JdMissingGap {
  term: string
  importance: 'obrigatorio' | 'desejavel'
  note: string
}

export interface JdMatchAnalysis {
  coverage_score: number
  summary: string
  direct_matches: JdDirectMatch[]
  synonym_matches: JdSynonymMatch[]
  missing_gaps: JdMissingGap[]
  model?: string
}

export interface UserIntegration {
  user_id: string
  gmail_connected: boolean
  gmail_email: string | null
  gmail_last_sync_at: string | null
  outlook_connected: boolean
  outlook_email: string | null
  outlook_last_sync_at: string | null
  has_custom_ai_key: boolean
  ai_provider: string
  auto_sweep_enabled: boolean
  auto_gmail_enabled: boolean
  auto_outlook_enabled: boolean
  last_sweep_at: string | null
}

export interface AiUsage {
  actions_count: number
  byok_actions_count: number
}

export interface SweepSourceStatus {
  source: string
  ok: boolean
  http_status?: number
  raw_count: number
  error?: string
}

export interface SweepFunnelStats {
  raw_fetched_unique: number
  discarded_out_of_window: number
  discarded_already_in_pipeline: number
  discarded_talent_pool: number
  discarded_seniority: number
  discarded_blocked_company: number
  discarded_negative_keyword: number
  discarded_low_relevance: number
  approved: number
}

export interface SweepRun {
  id: string
  run_type: 'job_sweep' | 'gmail_radar' | 'outlook_radar'
  status: 'running' | 'completed' | 'error'
  items_found: number
  items_added: number
  summary: string | null
  details?: {
    keywords?: string[]
    window_days?: number
    sources?: SweepSourceStatus[]
    sources_ok?: number
    sources_failed?: number
    funnel?: SweepFunnelStats
  } | null
  created_at: string
}

export type StageKey =
  | 'Mapeada'
  | 'Inscrição'
  | 'Inscrito'
  | 'Abordagem / Networking'
  | 'Entrevista / Processo'
  | 'Oferta / Finalista'
  | 'Descartada / Declinada'

export const STAGES: { key: StageKey; color: string }[] = [
  { key: 'Mapeada', color: '#64748b' },
  { key: 'Inscrição', color: '#3b82f6' },
  { key: 'Inscrito', color: '#06b6d4' },
  { key: 'Abordagem / Networking', color: '#a855f7' },
  { key: 'Entrevista / Processo', color: '#f59e0b' },
  { key: 'Oferta / Finalista', color: '#10b981' },
  { key: 'Descartada / Declinada', color: '#f43f5e' },
]

export const NETWORKING_ALLOWED_STAGES = new Set<StageKey>([
  'Inscrito',
  'Abordagem / Networking',
  'Entrevista / Processo',
  'Oferta / Finalista',
])

export const DEFAULT_PERSONAS: Persona[] = [
  { role: 'Hiring Manager', name: '', title: '', linkedin_url: '', status: 'Não contatado', notes: '' },
  { role: 'Liderança de Negócios', name: '', title: '', linkedin_url: '', status: 'Não contatado', notes: '' },
  { role: 'Par do Time', name: '', title: '', linkedin_url: '', status: 'Não contatado', notes: '' },
  { role: 'Tech / Business Recruiter', name: '', title: '', linkedin_url: '', status: 'Não contatado', notes: '' },
]

export const PERSONA_STATUSES = [
  'Não contatado',
  'Convite enviado',
  'Conectado',
  'Follow-up enviado',
  'Respondeu',
  'Sem retorno',
]

export const SENIORITY_OPTIONS = [
  'Estágio', 'Júnior', 'Pleno', 'Sênior', 'Especialista', 'Coordenação', 'Gerência', 'Head / Diretoria',
]

export const MODEL_OPTIONS = [
  'Remoto Brasil', 'Remoto Internacional', 'Híbrido', 'Presencial',
]

export function formatNowSP(): string {
  const parts = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date())
  const get = (t: string) => parts.find((p) => p.type === t)?.value || ''
  return `${get('day')}/${get('month')}/${get('year')} ${get('hour')}:${get('minute')}`
}

export function formatBRL(val: number | null | undefined): string | null {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return null
  return Number(val).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  })
}

export function normalizePersonas(personas: Persona[] | null | undefined): Persona[] {
  const list = Array.isArray(personas) ? personas : []
  return DEFAULT_PERSONAS.map((def, idx) => {
    const found = list.find((p) => p && p.role === def.role) || list[idx]
    return {
      role: def.role,
      name: found?.name || '',
      title: found?.title || '',
      linkedin_url: found?.linkedin_url || '',
      status: found?.status || 'Não contatado',
      notes: found?.notes || '',
    }
  })
}

export function stripPersonaHeader(text: string, type: 'invite' | 'followup'): string {
  const pattern =
    type === 'invite'
      ? /^\[Convite[^\]]*\]\s*/i
      : /^\[Follow-up[^\]]*\]\s*/i
  return text.trim().replace(pattern, '').trim()
}

export function parsePersonaNotes(notes: string | null | undefined): {
  invite: string
  followup: string
} {
  const raw = (notes || '').replace(/\r\n/g, '\n').trim()
  if (!raw) return { invite: '', followup: '' }

  const inviteHeaderRe = /\[Convite[^\]]*\]/i
  const followupHeaderRe = /\[Follow-up[^\]]*\]/i

  const inviteMatch = inviteHeaderRe.exec(raw)
  const followupMatch = followupHeaderRe.exec(raw)

  if (inviteMatch && followupMatch) {
    if (inviteMatch.index < followupMatch.index) {
      const invite = raw
        .slice(inviteMatch.index + inviteMatch[0].length, followupMatch.index)
        .trim()
      const followup = raw
        .slice(followupMatch.index + followupMatch[0].length)
        .trim()
      return { invite, followup }
    }
    const followup = raw
      .slice(followupMatch.index + followupMatch[0].length, inviteMatch.index)
      .trim()
    const invite = raw
      .slice(inviteMatch.index + inviteMatch[0].length)
      .trim()
    return { invite, followup }
  }

  if (followupMatch) {
    const before = raw.slice(0, followupMatch.index).trim()
    const after = raw.slice(followupMatch.index + followupMatch[0].length).trim()
    return { invite: before, followup: after }
  }

  if (inviteMatch) {
    const after = raw.slice(inviteMatch.index + inviteMatch[0].length).trim()
    return { invite: after, followup: '' }
  }

  return raw.length <= 280 ? { invite: raw, followup: '' } : { invite: '', followup: raw }
}

export function serializePersonaNotes(invite: string, followup: string): string {
  const cleanInvite = stripPersonaHeader(invite, 'invite')
  const cleanFollowup = stripPersonaHeader(followup, 'followup')

  if (cleanInvite && cleanFollowup) {
    return `[Convite <=280 chars]\n${cleanInvite}\n\n[Follow-up pós-conexão]\n${cleanFollowup}`
  }
  if (cleanInvite) {
    return `[Convite <=280 chars]\n${cleanInvite}`
  }
  if (cleanFollowup) {
    return `[Follow-up pós-conexão]\n${cleanFollowup}`
  }
  return ''
}

export function formatCompactSalary(job: Job): { text: string; tone: 'ok' | 'warn' | 'ni' } {
  if (job.glassdoor_salario_status === 'nao_informado' && !job.glassdoor_salario_faixa && !job.glassdoor_salario_medio) {
    return { text: 'GD: N/I', tone: 'ni' }
  }
  const raw = (job.glassdoor_salario_faixa || '').trim()
  const isUsd = /us\$|usd/i.test(raw)
  const prefix = isUsd ? 'US$ ' : 'R$ '
  let numericLabel = ''

  if (raw) {
    const matches = raw.match(/[\d.,]+\s*[kKmM]?/g)
    if (matches && matches.length >= 2) {
      numericLabel = `${matches[0].trim()}–${matches[1].trim()}`
    } else if (matches && matches.length === 1) {
      numericLabel = matches[0].trim()
    } else {
      numericLabel = raw
    }
  } else if (job.glassdoor_salario_medio) {
    const val = Number(job.glassdoor_salario_medio)
    numericLabel = val >= 1000 ? `${(val / 1000).toFixed(1).replace('.0', '').replace('.', ',')}k` : `${val}`
  }

  if (!numericLabel) return { text: 'GD: N/I', tone: 'ni' }
  const tone = job.glassdoor_salario_status === 'abaixo_piso' ? 'warn' : 'ok'
  return { text: `${prefix}${numericLabel}`, tone }
}

export function buildCurriculoMarkdown(profile: UserProfile | null, email?: string): string {
  const di = profile?.autodeclaracao_di || {}
  const tol = Number(profile?.tolerancia_percentual ?? 20)
  const minPj = profile?.piso_pj ? Math.round(Number(profile.piso_pj) * (1 - tol / 100)) : null
  const minClt = profile?.piso_clt ? Math.round(Number(profile.piso_clt) * (1 - tol / 100)) : null

  const formattedPhone = formatPhoneDisplay(profile?.telefone)
  const normalizedLinkedin = normalizeLinkedInUrl(profile?.linkedin_url)

  return [
    `# Currículo Base — Fonte Única da Verdade (CareerOS)`,
    ``,
    `## 1. Dados Pessoais`,
    `- **Nome completo:** ${profile?.nome_completo || 'Não informado'}`,
    `- **E-mail:** ${email || 'Não informado'}`,
    formattedPhone ? `- **Telefone:** ${formattedPhone}` : '',
    `- **Localização:** ${profile?.localizacao || 'Não informada'}${profile?.cep ? ` | CEP: ${profile.cep}` : ''}`,
    normalizedLinkedin ? `- **LinkedIn:** ${normalizedLinkedin}` : '',
    profile?.portfolio_url ? `- **Portfólio / Site:** ${profile.portfolio_url}` : '',
    `- **Idiomas:** ${profile?.idiomas || 'Não informados'}`,
    ``,
    `## 2. Formação Acadêmica`,
    `${profile?.formacao_academica || 'Não informada'}`,
    ``,
    `## 3. Experiência Profissional`,
    `${profile?.experiencia_resumida || 'Não informada'}`,
    ``,
    `## 4. Autodeclaração D&I (Opcional)`,
    `- Pronomes: ${di.pronomes || 'N/I'} | Gênero: ${di.genero || 'N/I'} | Raça/Cor: ${di.raca || 'N/I'} | Orientação: ${di.orientacao || 'N/I'}`,
    ``,
    `## 5. Posicionamento, Pisos e Travas`,
    `- **Eixos / Trilhas-alvo:** ${(profile?.eixos_alvo || []).join('; ') || 'Não informados'}`,
    `- **Senioridade-alvo:** ${(profile?.senioridade_alvo || []).join(', ') || 'Não informada'}`,
    `- **Modelos aceitos:** ${(profile?.modelos_aceitos || []).join(', ') || 'Não informados'}`,
    `- **Localidades aceitas:** ${profile?.localidades_aceitas || 'Não informadas'}`,
    `- **Piso PJ:** ${formatBRL(profile?.piso_pj) || 'N/I'}${minPj ? ` (mín. tolerado -${tol}%: ${formatBRL(minPj)})` : ''}`,
    `- **Piso CLT:** ${formatBRL(profile?.piso_clt) || 'N/I'}${minClt ? ` (mín. tolerado -${tol}%: ${formatBRL(minClt)})` : ''}`,
    `- **Nota mínima Glassdoor:** ${profile?.glassdoor_nota_minima != null ? `>= ${profile.glassdoor_nota_minima} estrelas` : 'Sem filtro ativo'}`,
    `- **Janela de publicação (varredura):** últimos ${profile?.janela_varredura_dias ?? 14} dias`,
    `- **Bloquear Banco de Talentos:** ${profile?.bloquear_banco_talentos !== false ? 'Sim' : 'Não'}`,
    profile?.palavras_chave_negativas?.length
      ? `- **Palavras-chave negativas (cargo/vaga):** ${profile.palavras_chave_negativas.join(', ')}`
      : '',
    profile?.empresas_bloqueadas?.length
      ? `- **Empresas bloqueadas (contratantes):** ${profile.empresas_bloqueadas.join(', ')}`
      : '',
    profile?.travas_extras ? `- **Travas adicionais:** ${profile.travas_extras}` : '',
  ]
    .filter(Boolean)
    .join('\n')
}
