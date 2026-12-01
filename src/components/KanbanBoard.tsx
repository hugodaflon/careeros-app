import { useState } from 'react'
import {
  MODEL_OPTIONS,
  NETWORKING_ALLOWED_STAGES,
  STAGES,
  formatCompactSalary,
  normalizePersonas,
  type Job,
  type StageKey,
  type UserProfile,
} from '../types'
import { ExternalLink, Plus, Radar, RefreshCw, Search } from 'lucide-react'

interface Props {
  jobs: Job[]
  profile: UserProfile | null
  sweeping: boolean
  onOpenModal: (job: Job | null) => void
  onMoveStage: (job: Job, targetStage: StageKey) => Promise<void>
  onInlineNextStep: (job: Job, value: string) => Promise<void>
  onRunSweep: () => Promise<void>
  onRefresh: () => Promise<void>
}

export function KanbanBoard({
  jobs,
  profile,
  sweeping,
  onOpenModal,
  onMoveStage,
  onInlineNextStep,
  onRunSweep,
  onRefresh,
}: Props) {
  const [search, setSearch] = useState('')
  const [eixoFilter, setEixoFilter] = useState('')
  const [modeloFilter, setModeloFilter] = useState('')
  const [draggedId, setDraggedId] = useState<string | null>(null)
  const [dragOverStage, setDragOverStage] = useState<StageKey | null>(null)
  const [savingInlineId, setSavingInlineId] = useState<string | null>(null)
  const [savedInlineId, setSavedInlineId] = useState<string | null>(null)

  const allEixos = Array.from(
    new Set([...(profile?.eixos_alvo || []), ...jobs.map((j) => j.eixo).filter(Boolean) as string[]]),
  )
  const allModels = Array.from(
    new Set([...(profile?.modelos_aceitos || []), ...MODEL_OPTIONS, ...jobs.map((j) => j.modelo).filter(Boolean) as string[]]),
  )

  const filtered = jobs.filter((j) => {
    if (eixoFilter && j.eixo !== eixoFilter) return false
    if (modeloFilter && j.modelo !== modeloFilter) return false
    if (search.trim()) {
      const q = search.trim().toLowerCase()
      const hay = `${j.empresa} ${j.titulo} ${j.proxima_etapa || ''} ${j.plataforma || ''} ${j.localidade || ''}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })

  const count = (stage: StageKey) => filtered.filter((j) => j.etapa === stage).length
  const activeCount = filtered.filter((j) => j.etapa !== 'Descartada / Declinada').length

  const kpis = [
    { label: 'Ativas', val: activeCount },
    { label: 'Mapeadas', val: count('Mapeada') },
    { label: 'Inscritas', val: count('Inscrito') },
    { label: 'Networking', val: count('Abordagem / Networking') },
    { label: 'Entrevistas', val: count('Entrevista / Processo') },
    { label: 'Ofertas', val: count('Oferta / Finalista') },
  ]

  return (
    <div className="px-4 sm:px-5 py-4 space-y-4">
      {/* KPIs & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {kpis.map((k) => (
            <div
              key={k.label}
              className="bg-[#121826] border border-slate-800 rounded-xl px-3 py-2 min-w-[96px]"
            >
              <span className="block text-[11px] text-slate-400">{k.label}</span>
              <span className="text-base font-bold text-white">{k.val}</span>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar empresa ou vaga..."
              className="w-48 sm:w-56 bg-[#121826] border border-slate-800 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <select
            value={eixoFilter}
            onChange={(e) => setEixoFilter(e.target.value)}
            className="bg-[#121826] border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none max-w-[190px]"
          >
            <option value="">Todos os eixos</option>
            {allEixos.map((e) => <option key={e} value={e}>{e}</option>)}
          </select>

          <select
            value={modeloFilter}
            onChange={(e) => setModeloFilter(e.target.value)}
            className="bg-[#121826] border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
          >
            <option value="">Todos os modelos</option>
            {allModels.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>

          <button
            type="button"
            disabled={sweeping}
            onClick={onRunSweep}
            className="inline-flex items-center gap-1.5 bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/40 text-indigo-200 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
          >
            <Radar className={`w-3.5 h-3.5 ${sweeping ? 'animate-spin' : ''}`} />
            {sweeping ? 'Varrendo...' : 'Varredura Agora'}
          </button>

          <button
            type="button"
            onClick={onRefresh}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 cursor-pointer"
            title="Recarregar vagas"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onOpenModal(null)}
            className="inline-flex items-center gap-1 bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Nova Vaga
          </button>
        </div>
      </div>

      {/* 7-Stage Kanban */}
      <div className="overflow-x-auto pb-4">
        <div className="grid grid-cols-7 gap-3 min-w-[2020px] items-start">
          {STAGES.map((stage) => {
            const colJobs = filtered.filter((j) => j.etapa === stage.key)
            const isOver = dragOverStage === stage.key

            return (
              <section
                key={stage.key}
                onDragOver={(e) => {
                  e.preventDefault()
                  setDragOverStage(stage.key)
                }}
                onDragLeave={() => setDragOverStage(null)}
                onDrop={async (e) => {
                  e.preventDefault()
                  setDragOverStage(null)
                  const id = e.dataTransfer.getData('text/plain') || draggedId
                  setDraggedId(null)
                  if (!id) return
                  const job = jobs.find((j) => j.id === id)
                  if (!job || job.etapa === stage.key) return
                  await onMoveStage(job, stage.key)
                }}
                className={`bg-[#121826]/90 border rounded-xl flex flex-col max-h-[calc(100vh-205px)] transition ${
                  isOver ? 'border-indigo-500 bg-indigo-500/10' : 'border-slate-800'
                }`}
              >
                <div className="px-3 py-2.5 border-b border-slate-800 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: stage.color }} />
                    <h2 className="text-xs font-bold text-slate-100 truncate" title={stage.key}>
                      {stage.key}
                    </h2>
                  </div>
                  <span className="text-[11px] font-bold text-slate-400 bg-[#0b0f17] border border-slate-800 px-2 py-0.5 rounded-full">
                    {colJobs.length}
                  </span>
                </div>

                <div className="p-2.5 space-y-2.5 overflow-y-auto min-h-[120px]">
                  {colJobs.length === 0 ? (
                    <div className="text-xs text-slate-600 text-center py-6 border border-dashed border-slate-800 rounded-lg">
                      Nenhuma vaga
                    </div>
                  ) : (
                    colJobs.map((job) => {
                      const sal = formatCompactSalary(job)
                      const contacted = normalizePersonas(job.personas).filter(
                        (p) => p.status && p.status !== 'Não contatado',
                      ).length

                      return (
                        <article
                          key={job.id}
                          draggable
                          onDragStart={(e) => {
                            if ((e.target as HTMLElement).tagName === 'INPUT') {
                              e.preventDefault()
                              return
                            }
                            setDraggedId(job.id)
                            e.dataTransfer.effectAllowed = 'move'
                            e.dataTransfer.setData('text/plain', job.id)
                          }}
                          onDragEnd={() => {
                            setDraggedId(null)
                            setDragOverStage(null)
                          }}
                          className={`bg-[#192234] border border-slate-800 hover:border-slate-600 rounded-xl p-3 space-y-2 cursor-grab transition ${
                            draggedId === job.id ? 'opacity-40' : ''
                          }`}
                        >
                          <div>
                            <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-300">
                              {job.empresa}
                            </div>
                            <button
                              type="button"
                              onClick={() => onOpenModal(job)}
                              className="text-left text-[13px] font-semibold text-white hover:text-indigo-300 transition mt-0.5 cursor-pointer"
                            >
                              {job.titulo}
                            </button>
                          </div>

                          <div className="flex flex-wrap gap-1">
                            <span
                              title="Faixa salarial (edite no modal)"
                              className={`text-[10.5px] font-semibold px-1.5 py-0.5 rounded border tabular-nums ${
                                sal.tone === 'ok'
                                  ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                                  : sal.tone === 'warn'
                                    ? 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                                    : 'bg-slate-800 border-slate-700 text-slate-400'
                              }`}
                            >
                              {sal.text}
                            </span>
                            {job.fit_analysis && typeof job.fit_analysis.score === 'number' && (
                              <span
                                title={job.fit_analysis.resumo || 'Análise de Fit com IA'}
                                className={`text-[10.5px] font-bold px-1.5 py-0.5 rounded border tabular-nums ${
                                  job.fit_analysis.score >= 80
                                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                                    : job.fit_analysis.score >= 60
                                      ? 'bg-indigo-500/15 border-indigo-500/40 text-indigo-200'
                                      : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                                }`}
                              >
                                Fit {job.fit_analysis.score}%
                              </span>
                            )}
                            {job.glassdoor_nota !== null && job.glassdoor_nota !== undefined && (
                              <span className="text-[10.5px] font-semibold px-1.5 py-0.5 rounded border bg-cyan-500/10 border-cyan-500/30 text-cyan-300">
                                ★ {Number(job.glassdoor_nota).toFixed(1)}
                              </span>
                            )}
                            {job.modelo && (
                              <span className="text-[10.5px] font-medium px-1.5 py-0.5 rounded border bg-[#0b0f17] border-slate-800 text-slate-400">
                                {job.modelo}
                              </span>
                            )}
                            {NETWORKING_ALLOWED_STAGES.has(job.etapa) && (
                              <span className="text-[10.5px] font-semibold px-1.5 py-0.5 rounded border bg-violet-500/15 border-violet-500/35 text-violet-300">
                                Net {contacted}/4
                              </span>
                            )}
                          </div>

                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider font-semibold text-slate-500">
                              <span>Próxima etapa</span>
                              {savingInlineId === job.id && <span className="text-indigo-300">Salvando...</span>}
                              {savedInlineId === job.id && <span className="text-emerald-400">Salvo ✓</span>}
                            </div>
                            <input
                              type="text"
                              defaultValue={job.proxima_etapa || ''}
                              key={`${job.id}-${job.proxima_etapa || ''}`}
                              placeholder="Definir próxima etapa..."
                              onBlur={async (e) => {
                                const val = e.target.value.trim()
                                if (val === (job.proxima_etapa || '').trim()) return
                                setSavingInlineId(job.id)
                                await onInlineNextStep(job, val)
                                setSavingInlineId(null)
                                setSavedInlineId(job.id)
                                setTimeout(() => setSavedInlineId((curr) => (curr === job.id ? null : curr)), 1500)
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
                              }}
                              className="w-full bg-[#0b0f17]/70 hover:border-slate-700 focus:border-indigo-500 border border-transparent rounded-md px-2 py-1 text-xs text-slate-100 focus:outline-none"
                            />
                          </div>

                          <div className="flex items-center justify-between pt-1.5 border-t border-slate-800 text-[10.5px] text-slate-500">
                            <span>Atualizado: {job.verificada_em || '—'}</span>
                            <div className="flex items-center gap-2">
                              {job.url_vaga && (
                                <a
                                  href={job.url_vaga}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-slate-400 hover:text-white inline-flex items-center gap-0.5 font-semibold"
                                >
                                  Link <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              )}
                              <button
                                type="button"
                                onClick={() => onOpenModal(job)}
                                className="text-indigo-300 hover:text-indigo-200 font-semibold cursor-pointer"
                              >
                                Detalhes
                              </button>
                            </div>
                          </div>
                        </article>
                      )
                    })
                  )}
                </div>
              </section>
            )
          })}
        </div>
      </div>
    </div>
  )
}
