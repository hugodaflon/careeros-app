import { useState, type FormEvent } from 'react'
import { callEdgeFunction, supabase } from '../lib/supabase'
import {
  DEFAULT_PERSONAS,
  MODEL_OPTIONS,
  NETWORKING_ALLOWED_STAGES,
  PERSONA_STATUSES,
  SENIORITY_OPTIONS,
  STAGES,
  formatBRL,
  formatNowSP,
  normalizePersonas,
  type FitAnalysis,
  type Job,
  type Persona,
  type StageKey,
  type UserProfile,
} from '../types'
import { Copy, ExternalLink, Search, Sparkles, X } from 'lucide-react'

interface Props {
  userId: string
  profile: UserProfile | null
  job: Job | null
  allEixos: string[]
  allModels: string[]
  onClose: () => void
  onSaved: (job: Job, isNew: boolean) => void
  onJobPatched?: (job: Job) => void
  onToast: (msg: string) => void
}

export function JobModal({
  userId,
  profile,
  job,
  allEixos,
  allModels,
  onClose,
  onSaved,
  onJobPatched,
  onToast,
}: Props) {
  const defaultEixo = profile?.eixos_alvo?.[0] || allEixos[0] || 'Geral'
  const defaultSen = profile?.senioridade_alvo?.[0] || 'Especialista'
  const defaultMod = profile?.modelos_aceitos?.[0] || 'Remoto Brasil'

  const [empresa, setEmpresa] = useState(job?.empresa || '')
  const [titulo, setTitulo] = useState(job?.titulo || '')
  const [etapa, setEtapa] = useState<StageKey>(job?.etapa || 'Mapeada')
  const [eixo, setEixo] = useState(job?.eixo || defaultEixo)
  const [senioridade, setSenioridade] = useState(job?.senioridade || defaultSen)
  const [modelo, setModelo] = useState(job?.modelo || defaultMod)
  const [localidade, setLocalidade] = useState(job?.localidade || '')
  const [regime, setRegime] = useState(job?.regime_contratacao || 'CLT')
  const [plataforma, setPlataforma] = useState(job?.plataforma || '')
  const [urlVaga, setUrlVaga] = useState(job?.url_vaga || '')
  const [proximaEtapa, setProximaEtapa] = useState(job?.proxima_etapa || '')
  const [motivoDescarte, setMotivoDescarte] = useState(job?.motivo_descarte || '')

  const [gdNota, setGdNota] = useState(job?.glassdoor_nota !== null && job?.glassdoor_nota !== undefined ? String(job.glassdoor_nota) : '')
  const [gdEntidade, setGdEntidade] = useState(job?.glassdoor_entidade || '')
  const [gdSalStatus, setGdSalStatus] = useState(job?.glassdoor_salario_status || 'nao_informado')
  const [gdSalFaixa, setGdSalFaixa] = useState(job?.glassdoor_salario_faixa || '')
  const [gdSalMedio, setGdSalMedio] = useState(job?.glassdoor_salario_medio !== null && job?.glassdoor_salario_medio !== undefined ? String(job.glassdoor_salario_medio) : '')
  const [gdSalFonte, setGdSalFonte] = useState(job?.glassdoor_salario_fonte || '')
  const [notas, setNotas] = useState(job?.notas || '')

  const [personas, setPersonas] = useState<Persona[]>(() => normalizePersonas(job?.personas || DEFAULT_PERSONAS))
  const [saving, setSaving] = useState(false)
  const [aiBusy, setAiBusy] = useState<string | null>(null)
  const [fitAnalysis, setFitAnalysis] = useState<FitAnalysis | null>(job?.fit_analysis || null)
  const [aiError, setAiError] = useState<string | null>(null)
  const [lastAiAction, setLastAiAction] = useState<'fit' | 'outreach' | null>(null)

  const networkingAllowed = NETWORKING_ALLOWED_STAGES.has(etapa)

  const eixoOptions = Array.from(new Set([...allEixos, eixo].filter(Boolean)))
  const modelOptions = Array.from(new Set([...allModels, ...MODEL_OPTIONS, modelo].filter(Boolean)))
  const senOptions = Array.from(new Set([...(profile?.senioridade_alvo || []), ...SENIORITY_OPTIONS, senioridade].filter(Boolean)))

  const tol = Number(profile?.tolerancia_percentual ?? 20)
  const salaryHints: string[] = []
  if (profile?.piso_pj) {
    salaryHints.push(`PJ ${formatBRL(profile.piso_pj)} (tol. ${formatBRL(Math.round(profile.piso_pj * (1 - tol / 100)))})`)
  }
  if (profile?.piso_clt) {
    salaryHints.push(`CLT ${formatBRL(profile.piso_clt)} (tol. ${formatBRL(Math.round(profile.piso_clt * (1 - tol / 100)))})`)
  }
  if (profile?.glassdoor_nota_minima) {
    salaryHints.push(`GD >= ${Number(profile.glassdoor_nota_minima).toFixed(1)}★`)
  }

  function updatePersona(index: number, field: keyof Persona, value: string) {
    setPersonas((prev) => prev.map((p, i) => (i === index ? { ...p, [field]: value } : p)))
  }

  function getLinkedInSearchUrl(role: string) {
    const queryMap: Record<string, string> = {
      'Hiring Manager': `${empresa} Head OR Manager OR Coordenador`,
      'Liderança de Negócios': `${empresa} Diretor OR VP OR Director`,
      'Par do Time': `${empresa} ${titulo.split(' ').slice(0, 2).join(' ')}`,
      'Tech / Business Recruiter': `${empresa} Recruiter OR Talent Acquisition OR Tech Recruiter`,
    }
    const q = queryMap[role] || `${empresa} ${role}`
    return `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(q.trim())}`
  }

  async function handleGenerateOutreach() {
    if (!job?.id) {
      setAiError('Salve a vaga primeiro antes de gerar as mensagens com IA.')
      return
    }
    setAiBusy('outreach')
    setLastAiAction('outreach')
    setAiError(null)
    try {
      const res = await callEdgeFunction<{
        mode: string
        personas: { role: string; invite: string; followup: string }[]
        job?: Job | null
      }>('ai-assistant', {
        action: 'generate_linkedin_outreach',
        job_id: job.id,
        save: true,
      })

      if (Array.isArray(res.personas)) {
        setPersonas((prev) =>
          prev.map((p) => {
            const gen = res.personas.find((g) => g.role === p.role)
            if (!gen) return p
            return {
              ...p,
              notes: `[Convite <=280 chars]\n${gen.invite}\n\n${gen.followup}`,
            }
          }),
        )
        if (res.job) {
          onJobPatched?.(res.job)
        }
        onToast(
          res.mode === 'template'
            ? 'Mensagens geradas via template inteligente! (Adicione sua chave Gemini em Integrações para personalização com IA)'
            : `Mensagens personalizadas geradas com IA (${res.mode.toUpperCase()}) e salvas!`,
        )
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Erro ao gerar mensagens.')
    } finally {
      setAiBusy(null)
    }
  }

  async function handleAnalyzeFit() {
    if (!job?.id) {
      setAiError('Salve a vaga primeiro para rodar a análise de fit com IA.')
      return
    }
    setAiBusy('fit')
    setLastAiAction('fit')
    setAiError(null)
    try {
      const res = await callEdgeFunction<{ analysis: FitAnalysis; job?: Job | null }>('ai-assistant', {
        action: 'analyze_job_fit',
        job_id: job.id,
      })
      setFitAnalysis(res.analysis)
      if (res.job) {
        onJobPatched?.(res.job)
      } else {
        onJobPatched?.({ ...job, fit_analysis: res.analysis, verificada_em: formatNowSP() })
      }
      onToast('Análise de Fit salva definitivamente no card!')
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Erro ao analisar fit.')
    } finally {
      setAiBusy(null)
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const payload = {
        user_id: userId,
        empresa: empresa.trim(),
        titulo: titulo.trim(),
        etapa,
        eixo,
        senioridade,
        modelo,
        localidade: localidade.trim() || null,
        regime_contratacao: regime,
        plataforma: plataforma.trim() || null,
        url_vaga: urlVaga.trim() || null,
        proxima_etapa: proximaEtapa.trim() || null,
        motivo_descarte: motivoDescarte.trim() || null,
        glassdoor_nota: gdNota !== '' ? Number(gdNota) : null,
        glassdoor_entidade: gdEntidade.trim() || null,
        glassdoor_salario_status: gdSalStatus,
        glassdoor_salario_faixa: gdSalFaixa.trim() || null,
        glassdoor_salario_medio: gdSalMedio !== '' ? Number(gdSalMedio) : null,
        glassdoor_salario_fonte: gdSalFonte.trim() || null,
        personas,
        fit_analysis: fitAnalysis,
        notas: notas.trim() || null,
        updated_at: new Date().toISOString(),
        verificada_em: formatNowSP(),
      }

      if (job?.id) {
        const { data, error } = await supabase
          .from('vagas')
          .update(payload)
          .eq('id', job.id)
          .eq('user_id', userId)
          .select()
          .single()
        if (error) throw error
        onSaved(data as Job, false)
      } else {
        const { data, error } = await supabase
          .from('vagas')
          .insert(payload)
          .select()
          .single()
        if (error) throw error
        onSaved(data as Job, true)
      }
    } catch (err) {
      onToast('Erro ao salvar: ' + (err instanceof Error ? err.message : String(err)))
    } finally {
      setSaving(false)
    }
  }

  async function handleDiscard() {
    if (!job?.id) return
    const motivo = motivoDescarte.trim() || prompt('Motivo do descarte / declínio:') || 'Descartada manualmente'
    setSaving(true)
    try {
      const { data, error } = await supabase
        .from('vagas')
        .update({
          etapa: 'Descartada / Declinada',
          motivo_descarte: motivo,
          updated_at: new Date().toISOString(),
          verificada_em: formatNowSP(),
        })
        .eq('id', job.id)
        .eq('user_id', userId)
        .select()
        .single()
      if (error) throw error
      onSaved(data as Job, false)
    } catch (err) {
      onToast('Erro ao descartar: ' + (err instanceof Error ? err.message : String(err)))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="w-full max-w-4xl max-h-[92vh] bg-[#121826] border border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-white truncate">
              {job ? `${job.empresa} — ${job.titulo}` : 'Nova Vaga'}
            </h2>
            {job && (
              <p className="text-[11px] text-slate-500">Última atualização: {job.verificada_em}</p>
            )}
          </div>
          <div className="flex items-center gap-2">
            {job && (
              <button
                type="button"
                disabled={aiBusy !== null}
                onClick={handleAnalyzeFit}
                className="inline-flex items-center gap-1.5 bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/40 text-indigo-200 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
              >
                <Sparkles className={`w-3.5 h-3.5 ${aiBusy === 'fit' ? 'animate-spin' : ''}`} />
                {aiBusy === 'fit' ? 'Analisando...' : fitAnalysis ? 'Reanalisar Fit IA' : 'Analisar Fit IA'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <form id="jobModalForm" onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4">
          {aiError && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-3.5 py-2.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-200">
              <span>{aiError}</span>
              {lastAiAction && (
                <button
                  type="button"
                  disabled={aiBusy !== null}
                  onClick={() => (lastAiAction === 'fit' ? handleAnalyzeFit() : handleGenerateOutreach())}
                  className="shrink-0 bg-rose-500/25 hover:bg-rose-500/40 border border-rose-400/40 text-rose-100 px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                >
                  Tentar novamente
                </button>
              )}
            </div>
          )}

          {fitAnalysis && (
            <div className="bg-indigo-500/10 border border-indigo-500/35 rounded-xl p-4 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-indigo-200 uppercase tracking-wider">Análise de Fit com IA</span>
                  {fitAnalysis.analisada_em && (
                    <span className="text-[11px] text-slate-400">
                      • Salva em {fitAnalysis.analisada_em}
                    </span>
                  )}
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-indigo-600 text-white font-bold">
                  Match: {fitAnalysis.score}/100
                </span>
              </div>
              <p className="text-slate-200">{fitAnalysis.resumo}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <div>
                  <span className="text-emerald-300 font-semibold block mb-1">Pontos fortes:</span>
                  <ul className="list-disc pl-4 space-y-0.5 text-slate-300">
                    {(fitAnalysis.pontos_fortes || []).map((pt, i) => <li key={i}>{pt}</li>)}
                  </ul>
                </div>
                <div>
                  <span className="text-amber-300 font-semibold block mb-1">Pontos de atenção:</span>
                  <ul className="list-disc pl-4 space-y-0.5 text-slate-300">
                    {(fitAnalysis.pontos_atencao || []).map((pt, i) => <li key={i}>{pt}</li>)}
                  </ul>
                </div>
              </div>
              {fitAnalysis.proxima_acao_sugerida && (
                <p className="text-indigo-200 pt-1">
                  <strong>Próxima ação sugerida:</strong> {fitAnalysis.proxima_acao_sugerida}
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Empresa *</label>
              <input
                type="text"
                required
                value={empresa}
                onChange={(e) => setEmpresa(e.target.value)}
                className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Título da Vaga *</label>
              <input
                type="text"
                required
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Etapa no Kanban</label>
              <select
                value={etapa}
                onChange={(e) => setEtapa(e.target.value as StageKey)}
                className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              >
                {STAGES.map((s) => <option key={s.key} value={s.key}>{s.key}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Eixo / Trilha</label>
              <select
                value={eixo}
                onChange={(e) => setEixo(e.target.value)}
                className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              >
                {eixoOptions.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Senioridade</label>
              <select
                value={senioridade}
                onChange={(e) => setSenioridade(e.target.value)}
                className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              >
                {senOptions.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Modelo</label>
              <select
                value={modelo}
                onChange={(e) => setModelo(e.target.value)}
                className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              >
                {modelOptions.map((o) => <option key={o} value={o}>{o}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Localidade</label>
              <input
                type="text"
                value={localidade}
                onChange={(e) => setLocalidade(e.target.value)}
                className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Regime</label>
              <select
                value={regime}
                onChange={(e) => setRegime(e.target.value)}
                className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              >
                <option value="CLT">CLT</option>
                <option value="PJ">PJ</option>
                <option value="Não informado">Não informado</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Plataforma</label>
              <input
                type="text"
                value={plataforma}
                onChange={(e) => setPlataforma(e.target.value)}
                placeholder="Gupy, Inhire, Ashby, LinkedIn..."
                className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">URL da Vaga</label>
              <input
                type="url"
                value={urlVaga}
                onChange={(e) => setUrlVaga(e.target.value)}
                placeholder="https://..."
                className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Próxima Etapa</label>
              <input
                type="text"
                value={proximaEtapa}
                onChange={(e) => setProximaEtapa(e.target.value)}
                className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Motivo de Descarte</label>
              <input
                type="text"
                value={motivoDescarte}
                onChange={(e) => setMotivoDescarte(e.target.value)}
                className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          {/* GLASSDOOR */}
          <div className="bg-[#0b0f17]/70 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                Inteligência Salarial & Glassdoor
              </span>
              {salaryHints.length > 0 && (
                <span className="text-[11px] text-slate-400">Seu critério: {salaryHints.join(' | ')}</span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">Nota Glassdoor (★)</label>
                <input
                  type="number"
                  step="0.1"
                  min={1}
                  max={5}
                  value={gdNota}
                  onChange={(e) => setGdNota(e.target.value)}
                  className="w-full bg-[#121826] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">Entidade Atual</label>
                <input
                  type="text"
                  value={gdEntidade}
                  onChange={(e) => setGdEntidade(e.target.value)}
                  className="w-full bg-[#121826] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">Status Salário</label>
                <select
                  value={gdSalStatus}
                  onChange={(e) => setGdSalStatus(e.target.value)}
                  className="w-full bg-[#121826] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="nao_informado">nao_informado</option>
                  <option value="confirmado">confirmado</option>
                  <option value="estimado">estimado</option>
                  <option value="acima_piso">acima_piso</option>
                  <option value="abaixo_piso">abaixo_piso</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">Faixa Salarial</label>
                <input
                  type="text"
                  value={gdSalFaixa}
                  onChange={(e) => setGdSalFaixa(e.target.value)}
                  placeholder="Ex.: R$ 11.000 - R$ 14.000"
                  className="w-full bg-[#121826] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">Salário Médio</label>
                <input
                  type="number"
                  step="0.01"
                  value={gdSalMedio}
                  onChange={(e) => setGdSalMedio(e.target.value)}
                  className="w-full bg-[#121826] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">Fonte Salarial</label>
                <input
                  type="text"
                  value={gdSalFonte}
                  onChange={(e) => setGdSalFonte(e.target.value)}
                  className="w-full bg-[#121826] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                />
              </div>
            </div>
          </div>

          {/* LINKEDIN 4 PERSONAS ASSISTANT */}
          <div className="bg-[#0b0f17]/70 border border-slate-800 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                  Assistente de Networking LinkedIn — 4 Personas
                </span>
                <span className={`text-[11px] font-semibold ${networkingAllowed ? 'text-emerald-400' : 'text-amber-400'}`}>
                  {networkingAllowed ? 'Liberado (pós-inscrição)' : 'Bloqueado até Inscrito'}
                </span>
              </div>
              {networkingAllowed && job && (
                <button
                  type="button"
                  disabled={aiBusy !== null}
                  onClick={handleGenerateOutreach}
                  className="inline-flex items-center gap-1.5 bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  <Sparkles className={`w-3.5 h-3.5 ${aiBusy === 'outreach' ? 'animate-spin' : ''}`} />
                  {aiBusy === 'outreach' ? 'Gerando...' : 'Gerar Convites & Follow-ups (IA)'}
                </button>
              )}
            </div>

            {!networkingAllowed && (
              <div className="text-xs px-3 py-2 rounded-lg bg-amber-500/15 border border-amber-500/35 text-amber-200">
                Regra CareerOS: o networking no LinkedIn só começa após concluir a candidatura (etapa <strong>Inscrito</strong> ou posterior).
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {personas.map((p, idx) => (
                <div key={p.role} className="bg-[#121826] border border-slate-800 rounded-lg p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">{p.role}</span>
                    <div className="flex items-center gap-1.5">
                      {empresa.trim() && (
                        <a
                          href={getLinkedInSearchUrl(p.role)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-cyan-300 hover:text-cyan-200"
                          title="Buscar persona na empresa no LinkedIn"
                        >
                          <Search className="w-3 h-3" /> Buscar
                        </a>
                      )}
                      {p.linkedin_url && (
                        <a
                          href={p.linkedin_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 text-[11px] text-indigo-300 hover:text-indigo-200"
                        >
                          Perfil <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  </div>
                  <input
                    type="text"
                    value={p.name}
                    onChange={(e) => updatePersona(idx, 'name', e.target.value)}
                    placeholder="Nome completo"
                    className="w-full bg-[#0b0f17] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={p.title}
                    onChange={(e) => updatePersona(idx, 'title', e.target.value)}
                    placeholder="Cargo no LinkedIn"
                    className="w-full bg-[#0b0f17] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-white"
                  />
                  <input
                    type="url"
                    value={p.linkedin_url}
                    onChange={(e) => updatePersona(idx, 'linkedin_url', e.target.value)}
                    placeholder="https://linkedin.com/in/..."
                    className="w-full bg-[#0b0f17] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-white"
                  />
                  <select
                    value={p.status}
                    onChange={(e) => updatePersona(idx, 'status', e.target.value)}
                    className="w-full bg-[#0b0f17] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-white"
                  >
                    {PERSONA_STATUSES.map((st) => <option key={st} value={st}>{st}</option>)}
                  </select>
                  <div className="relative">
                    <textarea
                      rows={3}
                      value={p.notes}
                      onChange={(e) => updatePersona(idx, 'notes', e.target.value)}
                      placeholder="[Convite <=280 chars] + [Follow-up pós-conexão]"
                      className="w-full bg-[#0b0f17] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-white"
                    />
                    {p.notes && (
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(p.notes)
                          onToast(`Texto copiado (${p.role})!`)
                        }}
                        className="absolute right-2 bottom-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 px-2 py-0.5 rounded text-[10px] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-2.5 h-2.5" /> Copiar
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1">Notas & Observações</label>
            <textarea
              rows={3}
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </form>

        <div className="px-5 py-3.5 border-t border-slate-800 bg-[#0b0f17]/50 flex items-center justify-between gap-2">
          {job && job.etapa !== 'Descartada / Declinada' ? (
            <button
              type="button"
              disabled={saving}
              onClick={handleDiscard}
              className="bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
            >
              Mover para Descartada
            </button>
          ) : (
            <span />
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="jobModalForm"
              disabled={saving}
              className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
            >
              {saving ? 'Salvando...' : 'Salvar no Supabase'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
