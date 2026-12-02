import { useRef, useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import {
  MODEL_OPTIONS,
  SENIORITY_OPTIONS,
  buildCurriculoMarkdown,
  formatBRL,
  type UserProfile,
} from '../types'
import {
  DI_GENDER_OPTIONS,
  DI_ORIENTATION_OPTIONS,
  DI_PRONOUN_OPTIONS,
  DI_RACE_OPTIONS,
  LANGUAGE_LEVEL_OPTIONS,
  LANGUAGE_OPTIONS,
  extractCepDigits,
  fetchCityStateByCep,
  formatCepInput,
  formatLinkedInCompact,
  formatPhoneBRInput,
  formatPhoneDisplay,
  normalizeLinkedInUrl,
  parseLanguagesString,
  resolveSelectWithOther,
  serializeLanguages,
  type LanguageEntry,
} from '../lib/profileFormatters'
import {
  ArrowLeft,
  Ban,
  Building2,
  Check,
  Copy,
  Download,
  Loader2,
  LogOut,
  MapPin,
  Plus,
  Trash2,
  X,
} from 'lucide-react'

interface Props {
  userId: string
  userEmail: string
  profile: UserProfile | null
  isEditMode: boolean
  onSaved: (profile: UserProfile) => void
  onBack?: () => void
  onLogout: () => void
  onToast: (msg: string) => void
}

function emptyLanguageRow(): LanguageEntry {
  return { language: '', customLanguage: '', level: 'Intermediário (B1-B2)' }
}

export function OnboardingView({
  userId,
  userEmail,
  profile,
  isEditMode,
  onSaved,
  onBack,
  onLogout,
  onToast,
}: Props) {
  const [step, setStep] = useState(1)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [nome, setNome] = useState(profile?.nome_completo || '')
  const [cep, setCep] = useState(() => formatCepInput(profile?.cep || ''))
  const [localizacao, setLocalizacao] = useState(profile?.localizacao || '')
  const [cepStatus, setCepStatus] = useState<'idle' | 'loading' | 'found' | 'not_found'>('idle')
  const lastFetchedCepRef = useRef<string>(extractCepDigits(profile?.cep || ''))

  const [telefone, setTelefone] = useState(() => formatPhoneDisplay(profile?.telefone))
  const [linkedinUrl, setLinkedinUrl] = useState(profile?.linkedin_url || '')
  const [portfolioUrl, setPortfolioUrl] = useState(profile?.portfolio_url || '')
  const [formacao, setFormacao] = useState(profile?.formacao_academica || '')

  const [languageRows, setLanguageRows] = useState<LanguageEntry[]>(() => {
    const parsed = parseLanguagesString(profile?.idiomas)
    return parsed.length > 0 ? parsed : [emptyLanguageRow()]
  })

  const [experiencia, setExperiencia] = useState(profile?.experiencia_resumida || '')

  const initPronomes = resolveSelectWithOther(profile?.autodeclaracao_di?.pronomes, DI_PRONOUN_OPTIONS)
  const initGenero = resolveSelectWithOther(profile?.autodeclaracao_di?.genero, DI_GENDER_OPTIONS)
  const initRaca = resolveSelectWithOther(profile?.autodeclaracao_di?.raca, DI_RACE_OPTIONS)
  const initOrientacao = resolveSelectWithOther(
    profile?.autodeclaracao_di?.orientacao,
    DI_ORIENTATION_OPTIONS,
  )

  const [diPronomes, setDiPronomes] = useState(initPronomes.selected)
  const [diPronomesOutro, setDiPronomesOutro] = useState(initPronomes.custom)
  const [diGenero, setDiGenero] = useState(initGenero.selected)
  const [diGeneroOutro, setDiGeneroOutro] = useState(initGenero.custom)
  const [diRaca, setDiRaca] = useState(initRaca.selected)
  const [diRacaOutro, setDiRacaOutro] = useState(initRaca.custom)
  const [diOrientacao, setDiOrientacao] = useState(initOrientacao.selected)
  const [diOrientacaoOutro, setDiOrientacaoOutro] = useState(initOrientacao.custom)

  const [eixoInput, setEixoInput] = useState('')
  const [eixos, setEixos] = useState<string[]>(profile?.eixos_alvo || [])
  const [senioridades, setSenioridades] = useState<string[]>(profile?.senioridade_alvo || [])
  const [modelos, setModelos] = useState<string[]>(
    profile?.modelos_aceitos?.length ? profile.modelos_aceitos : ['Remoto Brasil'],
  )
  const [localidadesAceitas, setLocalidadesAceitas] = useState(profile?.localidades_aceitas || '')

  const [pisoPj, setPisoPj] = useState(profile?.piso_pj ? String(profile.piso_pj) : '')
  const [pisoClt, setPisoClt] = useState(profile?.piso_clt ? String(profile.piso_clt) : '')
  const [tolerancia, setTolerancia] = useState(String(profile?.tolerancia_percentual ?? 20))

  const [useGlassdoorFilter, setUseGlassdoorFilter] = useState<boolean>(() =>
    profile ? profile.glassdoor_nota_minima !== null && profile.glassdoor_nota_minima !== undefined : true,
  )
  const [gdMin, setGdMin] = useState(
    profile?.glassdoor_nota_minima != null ? String(profile.glassdoor_nota_minima) : '3.5',
  )
  const [bloquearBanco, setBloquearBanco] = useState(profile?.bloquear_banco_talentos !== false)
  const [janelaDias, setJanelaDias] = useState(String(profile?.janela_varredura_dias ?? 14))

  const [negKeywordInput, setNegKeywordInput] = useState('')
  const [palavrasNegativas, setPalavrasNegativas] = useState<string[]>(
    Array.isArray(profile?.palavras_chave_negativas) ? profile.palavras_chave_negativas : [],
  )
  const [blockedCompanyInput, setBlockedCompanyInput] = useState('')
  const [empresasBloqueadas, setEmpresasBloqueadas] = useState<string[]>(
    Array.isArray(profile?.empresas_bloqueadas) ? profile.empresas_bloqueadas : [],
  )
  const [travasExtras, setTravasExtras] = useState(profile?.travas_extras || '')

  function normalizeTermKey(term: string) {
    return term
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
  }

  function mergeTermList(existing: string[], raw: string): string[] {
    const incoming = raw
      .split(/[,;\n]+/)
      .map((s) => s.trim().replace(/\s+/g, ' '))
      .filter(Boolean)
    if (incoming.length === 0) return existing
    const seen = new Set(existing.map(normalizeTermKey))
    const next = [...existing]
    for (const term of incoming) {
      const key = normalizeTermKey(term)
      if (!key || seen.has(key)) continue
      seen.add(key)
      next.push(term)
    }
    return next
  }

  function addNegativeKeywords() {
    if (!negKeywordInput.trim()) return
    setPalavrasNegativas((prev) => mergeTermList(prev, negKeywordInput))
    setNegKeywordInput('')
  }

  function addBlockedCompanies() {
    if (!blockedCompanyInput.trim()) return
    setEmpresasBloqueadas((prev) => mergeTermList(prev, blockedCompanyInput))
    setBlockedCompanyInput('')
  }

  async function lookupCep(rawCep: string, force = false) {
    const digits = extractCepDigits(rawCep)
    if (digits.length !== 8) {
      setCepStatus('idle')
      return
    }
    if (!force && lastFetchedCepRef.current === digits && localizacao.trim()) {
      return
    }

    lastFetchedCepRef.current = digits
    setCepStatus('loading')
    const found = await fetchCityStateByCep(digits)
    if (lastFetchedCepRef.current !== digits) return
    if (found) {
      setLocalizacao(found.formatted)
      setCepStatus('found')
    } else {
      setCepStatus('not_found')
    }
  }

  function handleCepChange(raw: string) {
    const formatted = formatCepInput(raw)
    setCep(formatted)
    const digits = extractCepDigits(formatted)
    if (digits.length < 8) {
      setCepStatus('idle')
      return
    }
    void lookupCep(formatted, true)
  }

  function updateLanguageRow(index: number, patch: Partial<LanguageEntry>) {
    setLanguageRows((prev) => prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row)))
  }

  function addLanguageRow() {
    setLanguageRows((prev) => [...prev, emptyLanguageRow()])
  }

  function removeLanguageRow(index: number) {
    setLanguageRows((prev) => {
      if (prev.length <= 1) return [emptyLanguageRow()]
      return prev.filter((_, idx) => idx !== index)
    })
  }

  function addEixo() {
    const val = eixoInput.trim()
    if (!val) return
    if (!eixos.includes(val)) setEixos([...eixos, val])
    setEixoInput('')
  }

  function toggleItem(list: string[], value: string, setter: (v: string[]) => void) {
    setter(list.includes(value) ? list.filter((i) => i !== value) : [...list, value])
  }

  function validateStep(target: number) {
    setError(null)
    if (target === 1 && !nome.trim()) {
      setError('Informe seu nome completo para continuar.')
      return false
    }
    if (target === 3) {
      let currentEixos = eixos
      if (eixoInput.trim()) {
        currentEixos = eixos.includes(eixoInput.trim()) ? eixos : [...eixos, eixoInput.trim()]
        setEixos(currentEixos)
        setEixoInput('')
      }
      if (currentEixos.length === 0) {
        setError('Adicione pelo menos 1 eixo ou trilha-alvo.')
        return false
      }
    }
    if (target === 4 && useGlassdoorFilter) {
      const parsedGd = Number(gdMin)
      if (Number.isNaN(parsedGd) || parsedGd < 1 || parsedGd > 5) {
        setError('A nota mínima do Glassdoor deve ficar entre 1.0 e 5.0 (ou desative o filtro).')
        return false
      }
    }
    return true
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault()
    if (!validateStep(1)) { setStep(1); return }
    if (!validateStep(3)) { setStep(3); return }
    if (!validateStep(4)) { setStep(4); return }

    const finalPalavrasNegativas = negKeywordInput.trim()
      ? mergeTermList(palavrasNegativas, negKeywordInput)
      : palavrasNegativas
    if (negKeywordInput.trim()) {
      setPalavrasNegativas(finalPalavrasNegativas)
      setNegKeywordInput('')
    }

    const finalEmpresasBloqueadas = blockedCompanyInput.trim()
      ? mergeTermList(empresasBloqueadas, blockedCompanyInput)
      : empresasBloqueadas
    if (blockedCompanyInput.trim()) {
      setEmpresasBloqueadas(finalEmpresasBloqueadas)
      setBlockedCompanyInput('')
    }

    const normalizedPhone = formatPhoneDisplay(telefone) || null
    const normalizedLinkedin = normalizeLinkedInUrl(linkedinUrl) || null
    const serializedIdiomas = serializeLanguages(languageRows) || null

    const resolveDiFinal = (selected: string, custom: string) =>
      (selected === 'Outro' ? custom : selected).trim()

    setSaving(true)
    setError(null)
    try {
      const payload = {
        user_id: userId,
        nome_completo: nome.trim(),
        localizacao: localizacao.trim() || null,
        cep: cep.trim() || null,
        telefone: normalizedPhone,
        linkedin_url: normalizedLinkedin,
        portfolio_url: portfolioUrl.trim() || null,
        formacao_academica: formacao.trim() || null,
        experiencia_resumida: experiencia.trim() || null,
        idiomas: serializedIdiomas,
        autodeclaracao_di: {
          pronomes: resolveDiFinal(diPronomes, diPronomesOutro),
          genero: resolveDiFinal(diGenero, diGeneroOutro),
          raca: resolveDiFinal(diRaca, diRacaOutro),
          orientacao: resolveDiFinal(diOrientacao, diOrientacaoOutro),
        },
        eixos_alvo: eixos,
        senioridade_alvo: senioridades,
        modelos_aceitos: modelos,
        localidades_aceitas: localidadesAceitas.trim() || null,
        piso_pj: pisoPj !== '' ? Number(pisoPj) : null,
        piso_clt: pisoClt !== '' ? Number(pisoClt) : null,
        tolerancia_percentual: Number(tolerancia || 20),
        glassdoor_nota_minima: useGlassdoorFilter ? Number(gdMin || 3.5) : null,
        bloquear_banco_talentos: bloquearBanco,
        janela_varredura_dias: Number(janelaDias || 14),
        palavras_chave_negativas: finalPalavrasNegativas,
        empresas_bloqueadas: finalEmpresasBloqueadas,
        travas_extras: travasExtras.trim() || null,
        onboarding_completo: true,
        updated_at: new Date().toISOString(),
      }

      const { data, error: dbErr } = await supabase
        .from('perfis')
        .upsert(payload, { onConflict: 'user_id' })
        .select()
        .single()

      if (dbErr) throw dbErr
      onSaved(data as UserProfile)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar perfil.')
    } finally {
      setSaving(false)
    }
  }

  function handleDownloadMd() {
    const md = buildCurriculoMarkdown(profile, userEmail)
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'curriculo-base.md'
    a.click()
    URL.revokeObjectURL(url)
    onToast('curriculo-base.md baixado!')
  }

  async function handleCopyContext() {
    const md = buildCurriculoMarkdown(profile, userEmail)
    await navigator.clipboard.writeText(md)
    onToast('Contexto copiado para a área de transferência!')
  }

  const tolNum = Math.min(50, Math.max(0, Number(tolerancia || 0)))
  const minPj = pisoPj ? Math.round(Number(pisoPj) * (1 - tolNum / 100)) : null
  const minClt = pisoClt ? Math.round(Number(pisoClt) * (1 - tolNum / 100)) : null
  const linkedinPreview = formatLinkedInCompact(linkedinUrl)

  const stepsMeta = [
    { n: 1, label: 'Dados & Formação' },
    { n: 2, label: 'Experiência & D&I' },
    { n: 3, label: 'Trilhas & Modelo' },
    { n: 4, label: 'Pisos & Travas' },
  ]

  return (
    <div className={`${isEditMode ? 'py-6' : 'min-h-screen flex items-center justify-center'} px-4 sm:px-6`}>
      <div className="w-full max-w-3xl mx-auto bg-[#121826] border border-slate-800 rounded-2xl p-6 sm:p-8 shadow-2xl">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-5">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-300 bg-indigo-500/15 px-3 py-1 rounded-full mb-2">
              {isEditMode ? `Meu Perfil • Etapa ${step} de 4` : `Onboarding • Passo ${step} de 4`}
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-white">
              {isEditMode ? 'Perfil & Fonte Única da Verdade' : 'Bem-vindo ao CareerOS'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-1">
              Seus dados alimentam a varredura automática de vagas, análises de fit e mensagens no LinkedIn.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {isEditMode && onBack && (
              <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 px-3 py-1.5 rounded-lg cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Kanban
              </button>
            )}
            {isEditMode && (
              <>
                <button
                  type="button"
                  onClick={handleDownloadMd}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 px-3 py-1.5 rounded-lg cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> .md
                </button>
                <button
                  type="button"
                  onClick={handleCopyContext}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 px-3 py-1.5 rounded-lg cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" /> Copiar
                </button>
              </>
            )}
            {!isEditMode && (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 text-xs font-semibold bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 px-3 py-1.5 rounded-lg cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" /> Sair
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-6">
          {stepsMeta.map((s) => {
            const active = s.n === step
            const done = s.n < step
            return (
              <button
                key={s.n}
                type="button"
                onClick={() => {
                  if (s.n > step && !isEditMode && !validateStep(step)) return
                  setStep(s.n)
                }}
                className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-semibold transition text-left cursor-pointer ${
                  active
                    ? 'bg-indigo-500/15 border-indigo-500 text-white'
                    : done
                      ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
                      : 'bg-[#0b0f17] border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] shrink-0 ${
                    active
                      ? 'bg-indigo-600 text-white'
                      : done
                        ? 'bg-emerald-500 text-slate-950'
                        : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {done ? <Check className="w-3 h-3" /> : s.n}
                </span>
                <span className="truncate">{s.label}</span>
              </button>
            )
          })}
        </div>

        {error && (
          <div className="text-xs px-3.5 py-2.5 rounded-lg mb-4 bg-rose-500/15 border border-rose-500/40 text-rose-200">
            {error}
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          {step === 1 && (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1.5">Nome completo *</label>
                <input
                  type="text"
                  required
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  placeholder="Ex.: Maria Silva Santos"
                  className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-slate-400">CEP</label>
                    {cepStatus === 'loading' && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-indigo-300">
                        <Loader2 className="w-3 h-3 animate-spin" /> Buscando cidade...
                      </span>
                    )}
                    {cepStatus === 'found' && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
                        <MapPin className="w-3 h-3" /> Cidade preenchida
                      </span>
                    )}
                    {cepStatus === 'not_found' && (
                      <span className="text-[11px] text-amber-300">CEP não encontrado</span>
                    )}
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={cep}
                    onChange={(e) => handleCepChange(e.target.value)}
                    onBlur={() => void lookupCep(cep, false)}
                    placeholder="Ex.: 20540-370"
                    maxLength={9}
                    className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                    Localização (Cidade - UF)
                  </label>
                  <input
                    type="text"
                    value={localizacao}
                    onChange={(e) => {
                      setLocalizacao(e.target.value)
                      if (cepStatus === 'found') setCepStatus('idle')
                    }}
                    placeholder="Preenchido pelo CEP ou digite (ex.: Rio de Janeiro - RJ)"
                    className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="bg-[#0b0f17]/70 border border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                    Contatos para Currículo ATS (Opcional)
                  </span>
                  <span className="text-[11px] text-slate-500">Usados no cabeçalho do PDF/DOCX</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                      Telefone / WhatsApp
                    </label>
                    <input
                      type="tel"
                      value={telefone}
                      onChange={(e) => setTelefone(formatPhoneBRInput(e.target.value))}
                      placeholder="+55 (21) 99999-9999"
                      className="w-full bg-[#121826] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                    />
                    <p className="text-[10px] text-slate-500 mt-1">
                      Máscara BR (+55) automática • aceita outro DDI com +
                    </p>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                      LinkedIn (URL ou handle)
                    </label>
                    <input
                      type="text"
                      value={linkedinUrl}
                      onChange={(e) => setLinkedinUrl(e.target.value)}
                      onBlur={(e) => {
                        const normalized = normalizeLinkedInUrl(e.target.value)
                        if (normalized) setLinkedinUrl(normalized)
                      }}
                      placeholder="seu-perfil ou linkedin.com/in/..."
                      className="w-full bg-[#121826] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                    />
                    {linkedinPreview && (
                      <p className="text-[10px] text-indigo-300/90 mt-1 truncate" title={linkedinPreview}>
                        {linkedinPreview}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                      Portfólio / Site / GitHub
                    </label>
                    <input
                      type="text"
                      value={portfolioUrl}
                      onChange={(e) => setPortfolioUrl(e.target.value)}
                      placeholder="seuportfolio.com"
                      className="w-full bg-[#121826] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1.5">Formação acadêmica</label>
                <textarea
                  rows={2}
                  value={formacao}
                  onChange={(e) => setFormacao(e.target.value)}
                  placeholder="Ex.: Bacharelado em Comunicação Social | UFRJ"
                  className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="bg-[#0b0f17]/70 border border-slate-800 rounded-xl p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-bold uppercase tracking-wider text-indigo-300">
                    Idiomas
                  </label>
                  <button
                    type="button"
                    onClick={addLanguageRow}
                    className="inline-flex items-center gap-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Adicionar idioma
                  </button>
                </div>

                <div className="space-y-2">
                  {languageRows.map((row, idx) => (
                    <div key={idx} className="space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2 items-center">
                        <select
                          value={row.language}
                          onChange={(e) =>
                            updateLanguageRow(idx, {
                              language: e.target.value,
                              customLanguage: e.target.value === 'Outro' ? row.customLanguage : '',
                            })
                          }
                          aria-label={`Idioma ${idx + 1}`}
                          className="w-full bg-[#121826] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                        >
                          <option value="">Selecione o idioma...</option>
                          {LANGUAGE_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>

                        <select
                          value={row.level}
                          onChange={(e) => updateLanguageRow(idx, { level: e.target.value })}
                          aria-label={`Nível do idioma ${idx + 1}`}
                          className="w-full bg-[#121826] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                        >
                          {LANGUAGE_LEVEL_OPTIONS.map((lvl) => (
                            <option key={lvl} value={lvl}>
                              {lvl}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          onClick={() => removeLanguageRow(idx)}
                          title="Remover idioma"
                          aria-label={`Remover idioma ${idx + 1}`}
                          className="inline-flex items-center justify-center p-2 rounded-lg bg-slate-800/80 hover:bg-rose-500/20 border border-slate-700 hover:border-rose-500/40 text-slate-400 hover:text-rose-300 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {row.language === 'Outro' && (
                        <input
                          type="text"
                          value={row.customLanguage}
                          onChange={(e) => updateLanguageRow(idx, { customLanguage: e.target.value })}
                          placeholder="Informe o idioma (ex.: Coreano, Holandês...)"
                          className="w-full bg-[#121826] border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                        />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">
                  Experiência resumida (Fonte Única da Verdade)
                </label>
                <p className="text-[11px] text-slate-500 mb-2">
                  Descreva seus cargos, empresas, períodos e conquistas reais. A IA usa apenas fatos documentados aqui.
                </p>
                <textarea
                  rows={8}
                  value={experiencia}
                  onChange={(e) => setExperiencia(e.target.value)}
                  placeholder="Cargo | Empresa (Mês/Ano – Atual)&#10;• Principais responsabilidades e projetos..."
                  className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>

              <div className="bg-[#0b0f17]/70 border border-slate-800 rounded-xl p-4">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                    Autodeclaração D&I (Opcional)
                  </span>
                  <span className="text-[11px] text-slate-500">Para agilizar formulários</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-semibold text-slate-400">Pronomes</label>
                    <select
                      value={diPronomes}
                      onChange={(e) => {
                        setDiPronomes(e.target.value)
                        if (e.target.value !== 'Outro') setDiPronomesOutro('')
                      }}
                      className="w-full bg-[#121826] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="">Não informado</option>
                      {DI_PRONOUN_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                    {diPronomes === 'Outro' && (
                      <input
                        type="text"
                        value={diPronomesOutro}
                        onChange={(e) => setDiPronomesOutro(e.target.value)}
                        placeholder="Especifique seus pronomes"
                        className="w-full bg-[#121826] border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      />
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-semibold text-slate-400">
                      Identidade de gênero
                    </label>
                    <select
                      value={diGenero}
                      onChange={(e) => {
                        setDiGenero(e.target.value)
                        if (e.target.value !== 'Outro') setDiGeneroOutro('')
                      }}
                      className="w-full bg-[#121826] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="">Não informado</option>
                      {DI_GENDER_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                    {diGenero === 'Outro' && (
                      <input
                        type="text"
                        value={diGeneroOutro}
                        onChange={(e) => setDiGeneroOutro(e.target.value)}
                        placeholder="Especifique sua identidade de gênero"
                        className="w-full bg-[#121826] border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      />
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-semibold text-slate-400">Raça / Cor</label>
                    <select
                      value={diRaca}
                      onChange={(e) => {
                        setDiRaca(e.target.value)
                        if (e.target.value !== 'Outro') setDiRacaOutro('')
                      }}
                      className="w-full bg-[#121826] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="">Não informado</option>
                      {DI_RACE_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                    {diRaca === 'Outro' && (
                      <input
                        type="text"
                        value={diRacaOutro}
                        onChange={(e) => setDiRacaOutro(e.target.value)}
                        placeholder="Especifique raça / cor"
                        className="w-full bg-[#121826] border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      />
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-[11px] font-semibold text-slate-400">
                      Orientação sexual
                    </label>
                    <select
                      value={diOrientacao}
                      onChange={(e) => {
                        setDiOrientacao(e.target.value)
                        if (e.target.value !== 'Outro') setDiOrientacaoOutro('')
                      }}
                      className="w-full bg-[#121826] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="">Não informado</option>
                      {DI_ORIENTATION_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                    {diOrientacao === 'Outro' && (
                      <input
                        type="text"
                        value={diOrientacaoOutro}
                        onChange={(e) => setDiOrientacaoOutro(e.target.value)}
                        placeholder="Especifique sua orientação sexual"
                        className="w-full bg-[#121826] border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      />
                    )}
                  </div>
                </div>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">Eixos / Trilhas-alvo *</label>
                <p className="text-[11px] text-slate-500 mb-2">
                  Adicione as áreas que você busca — usadas na varredura automática e nos filtros do Kanban.
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={eixoInput}
                    onChange={(e) => setEixoInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') { e.preventDefault(); addEixo() }
                    }}
                    placeholder="Ex.: Parcerias e Co-marketing, Produto, Growth..."
                    className="flex-1 bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={addEixo}
                    className="inline-flex items-center gap-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Adicionar
                  </button>
                </div>
                <div className="flex flex-wrap gap-2 mt-3">
                  {eixos.map((eixo) => (
                    <span
                      key={eixo}
                      className="inline-flex items-center gap-1.5 bg-indigo-500/15 border border-indigo-500/40 text-indigo-200 px-3 py-1 rounded-full text-xs font-medium"
                    >
                      {eixo}
                      <button
                        type="button"
                        onClick={() => setEixos(eixos.filter((i) => i !== eixo))}
                        className="hover:text-rose-300 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-2">Senioridade-alvo</label>
                <div className="flex flex-wrap gap-2">
                  {SENIORITY_OPTIONS.map((s) => {
                    const selected = senioridades.includes(s)
                    return (
                      <button
                        key={s}
                        type="button"
                        onClick={() => toggleItem(senioridades, s, setSenioridades)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                          selected
                            ? 'bg-indigo-500/20 border-indigo-500 text-indigo-200'
                            : 'bg-[#0b0f17] border-slate-800 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        {s}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-2">Modelos de trabalho aceitos</label>
                <div className="flex flex-wrap gap-2">
                  {MODEL_OPTIONS.map((m) => {
                    const selected = modelos.includes(m)
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => toggleItem(modelos, m, setModelos)}
                        className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
                          selected
                            ? 'bg-indigo-500/20 border-indigo-500 text-indigo-200'
                            : 'bg-[#0b0f17] border-slate-800 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        {m}
                      </button>
                    )
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                  Detalhe de localidades aceitas
                </label>
                <input
                  type="text"
                  value={localidadesAceitas}
                  onChange={(e) => setLocalidadesAceitas(e.target.value)}
                  placeholder="Ex.: 100% Remoto Brasil/EUA ou Híbrido no Rio de Janeiro"
                  className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </>
          )}

          {step === 4 && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1.5">Piso salarial PJ (R$)</label>
                  <input
                    type="number"
                    min={0}
                    step={100}
                    value={pisoPj}
                    onChange={(e) => setPisoPj(e.target.value)}
                    placeholder="Ex.: 8500"
                    className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1.5">Piso salarial CLT (R$)</label>
                  <input
                    type="number"
                    min={0}
                    step={100}
                    value={pisoClt}
                    onChange={(e) => setPisoClt(e.target.value)}
                    placeholder="Ex.: 11000"
                    className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1.5">Tolerância (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={50}
                    step={5}
                    value={tolerancia}
                    onChange={(e) => setTolerancia(e.target.value)}
                    className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              {(minPj || minClt) && (
                <div className="text-xs px-3.5 py-2.5 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-200">
                  Mínimo tolerado (-{tolNum}%):{' '}
                  {[minPj ? `PJ ${formatBRL(minPj)}` : null, minClt ? `CLT ${formatBRL(minClt)}` : null]
                    .filter(Boolean)
                    .join('  •  ')}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                <div className="bg-[#0b0f17] border border-slate-700 rounded-lg p-3 space-y-2.5">
                  <label className="flex items-center gap-2.5 cursor-pointer text-xs font-semibold text-slate-200">
                    <input
                      type="checkbox"
                      checked={useGlassdoorFilter}
                      onChange={(e) => {
                        setUseGlassdoorFilter(e.target.checked)
                        if (e.target.checked && !gdMin.trim()) setGdMin('3.5')
                      }}
                      className="accent-indigo-500 w-4 h-4"
                    />
                    Filtrar por nota mínima no Glassdoor (opcional)
                  </label>
                  {useGlassdoorFilter ? (
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-slate-400 shrink-0">Nota mínima (★):</span>
                      <input
                        type="number"
                        min={1}
                        max={5}
                        step={0.1}
                        value={gdMin}
                        onChange={(e) => setGdMin(e.target.value)}
                        className="w-24 bg-[#121826] border border-slate-700 rounded-lg px-2.5 py-1.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500">
                      Filtro desativado — vagas não serão descartadas pela nota do Glassdoor.
                    </p>
                  )}
                </div>

                <div className="space-y-3">
                  <label className="flex items-center gap-2.5 bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-3 cursor-pointer text-xs text-slate-200">
                    <input
                      type="checkbox"
                      checked={bloquearBanco}
                      onChange={(e) => setBloquearBanco(e.target.checked)}
                      className="accent-indigo-500 w-4 h-4"
                    />
                    ZERO Banco de Talentos / captação contínua
                  </label>

                  <div className="bg-[#0b0f17] border border-slate-700 rounded-lg p-3 space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-300">
                      Janela de publicação na varredura
                    </label>
                    <select
                      value={janelaDias}
                      onChange={(e) => setJanelaDias(e.target.value)}
                      className="w-full bg-[#121826] border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="2">Últimas 48 horas (máximo frescor)</option>
                      <option value="7">Últimos 7 dias</option>
                      <option value="14">Últimos 14 dias (recomendado)</option>
                      <option value="30">Últimos 30 dias (maior volume)</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-semibold text-slate-400">
                      Palavras-chave negativas — Cargo ou Vaga
                    </label>
                    {palavrasNegativas.length > 0 && (
                      <span className="text-[11px] font-semibold text-rose-300">
                        {palavrasNegativas.length}{' '}
                        {palavrasNegativas.length === 1 ? 'termo bloqueado' : 'termos bloqueados'}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 mb-2">
                    Evita vagas cujo título, modelo ou descrição contenham estes termos. Separe por vírgula ou aperte Enter.
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={negKeywordInput}
                      onChange={(e) => setNegKeywordInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          addNegativeKeywords()
                        }
                      }}
                      placeholder="Ex.: vendas, SDR, suporte técnico, presencial, estágio..."
                      className="flex-1 bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-rose-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={addNegativeKeywords}
                      className="inline-flex items-center gap-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Adicionar
                    </button>
                  </div>
                  {palavrasNegativas.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-2.5">
                      {palavrasNegativas.map((term) => (
                        <span
                          key={term}
                          className="inline-flex items-center gap-1.5 bg-rose-500/15 border border-rose-500/40 text-rose-200 px-3 py-1 rounded-full text-xs font-medium"
                        >
                          <Ban className="w-3 h-3 text-rose-400 shrink-0" />
                          {term}
                          <button
                            type="button"
                            onClick={() =>
                              setPalavrasNegativas(palavrasNegativas.filter((i) => i !== term))
                            }
                            className="hover:text-white cursor-pointer"
                            aria-label={`Remover termo ${term}`}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-semibold text-slate-400">
                      Empresas bloqueadas — Contratantes a evitar
                    </label>
                    {empresasBloqueadas.length > 0 && (
                      <span className="text-[11px] font-semibold text-amber-300">
                        {empresasBloqueadas.length}{' '}
                        {empresasBloqueadas.length === 1 ? 'empresa bloqueada' : 'empresas bloqueadas'}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 mb-2">
                    Evita vagas publicadas por estas empresas contratantes (não bloqueia menções em descrições de outras vagas).
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={blockedCompanyInput}
                      onChange={(e) => setBlockedCompanyInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          addBlockedCompanies()
                        }
                      }}
                      placeholder="Ex.: Empresa X, Consultoria Y, Agência Z..."
                      className="flex-1 bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-amber-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={addBlockedCompanies}
                      className="inline-flex items-center gap-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Adicionar
                    </button>
                  </div>
                  {empresasBloqueadas.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-2.5">
                      {empresasBloqueadas.map((company) => (
                        <span
                          key={company}
                          className="inline-flex items-center gap-1.5 bg-amber-500/15 border border-amber-500/40 text-amber-200 px-3 py-1 rounded-full text-xs font-medium"
                        >
                          <Building2 className="w-3 h-3 text-amber-400 shrink-0" />
                          {company}
                          <button
                            type="button"
                            onClick={() =>
                              setEmpresasBloqueadas(empresasBloqueadas.filter((i) => i !== company))
                            }
                            className="hover:text-white cursor-pointer"
                            aria-label={`Remover empresa ${company}`}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                  Outras travas de descarte (opcional)
                </label>
                <textarea
                  rows={2}
                  value={travasExtras}
                  onChange={(e) => setTravasExtras(e.target.value)}
                  placeholder="Ex.: Descartar presenciais fora da minha cidade..."
                  className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </>
          )}

          <div className="flex items-center justify-between pt-4 border-t border-slate-800">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep(step - 1)}
                className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer"
              >
                ← Voltar
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              {isEditMode && (
                <button
                  type="submit"
                  disabled={saving}
                  className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer"
                >
                  {saving ? 'Salvando...' : 'Salvar alterações'}
                </button>
              )}
              {step < 4 ? (
                <button
                  type="button"
                  onClick={() => {
                    if (validateStep(step)) setStep(step + 1)
                  }}
                  className="bg-indigo-600 hover:bg-indigo-500 text-white px-5 py-2 rounded-lg text-sm font-semibold cursor-pointer"
                >
                  Próximo →
                </button>
              ) : (
                !isEditMode && (
                  <button
                    type="submit"
                    disabled={saving}
                    className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white px-5 py-2 rounded-lg text-sm font-semibold cursor-pointer"
                  >
                    {saving ? 'Salvando...' : 'Concluir Onboarding e entrar'}
                  </button>
                )
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  )
}
