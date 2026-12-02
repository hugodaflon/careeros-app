import { useMemo, useState } from 'react'
import { callEdgeFunction } from '../lib/supabase'
import type { AtsResumeContent, JdMatchAnalysis, Job } from '../types'
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileSearch,
  GitCompare,
  Plus,
  RefreshCw,
  ShieldBan,
  Sparkles,
  Target,
} from 'lucide-react'

interface Props {
  jobs: Job[]
  draft: AtsResumeContent | null
  onApplySynonymSkill: (term: string) => void
  onVerifyPdfForTarget?: (targetLabel: string) => void
  onRefreshUsage: () => Promise<void>
  onToast: (msg: string) => void
}

function normSkill(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

export function JdMatchPanel({
  jobs,
  draft,
  onApplySynonymSkill,
  onVerifyPdfForTarget,
  onRefreshUsage,
  onToast,
}: Props) {
  const [open, setOpen] = useState(false)
  const [selectedJobId, setSelectedJobId] = useState('')
  const [jobTitle, setJobTitle] = useState('')
  const [company, setCompany] = useState('')
  const [jobDescription, setJobDescription] = useState('')
  const [analyzing, setAnalyzing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [analysis, setAnalysis] = useState<JdMatchAnalysis | null>(null)

  const activeJobs = useMemo(
    () => jobs.filter((j) => j.etapa !== 'Descartada / Declinada'),
    [jobs],
  )

  const currentSkillSet = useMemo(
    () => new Set((draft?.skills || []).map(normSkill)),
    [draft?.skills],
  )

  function handleSelectPipelineJob(jobId: string) {
    setSelectedJobId(jobId)
    const found = activeJobs.find((j) => j.id === jobId)
    if (!found) return
    setJobTitle(found.titulo || '')
    setCompany(found.empresa || '')
    if (!jobDescription.trim() && found.notas) {
      setJobDescription(found.notas)
    }
  }

  async function handleAnalyze() {
    if (jobDescription.trim().length < 40) {
      setError('Cole a descrição completa da vaga (mínimo 40 caracteres) para analisar.')
      return
    }
    setAnalyzing(true)
    setError(null)
    try {
      const res = await callEdgeFunction<{
        ok: boolean
        analysis?: JdMatchAnalysis
      }>(
        'ai-assistant',
        {
          action: 'analyze_resume_jd_match',
          job_description: jobDescription.trim(),
          job_title: jobTitle.trim() || undefined,
          company: company.trim() || undefined,
          resume_content: draft || undefined,
        },
        55_000,
      )

      if (res.analysis) {
        setAnalysis(res.analysis)
        await onRefreshUsage()
        onToast('Diagnóstico ATS da vaga concluído!')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao analisar descrição da vaga.')
    } finally {
      setAnalyzing(false)
    }
  }

  const targetPdfLabel = [company.trim(), jobTitle.trim()].filter(Boolean).join(' ')

  return (
    <section className="bg-[#121826] border border-indigo-500/30 rounded-2xl overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-4 py-3.5 flex flex-wrap items-center justify-between gap-2 text-left hover:bg-indigo-500/5 transition cursor-pointer"
      >
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-indigo-500/15 border border-indigo-500/35 text-indigo-300 flex items-center justify-center shrink-0">
            <Target className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
              Diagnóstico ATS por Descrição da Vaga (JD)
              {analysis && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-500/40 text-indigo-200">
                  Cobertura {analysis.coverage_score}%
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              Cole a descrição de uma vaga específica para ver o que casa direto, o que casa por sinônimo (aprovável) e o que falta — sem injetar termos que você não tem.
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-300">
          {open ? 'Ocultar' : 'Comparar com vaga'}
          {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </span>
      </button>

      {open && (
        <div className="px-4 pb-4 pt-3 border-t border-slate-800 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {activeJobs.length > 0 && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                  Puxar do Pipeline (opcional)
                </label>
                <select
                  value={selectedJobId}
                  onChange={(e) => handleSelectPipelineJob(e.target.value)}
                  className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                >
                  <option value="">Selecionar vaga ativa...</option>
                  {activeJobs.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.empresa} — {j.titulo}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                Cargo da vaga (opcional)
              </label>
              <input
                type="text"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="Ex.: Especialista de Parcerias"
                className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                Empresa (opcional)
              </label>
              <input
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Ex.: Empresa X"
                className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-[11px] font-semibold text-slate-400">
                Descrição completa da vaga (JD)
              </label>
              <span className="text-[10px] text-slate-500">
                Comparado contra: {draft ? 'Currículo aberto no editor + Perfil' : 'Seu Perfil base'}
              </span>
            </div>
            <textarea
              rows={5}
              value={jobDescription}
              onChange={(e) => setJobDescription(e.target.value)}
              placeholder="Cole aqui responsabilidades, requisitos obrigatórios, desejáveis e ferramentas da vaga..."
              className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white leading-relaxed focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={analyzing || jobDescription.trim().length < 40}
              onClick={handleAnalyze}
              className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
            >
              {analyzing ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              {analyzing ? 'Analisando aderência ATS...' : 'Analisar aderência ATS (sem inventar)'}
            </button>

            {draft && targetPdfLabel && onVerifyPdfForTarget && analysis && (
              <button
                type="button"
                onClick={() => onVerifyPdfForTarget(targetPdfLabel)}
                className="inline-flex items-center gap-1.5 bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-200 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer"
              >
                <FileSearch className="w-3.5 h-3.5" />
                Verificar & Exportar PDF para {company.trim() || jobTitle.trim()}
              </button>
            )}
          </div>

          {error && (
            <div className="text-xs px-3.5 py-2.5 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-200">
              {error}
            </div>
          )}

          {analysis && (
            <div className="space-y-4 pt-2 border-t border-slate-800">
              <div className="bg-[#0b0f17] border border-slate-800 rounded-xl p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-white">
                    Cobertura ATS verificada: <span className="text-indigo-300">{analysis.coverage_score}%</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                    <span className="text-emerald-300">
                      {analysis.direct_matches.length} direto(s)
                    </span>
                    <span className="text-slate-600">•</span>
                    <span className="text-amber-300">
                      {analysis.synonym_matches.length} por sinônimo
                    </span>
                    <span className="text-slate-600">•</span>
                    <span className="text-rose-300">
                      {analysis.missing_gaps.length} lacuna(s)
                    </span>
                  </div>
                </div>
                <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all ${
                      analysis.coverage_score >= 70
                        ? 'bg-emerald-500'
                        : analysis.coverage_score >= 45
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                    }`}
                    style={{ width: `${Math.min(100, Math.max(4, analysis.coverage_score))}%` }}
                  />
                </div>
                {analysis.summary && (
                  <p className="text-xs text-slate-300 leading-relaxed">{analysis.summary}</p>
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                <div className="bg-emerald-500/5 border border-emerald-500/30 rounded-xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Casa direto ({analysis.direct_matches.length})
                    </h4>
                  </div>
                  {analysis.direct_matches.length === 0 ? (
                    <p className="text-[11px] text-slate-500">Nenhum termo literal direto identificado.</p>
                  ) : (
                    <div className="space-y-2">
                      {analysis.direct_matches.map((m, idx) => (
                        <div
                          key={idx}
                          className="bg-[#0b0f17]/80 border border-emerald-500/20 rounded-lg p-2.5 space-y-1"
                        >
                          <div className="text-xs font-semibold text-emerald-100">{m.term}</div>
                          {m.evidence && (
                            <p className="text-[11px] text-slate-400 leading-snug">
                              Evidência: "{m.evidence}"
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bg-amber-500/5 border border-amber-500/30 rounded-xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                      <GitCompare className="w-3.5 h-3.5" /> Casa por sinônimo ({analysis.synonym_matches.length})
                    </h4>
                  </div>
                  <p className="text-[10px] text-amber-200/75">
                    Você já tem essa experiência com outro termo. Só adicionamos ao currículo se você aprovar.
                  </p>
                  {analysis.synonym_matches.length === 0 ? (
                    <p className="text-[11px] text-slate-500">Nenhuma equivalência por sinônimo sugerida.</p>
                  ) : (
                    <div className="space-y-2">
                      {analysis.synonym_matches.map((s, idx) => {
                        const alreadyInSkills = currentSkillSet.has(normSkill(s.jd_term))
                        return (
                          <div
                            key={idx}
                            className="bg-[#0b0f17]/80 border border-amber-500/25 rounded-lg p-2.5 space-y-1.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="text-xs font-semibold text-amber-100">{s.jd_term}</div>
                              {draft && (
                                <button
                                  type="button"
                                  disabled={alreadyInSkills}
                                  onClick={() => onApplySynonymSkill(s.jd_term)}
                                  className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold transition ${
                                    alreadyInSkills
                                      ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 cursor-default'
                                      : 'bg-amber-500/20 hover:bg-amber-500/35 border border-amber-500/40 text-amber-100 cursor-pointer'
                                  }`}
                                  title="Adicionar este termo equivalente nas Competências do currículo atual"
                                >
                                  {alreadyInSkills ? (
                                    <>
                                      <Check className="w-2.5 h-2.5" /> Nas skills
                                    </>
                                  ) : (
                                    <>
                                      <Plus className="w-2.5 h-2.5" /> Aprovar skill
                                    </>
                                  )}
                                </button>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-300">
                              No seu histórico: <span className="text-indigo-200 font-medium">{s.candidate_term}</span>
                            </div>
                            {s.evidence && (
                              <p className="text-[11px] text-slate-400 leading-snug">
                                Evidência: "{s.evidence}"
                              </p>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>

                <div className="bg-rose-500/5 border border-rose-500/30 rounded-xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-rose-300 flex items-center gap-1.5">
                      <ShieldBan className="w-3.5 h-3.5" /> Falta — Lacunas reais ({analysis.missing_gaps.length})
                    </h4>
                  </div>
                  <p className="text-[10px] text-rose-200/75">
                    Requisitos ausentes do seu histórico. Nunca são inseridos no currículo.
                  </p>
                  {analysis.missing_gaps.length === 0 ? (
                    <p className="text-[11px] text-slate-500">Nenhuma lacuna relevante detectada nesta vaga.</p>
                  ) : (
                    <div className="space-y-2">
                      {analysis.missing_gaps.map((g, idx) => (
                        <div
                          key={idx}
                          className="bg-[#0b0f17]/80 border border-rose-500/20 rounded-lg p-2.5 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-rose-100">{g.term}</span>
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded font-semibold shrink-0 ${
                                g.importance === 'obrigatorio'
                                  ? 'bg-rose-500/20 text-rose-200 border border-rose-500/40'
                                  : 'bg-slate-800 text-slate-300 border border-slate-700'
                              }`}
                            >
                              {g.importance === 'obrigatorio' ? 'Obrigatório' : 'Desejável'}
                            </span>
                          </div>
                          {g.note && (
                            <p className="text-[11px] text-slate-400 leading-snug flex items-start gap-1">
                              <AlertCircle className="w-3 h-3 text-rose-400 shrink-0 mt-0.5" />
                              <span>{g.note}</span>
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
