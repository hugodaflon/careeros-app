import { useEffect, useMemo, useState } from 'react'
import { callEdgeFunction, supabase } from '../lib/supabase'
import {
  exportAtsResumeDocx,
  formatAtsResumePlainText,
  getAtsSectionLabels,
  getContactParts,
  triggerBlobDownload,
} from '../lib/atsExport'
import {
  buildAndVerifyAtsPdf,
  type AtsPdfVerificationResult,
} from '../lib/atsPdfVerifier'
import {
  formatPhoneBRInput,
  formatPhoneDisplay,
  normalizeLinkedInUrl,
} from '../lib/profileFormatters'
import type {
  AtsCertificationItem,
  AtsCustomSection,
  AtsEducationItem,
  AtsExperienceItem,
  AtsOmittedItem,
  AtsResumeContent,
  AtsResumeRecord,
  Job,
  ResumeGenerationMode,
  ResumeLanguage,
  UserProfile,
} from '../types'
import { JdMatchPanel } from './JdMatchPanel'
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Edit3,
  Eye,
  FileSearch,
  FileSpreadsheet,
  FileText,
  Info,
  Languages,
  Layers,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react'

interface Props {
  userId: string
  userEmail: string
  profile: UserProfile
  resumes: AtsResumeRecord[]
  jobs: Job[]
  onResumeSaved: (record: AtsResumeRecord) => void
  onResumeDeleted: (id: string) => void
  onGoToProfile: () => void
  onRefreshUsage: () => Promise<void>
  onToast: (msg: string) => void
}

function createDraftFromProfile(
  profile: UserProfile,
  userEmail: string,
  eixo: string,
): AtsResumeContent {
  const langs = profile.idiomas
    ? profile.idiomas
        .split(/[|;,\n]/)
        .map((s) => s.trim())
        .filter(Boolean)
    : []

  return {
    full_name: profile.nome_completo || '',
    headline: eixo,
    contact: {
      email: userEmail || '',
      phone: formatPhoneDisplay(profile.telefone),
      location: profile.localizacao || '',
      linkedin: normalizeLinkedInUrl(profile.linkedin_url),
      portfolio: profile.portfolio_url || '',
    },
    summary: '',
    skills: [],
    experiences: [
      {
        role: '',
        company: '',
        period: '',
        location: '',
        bullets: [''],
      },
    ],
    education: profile.formacao_academica
      ? [
          {
            degree: profile.formacao_academica,
            institution: '',
            period: '',
            details: '',
          },
        ]
      : [],
    certifications: [],
    custom_sections: [],
    languages: langs,
    omitted_items: [],
    ats_notes: [],
    generation_mode: 'preserve',
    integrity_report: null,
  }
}

function normalizeDraft(
  raw: AtsResumeContent | null | undefined,
  profile: UserProfile,
  userEmail: string,
  eixo: string,
): AtsResumeContent {
  if (!raw) return createDraftFromProfile(profile, userEmail, eixo)
  return {
    full_name: raw.full_name ?? profile.nome_completo ?? '',
    headline: raw.headline ?? eixo,
    contact: {
      email: raw.contact?.email ?? userEmail ?? '',
      phone: formatPhoneDisplay(raw.contact?.phone ?? profile.telefone ?? ''),
      location: raw.contact?.location ?? profile.localizacao ?? '',
      linkedin: normalizeLinkedInUrl(raw.contact?.linkedin ?? profile.linkedin_url ?? ''),
      portfolio: raw.contact?.portfolio ?? profile.portfolio_url ?? '',
    },
    summary: raw.summary ?? '',
    skills: Array.isArray(raw.skills) ? raw.skills : [],
    experiences: Array.isArray(raw.experiences)
      ? raw.experiences.map((e) => ({
          role: e.role || '',
          company: e.company || '',
          period: e.period || '',
          location: e.location || '',
          bullets: Array.isArray(e.bullets) ? e.bullets : [],
        }))
      : [],
    education: Array.isArray(raw.education)
      ? raw.education.map((ed) => ({
          degree: ed.degree || '',
          institution: ed.institution || '',
          period: ed.period || '',
          details: ed.details || '',
        }))
      : [],
    certifications: Array.isArray(raw.certifications)
      ? raw.certifications.map((c) => ({
          name: c.name || '',
          issuer: c.issuer || '',
          period: c.period || '',
          details: c.details || '',
        }))
      : [],
    custom_sections: Array.isArray(raw.custom_sections)
      ? raw.custom_sections.map((s) => ({
          title: s.title || '',
          items: Array.isArray(s.items) ? s.items : [],
        }))
      : [],
    languages: Array.isArray(raw.languages) ? raw.languages : [],
    omitted_items: Array.isArray(raw.omitted_items)
      ? raw.omitted_items.map((o) => ({
          role: o.role || '',
          company: o.company || '',
          text: o.text || '',
          reason: o.reason || '',
        }))
      : [],
    ats_notes: Array.isArray(raw.ats_notes) ? raw.ats_notes : [],
    generation_mode: raw.generation_mode === 'light_ats' ? 'light_ats' : 'preserve',
    integrity_report: raw.integrity_report || null,
  }
}

export function ResumesView({
  userId,
  userEmail,
  profile,
  resumes,
  jobs,
  onResumeSaved,
  onResumeDeleted,
  onGoToProfile,
  onRefreshUsage,
  onToast,
}: Props) {
  const allTracks = useMemo(() => {
    const fromProfile = profile.eixos_alvo || []
    const fromSaved = resumes.map((r) => r.eixo).filter(Boolean)
    return Array.from(new Set([...fromProfile, ...fromSaved]))
  }, [profile.eixos_alvo, resumes])

  const [selectedEixo, setSelectedEixo] = useState<string>(allTracks[0] || '')
  const [idioma, setIdioma] = useState<ResumeLanguage>('pt-BR')
  const [generationMode, setGenerationMode] = useState<ResumeGenerationMode>('preserve')
  const [extraKeywords, setExtraKeywords] = useState('')
  const [draft, setDraft] = useState<AtsResumeContent | null>(null)
  const [isDirty, setIsDirty] = useState(false)
  const [viewMode, setViewMode] = useState<'split' | 'edit' | 'preview'>('split')
  const [showOmitted, setShowOmitted] = useState(true)

  const [skillInput, setSkillInput] = useState('')
  const [langInput, setLangInput] = useState('')
  const [generating, setGenerating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [exporting, setExporting] = useState<'pdf' | 'docx' | null>(null)
  const [error, setError] = useState<string | null>(null)

  const [pdfCheckResult, setPdfCheckResult] = useState<AtsPdfVerificationResult | null>(null)
  const [showExtractedPdfText, setShowExtractedPdfText] = useState(false)

  useEffect(() => {
    if (!selectedEixo && allTracks.length > 0) {
      setSelectedEixo(allTracks[0])
    } else if (selectedEixo && !allTracks.includes(selectedEixo) && allTracks.length > 0) {
      setSelectedEixo(allTracks[0])
    }
  }, [allTracks, selectedEixo])

  const currentRecord = useMemo(
    () => resumes.find((r) => r.eixo === selectedEixo && r.idioma === idioma) || null,
    [resumes, selectedEixo, idioma],
  )

  useEffect(() => {
    setError(null)
    if (currentRecord) {
      const normalized = normalizeDraft(currentRecord.conteudo, profile, userEmail, selectedEixo)
      setDraft(normalized)
      setGenerationMode(normalized.generation_mode || 'preserve')
      setExtraKeywords(currentRecord.palavras_chave_extras || '')
      setIsDirty(false)
    } else {
      setDraft(null)
      setExtraKeywords('')
      setIsDirty(false)
    }
  }, [currentRecord, selectedEixo, idioma, profile, userEmail])

  function updateDraft(updater: (prev: AtsResumeContent) => AtsResumeContent) {
    setDraft((prev) => {
      if (!prev) return prev
      return updater(prev)
    })
    setIsDirty(true)
  }

  async function handleGenerateAi() {
    if (!selectedEixo) return
    setGenerating(true)
    setError(null)
    try {
      const res = await callEdgeFunction<{
        ok: boolean
        model?: string
        resume?: AtsResumeRecord
      }>(
        'ai-assistant',
        {
          action: 'generate_ats_resume',
          eixo: selectedEixo,
          idioma,
          generation_mode: generationMode,
          palavras_chave_extras: extraKeywords.trim() || undefined,
        },
        70_000,
      )

      if (res.resume) {
        onResumeSaved(res.resume)
        setDraft(normalizeDraft(res.resume.conteudo, profile, userEmail, selectedEixo))
        setIsDirty(false)
        await onRefreshUsage()
        onToast(
          `Currículo ATS (${idioma === 'en' ? 'EN' : 'PT-BR'}) gerado e auditado para "${selectedEixo}"!`,
        )
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar currículo ATS.')
    } finally {
      setGenerating(false)
    }
  }

  function handleStartManual() {
    if (!selectedEixo) return
    setDraft(createDraftFromProfile(profile, userEmail, selectedEixo))
    setIsDirty(true)
    setError(null)
  }

  async function handleSaveDraft() {
    if (!draft || !selectedEixo) return
    setSaving(true)
    setError(null)
    try {
      const nowIso = new Date().toISOString()
      const cleaned: AtsResumeContent = {
        ...draft,
        skills: draft.skills.map((s) => s.trim()).filter(Boolean),
        languages: draft.languages.map((l) => l.trim()).filter(Boolean),
        experiences: draft.experiences.map((exp) => ({
          ...exp,
          bullets: exp.bullets.map((b) => b.trim()).filter(Boolean),
        })),
        certifications: (draft.certifications || []).filter(
          (c) => c.name.trim() || c.issuer?.trim(),
        ),
        custom_sections: (draft.custom_sections || [])
          .map((sec) => ({
            title: sec.title.trim(),
            items: (sec.items || []).map((it) => it.trim()).filter(Boolean),
          }))
          .filter((sec) => sec.title && sec.items.length > 0),
        omitted_items: draft.omitted_items || [],
        generation_mode: generationMode,
      }

      const { data, error: dbErr } = await supabase
        .from('curriculos_ats')
        .upsert(
          {
            user_id: userId,
            eixo: selectedEixo,
            idioma,
            conteudo: cleaned,
            palavras_chave_extras: extraKeywords.trim() || null,
            model: currentRecord?.model || 'manual',
            generated_at: currentRecord?.generated_at || nowIso,
            updated_at: nowIso,
          },
          { onConflict: 'user_id,eixo,idioma' },
        )
        .select()
        .single()

      if (dbErr) throw dbErr
      onResumeSaved(data as AtsResumeRecord)
      setDraft(normalizeDraft((data as AtsResumeRecord).conteudo, profile, userEmail, selectedEixo))
      setIsDirty(false)
      onToast('Currículo ATS salvo no Supabase!')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar currículo.')
    } finally {
      setSaving(false)
    }
  }

  async function handleDeleteCurrent() {
    if (!currentRecord) return
    const ok = confirm(
      `Excluir o currículo ATS (${idioma === 'en' ? 'EN' : 'PT-BR'}) da trilha "${selectedEixo}"?`,
    )
    if (!ok) return
    const { error: dbErr } = await supabase
      .from('curriculos_ats')
      .delete()
      .eq('id', currentRecord.id)
      .eq('user_id', userId)
    if (dbErr) {
      setError('Erro ao excluir: ' + dbErr.message)
      return
    }
    onResumeDeleted(currentRecord.id)
    setDraft(null)
    setIsDirty(false)
    onToast('Currículo excluído.')
  }

  function handleSyncProfileContact() {
    if (!draft) return
    updateDraft((prev) => ({
      ...prev,
      full_name: profile.nome_completo || prev.full_name,
      contact: {
        email: userEmail || prev.contact.email,
        phone: formatPhoneDisplay(profile.telefone) || prev.contact.phone,
        location: profile.localizacao || prev.contact.location,
        linkedin: normalizeLinkedInUrl(profile.linkedin_url) || prev.contact.linkedin,
        portfolio: profile.portfolio_url || prev.contact.portfolio,
      },
    }))
    onToast('Cabeçalho sincronizado com os contatos do seu Perfil!')
  }

  async function handleRunPdfPrecheck(customTargetLabel?: string) {
    if (!draft) return
    setExporting('pdf')
    setError(null)
    try {
      const targetName = customTargetLabel?.trim() || selectedEixo
      const result = await buildAndVerifyAtsPdf(draft, targetName, idioma)
      setPdfCheckResult(result)
      setShowExtractedPdfText(!result.passed)
    } catch (err) {
      setError(
        err instanceof Error
          ? `Erro ao verificar PDF ATS: ${err.message}`
          : 'Erro ao gerar/verificar PDF.',
      )
    } finally {
      setExporting(null)
    }
  }

  function handleApplySynonymSkill(term: string) {
    const clean = term.trim()
    if (!clean || !draft) return
    const exists = draft.skills.some((s) => s.trim().toLowerCase() === clean.toLowerCase())
    if (exists) return
    updateDraft((prev) => ({
      ...prev,
      skills: [...prev.skills, clean],
    }))
    onToast(`"${clean}" adicionado em Competências!`)
  }

  function handleConfirmVerifiedPdfDownload() {
    if (!pdfCheckResult) return
    triggerBlobDownload(pdfCheckResult.pdf.blob, pdfCheckResult.pdf.filename)
    onToast(`PDF ATS verificado e baixado: ${pdfCheckResult.pdf.filename}`)
    setPdfCheckResult(null)
  }

  async function handleExportDocx() {
    if (!draft) return
    setExporting('docx')
    try {
      const filename = await exportAtsResumeDocx(draft, selectedEixo, idioma)
      onToast(`DOCX ATS exportado: ${filename}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao exportar DOCX.')
    } finally {
      setExporting(null)
    }
  }

  async function handleCopyText() {
    if (!draft) return
    const txt = formatAtsResumePlainText(draft, idioma)
    await navigator.clipboard.writeText(txt)
    onToast('Currículo em texto puro copiado!')
  }

  function addSkillsFromInput() {
    const items = skillInput
      .split(/[,;|\n]/)
      .map((s) => s.trim())
      .filter(Boolean)
    if (!items.length || !draft) return
    updateDraft((prev) => ({
      ...prev,
      skills: Array.from(new Set([...prev.skills, ...items])),
    }))
    setSkillInput('')
  }

  function addLangFromInput() {
    const val = langInput.trim()
    if (!val || !draft) return
    updateDraft((prev) => ({
      ...prev,
      languages: prev.languages.includes(val) ? prev.languages : [...prev.languages, val],
    }))
    setLangInput('')
  }

  function updateExperience(idx: number, patch: Partial<AtsExperienceItem>) {
    updateDraft((prev) => ({
      ...prev,
      experiences: prev.experiences.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    }))
  }

  function moveExperience(idx: number, dir: -1 | 1) {
    updateDraft((prev) => {
      const target = idx + dir
      if (target < 0 || target >= prev.experiences.length) return prev
      const copy = [...prev.experiences]
      const [moved] = copy.splice(idx, 1)
      copy.splice(target, 0, moved)
      return { ...prev, experiences: copy }
    })
  }

  function updateEducation(idx: number, patch: Partial<AtsEducationItem>) {
    updateDraft((prev) => ({
      ...prev,
      education: prev.education.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    }))
  }

  function updateCertification(idx: number, patch: Partial<AtsCertificationItem>) {
    updateDraft((prev) => ({
      ...prev,
      certifications: (prev.certifications || []).map((item, i) =>
        i === idx ? { ...item, ...patch } : item,
      ),
    }))
  }

  function updateCustomSection(idx: number, patch: Partial<AtsCustomSection>) {
    updateDraft((prev) => ({
      ...prev,
      custom_sections: (prev.custom_sections || []).map((sec, i) =>
        i === idx ? { ...sec, ...patch } : sec,
      ),
    }))
  }

  function handleRestoreOmittedItem(item: AtsOmittedItem, omittedIdx: number) {
    if (!draft) return
    const norm = (s?: string) => (s || '').trim().toLowerCase()
    const targetExpIdx = draft.experiences.findIndex(
      (exp) =>
        (item.company && norm(exp.company).includes(norm(item.company))) ||
        (item.role && norm(exp.role).includes(norm(item.role))),
    )

    updateDraft((prev) => {
      const nextOmitted = (prev.omitted_items || []).filter((_, i) => i !== omittedIdx)
      if (prev.experiences.length === 0) {
        return {
          ...prev,
          experiences: [
            {
              role: item.role || 'Experiência',
              company: item.company || '',
              period: '',
              location: '',
              bullets: [item.text],
            },
          ],
          omitted_items: nextOmitted,
        }
      }
      const idx = targetExpIdx >= 0 ? targetExpIdx : 0
      return {
        ...prev,
        experiences: prev.experiences.map((exp, i) =>
          i === idx ? { ...exp, bullets: [...exp.bullets.filter(Boolean), item.text] } : exp,
        ),
        omitted_items: nextOmitted,
      }
    })
    onToast('Item reinserido na experiência!')
  }

  const missingContactHint = !profile.telefone && !profile.linkedin_url
  const labels = getAtsSectionLabels(idioma)
  const report = draft?.integrity_report || null
  const omittedItems = draft?.omitted_items || []
  const certifications = draft?.certifications || []
  const customSections = draft?.custom_sections || []

  if (allTracks.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
        <div className="bg-[#121826] border border-slate-800 rounded-2xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 flex items-center justify-center mx-auto">
            <FileText className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-bold text-white">Nenhuma trilha definida ainda</h1>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Adicione suas trilhas-alvo (eixos) em Meu Perfil para gerar currículos ATS personalizados para cada uma delas.
          </p>
          <button
            type="button"
            onClick={onGoToProfile}
            className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
          >
            Configurar trilhas no Perfil
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-white flex items-center gap-2">
            <FileText className="w-5 h-5 text-indigo-400" />
            Currículos ATS por Trilha
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
            Estruture seu histórico real com auditoria factual, sem fundir bullets e com parse real do PDF antes de baixar.
          </p>
        </div>

        {missingContactHint && (
          <button
            type="button"
            onClick={onGoToProfile}
            className="inline-flex items-center gap-1.5 text-xs font-semibold bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/35 text-amber-200 px-3 py-1.5 rounded-lg cursor-pointer"
          >
            <Info className="w-3.5 h-3.5" />
            Adicionar Telefone / LinkedIn no Perfil
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {allTracks.map((eixo) => {
          const active = eixo === selectedEixo
          const hasPt = resumes.some((r) => r.eixo === eixo && r.idioma === 'pt-BR')
          const hasEn = resumes.some((r) => r.eixo === eixo && r.idioma === 'en')
          const isProfileTrack = (profile.eixos_alvo || []).includes(eixo)

          return (
            <button
              key={eixo}
              type="button"
              onClick={() => setSelectedEixo(eixo)}
              className={`text-left p-3.5 rounded-xl border transition cursor-pointer flex flex-col justify-between gap-2 ${
                active
                  ? 'bg-indigo-500/15 border-indigo-500 shadow-lg shadow-indigo-950/30'
                  : 'bg-[#121826] border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className={`text-sm font-bold leading-snug ${active ? 'text-white' : 'text-slate-200'}`}>
                  {eixo}
                </span>
                {!isProfileTrack && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 shrink-0">
                    Legada
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 text-[11px]">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold ${
                    hasPt
                      ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300'
                      : 'bg-slate-800/80 border border-slate-700 text-slate-400'
                  }`}
                >
                  {hasPt && <CheckCircle2 className="w-3 h-3" />}
                  PT-BR {hasPt ? 'pronto' : 'pendente'}
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold ${
                    hasEn
                      ? 'bg-cyan-500/15 border border-cyan-500/40 text-cyan-300'
                      : 'bg-slate-800/80 border border-slate-700 text-slate-400'
                  }`}
                >
                  {hasEn && <CheckCircle2 className="w-3 h-3" />}
                  EN {hasEn ? 'pronto' : 'pendente'}
                </span>
              </div>
            </button>
          )
        })}
      </div>

      <section className="bg-[#121826] border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-1 bg-[#0b0f17] border border-slate-800 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setIdioma('pt-BR')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  idioma === 'pt-BR'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Languages className="w-3.5 h-3.5" /> Português (PT-BR)
              </button>
              <button
                type="button"
                onClick={() => setIdioma('en')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  idioma === 'en'
                    ? 'bg-cyan-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Languages className="w-3.5 h-3.5" /> English (EN)
              </button>
            </div>

            <div
              className="inline-flex items-center gap-1 bg-[#0b0f17] border border-slate-800 p-1 rounded-xl"
              title="Escolha se a IA preserva sua redação original intacta ou faz ajustes leves de clareza ATS (nunca funde bullets)"
            >
              <button
                type="button"
                onClick={() => setGenerationMode('preserve')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                  generationMode === 'preserve'
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Preservar redação
              </button>
              <button
                type="button"
                onClick={() => setGenerationMode('light_ats')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                  generationMode === 'light_ats'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Ajuste leve ATS
              </button>
            </div>

            {currentRecord && (
              <span className="text-[11px] text-slate-400">
                Atualizado em {new Date(currentRecord.updated_at).toLocaleString('pt-BR')}
                {currentRecord.model ? ` • ${currentRecord.model}` : ''}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={generating}
              onClick={handleGenerateAi}
              className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
            >
              {generating ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              {generating
                ? 'Gerando e auditando...'
                : currentRecord
                  ? 'Regerar com IA'
                  : 'Gerar Currículo ATS com IA'}
            </button>

            {!draft && (
              <button
                type="button"
                onClick={handleStartManual}
                className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" /> Criar manualmente
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1 border-t border-slate-800/80">
          <label className="text-[11px] font-semibold text-slate-400 shrink-0">
            Palavras-chave / foco extra (opcional):
          </label>
          <input
            type="text"
            value={extraKeywords}
            onChange={(e) => {
              setExtraKeywords(e.target.value)
              if (draft) setIsDirty(true)
            }}
            placeholder={
              idioma === 'en'
                ? 'e.g., B2B SaaS, API integrations, co-marketing, partner enablement...'
                : 'Ex.: SaaS B2B, integrações via API, co-marketing, gestão de parceiros...'
            }
            className="flex-1 bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
          />
        </div>
      </section>

      {error && (
        <div className="text-xs px-4 py-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200">
          {error}
        </div>
      )}

      <JdMatchPanel
        jobs={jobs}
        draft={draft}
        onApplySynonymSkill={handleApplySynonymSkill}
        onVerifyPdfForTarget={(label) => void handleRunPdfPrecheck(label)}
        onRefreshUsage={onRefreshUsage}
        onToast={onToast}
      />

      {!draft ? (
        <div className="bg-[#121826] border border-dashed border-slate-700 rounded-2xl p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 flex items-center justify-center mx-auto">
            <Sparkles className="w-6 h-6" />
          </div>
          <h2 className="text-base font-bold text-white">
            Nenhum currículo ATS ({idioma === 'en' ? 'EN' : 'PT-BR'}) salvo para "{selectedEixo}"
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 max-w-lg mx-auto">
            No modo <strong className="text-emerald-300">Preservar redação</strong>, a IA estrutura seu histórico real sem fundir bullets, preserva certificações/seções extras e audita automaticamente qualquer item fora da fonte.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="bg-[#121826] border border-slate-800 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={exporting !== null}
                onClick={() => void handleRunPdfPrecheck()}
                className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
              >
                <FileSearch className="w-3.5 h-3.5" />
                {exporting === 'pdf' ? 'Verificando PDF...' : 'Verificar & Exportar PDF'}
              </button>
              <button
                type="button"
                disabled={exporting !== null}
                onClick={handleExportDocx}
                className="inline-flex items-center gap-1.5 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                {exporting === 'docx' ? 'Gerando DOCX...' : 'Exportar DOCX (Word)'}
              </button>
              <button
                type="button"
                onClick={handleCopyText}
                className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" /> Copiar texto
              </button>
              <button
                type="button"
                onClick={handleSyncProfileContact}
                title="Puxar nome, telefone, cidade, LinkedIn e portfólio atualizados do seu Perfil"
                className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer"
              >
                <UserCheck className="w-3.5 h-3.5" /> Sincronizar contato
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center bg-[#0b0f17] border border-slate-800 p-0.5 rounded-lg">
                <button
                  type="button"
                  onClick={() => setViewMode('edit')}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                    viewMode === 'edit' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Edit3 className="w-3 h-3 inline mr-1" />
                  Editor
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('split')}
                  className={`hidden xl:inline-flex items-center px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                    viewMode === 'split' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Lado a lado
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('preview')}
                  className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                    viewMode === 'preview' ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Eye className="w-3 h-3 inline mr-1" />
                  Preview ATS
                </button>
              </div>

              <button
                type="button"
                disabled={saving || (!isDirty && Boolean(currentRecord))}
                onClick={handleSaveDraft}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer transition ${
                  isDirty || !currentRecord
                    ? 'bg-indigo-600 hover:bg-indigo-500 text-white'
                    : 'bg-slate-800 border border-slate-700 text-slate-400 opacity-60 cursor-default'
                }`}
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Salvando...' : isDirty || !currentRecord ? 'Salvar alterações' : 'Salvo'}
              </button>

              {currentRecord && (
                <button
                  type="button"
                  onClick={handleDeleteCurrent}
                  title="Excluir esta versão"
                  className="inline-flex items-center justify-center bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 p-2 rounded-lg cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {report && (
            <div
              className={`rounded-xl px-4 py-3 text-xs space-y-2 border ${
                report.warnings.length > 0
                  ? 'bg-amber-500/10 border-amber-500/35 text-amber-100'
                  : 'bg-emerald-500/10 border-emerald-500/35 text-emerald-100'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-bold flex items-center gap-1.5">
                  {report.warnings.length > 0 ? (
                    <>
                      <ShieldAlert className="w-4 h-4 text-amber-300" />
                      <span className="text-amber-200">
                        Auditoria Automática: {report.verified_items} itens confirmados na fonte •{' '}
                        {report.warnings.length}{' '}
                        {report.warnings.length === 1 ? 'ponto para revisar' : 'pontos para revisar'}
                      </span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4 text-emerald-300" />
                      <span className="text-emerald-200">
                        Auditoria Automática: {report.verified_items} itens confirmados na fonte • 0 alertas
                      </span>
                    </>
                  )}
                </div>
                {report.auto_stripped_locations > 0 && (
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-200">
                    {report.auto_stripped_locations}{' '}
                    {report.auto_stripped_locations === 1
                      ? 'localidade inferida removida'
                      : 'localidades inferidas removidas'}
                  </span>
                )}
              </div>

              {report.conflicts.length > 0 && (
                <div className="bg-[#0b0f17]/70 border border-amber-500/40 rounded-lg p-2.5 space-y-1">
                  <div className="font-semibold text-amber-300 flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Divergência entre Perfil estruturado e Texto livre (não sobrescrito em silêncio):
                  </div>
                  {report.conflicts.map((c, idx) => (
                    <div key={idx} className="text-[11px] text-slate-200">
                      <strong>{c.field}:</strong> Perfil diz{' '}
                      <span className="text-indigo-200">"{c.structured_value}"</span> vs texto livre cita{' '}
                      <span className="text-amber-200">"{c.free_text_excerpt}"</span>. Ajuste na seção correspondente abaixo se necessário.
                    </div>
                  ))}
                </div>
              )}

              {report.warnings.length > 0 && (
                <ul className="list-disc pl-5 space-y-1 text-[11px] text-amber-100/90">
                  {report.warnings.map((w, idx) => (
                    <li key={idx}>
                      <strong>{w.label}:</strong> {w.detail}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {draft.ats_notes && draft.ats_notes.length > 0 && (
            <div className="bg-indigo-500/10 border border-indigo-500/30 rounded-xl px-4 py-3 text-xs text-indigo-100 space-y-1">
              <div className="font-bold text-indigo-300 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> Notas de Direcionamento para a Trilha
              </div>
              <ul className="list-disc pl-5 space-y-0.5 text-indigo-100/90">
                {draft.ats_notes.map((note, idx) => (
                  <li key={idx}>{note}</li>
                ))}
              </ul>
            </div>
          )}

          {omittedItems.length > 0 && (
            <div className="bg-[#121826] border border-slate-700 rounded-xl overflow-hidden">
              <button
                type="button"
                onClick={() => setShowOmitted((v) => !v)}
                className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-semibold text-slate-200 hover:bg-slate-800/50 cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <RotateCcw className="w-3.5 h-3.5 text-cyan-400" />
                  Itens omitidos inteiros nesta versão ({omittedItems.length}) — clique para reinserir sem perder provas
                </span>
                {showOmitted ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
              {showOmitted && (
                <div className="px-4 pb-3 pt-1 space-y-2 border-t border-slate-800">
                  {omittedItems.map((item, idx) => (
                    <div
                      key={idx}
                      className="bg-[#0b0f17] border border-slate-800 rounded-lg p-2.5 flex flex-col sm:flex-row sm:items-start justify-between gap-2"
                    >
                      <div className="space-y-0.5 text-xs">
                        {(item.role || item.company) && (
                          <div className="text-[11px] font-semibold text-cyan-300">
                            {[item.role, item.company].filter(Boolean).join(' • ')}
                            {item.reason ? ` — ${item.reason}` : ''}
                          </div>
                        )}
                        <p className="text-slate-200 leading-relaxed">{item.text}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRestoreOmittedItem(item, idx)}
                        className="shrink-0 inline-flex items-center gap-1 bg-cyan-600/20 hover:bg-cyan-600/35 border border-cyan-500/40 text-cyan-200 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
                      >
                        <Plus className="w-3 h-3" /> Reinserir
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div
            className={`grid gap-5 items-start ${
              viewMode === 'split' ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'
            }`}
          >
            {viewMode !== 'preview' && (
              <div className="space-y-4">
                <section className="bg-[#121826] border border-slate-800 rounded-2xl p-4 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                    1. Cabeçalho & Contato
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">Nome completo</label>
                      <input
                        type="text"
                        value={draft.full_name}
                        onChange={(e) => updateDraft((p) => ({ ...p, full_name: e.target.value }))}
                        className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">Título profissional (Headline)</label>
                      <input
                        type="text"
                        value={draft.headline}
                        onChange={(e) => updateDraft((p) => ({ ...p, headline: e.target.value }))}
                        className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">E-mail</label>
                      <input
                        type="email"
                        value={draft.contact.email}
                        onChange={(e) =>
                          updateDraft((p) => ({ ...p, contact: { ...p.contact, email: e.target.value } }))
                        }
                        className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">Telefone</label>
                      <input
                        type="tel"
                        value={draft.contact.phone}
                        onChange={(e) =>
                          updateDraft((p) => ({
                            ...p,
                            contact: { ...p.contact, phone: formatPhoneBRInput(e.target.value) },
                          }))
                        }
                        placeholder="+55 (21) 99999-9999"
                        className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">Localização</label>
                      <input
                        type="text"
                        value={draft.contact.location}
                        onChange={(e) =>
                          updateDraft((p) => ({ ...p, contact: { ...p.contact, location: e.target.value } }))
                        }
                        className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">LinkedIn (URL ou @handle)</label>
                      <input
                        type="text"
                        value={draft.contact.linkedin}
                        onChange={(e) =>
                          updateDraft((p) => ({ ...p, contact: { ...p.contact, linkedin: e.target.value } }))
                        }
                        onBlur={(e) => {
                          const normalized = normalizeLinkedInUrl(e.target.value)
                          if (normalized !== e.target.value) {
                            updateDraft((p) => ({ ...p, contact: { ...p.contact, linkedin: normalized } }))
                          }
                        }}
                        placeholder="seu-handle ou linkedin.com/in/..."
                        className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">Portfólio / Site / GitHub</label>
                      <input
                        type="text"
                        value={draft.contact.portfolio}
                        onChange={(e) =>
                          updateDraft((p) => ({ ...p, contact: { ...p.contact, portfolio: e.target.value } }))
                        }
                        placeholder="seuportfolio.com"
                        className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  </div>
                </section>

                <section className="bg-[#121826] border border-slate-800 rounded-2xl p-4 space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                    2. {labels.summary}
                  </h3>
                  <textarea
                    rows={4}
                    value={draft.summary}
                    onChange={(e) => updateDraft((p) => ({ ...p, summary: e.target.value }))}
                    placeholder="Resumo profissional objetivo (3 a 4 linhas)..."
                    className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-2 text-xs text-white leading-relaxed focus:border-indigo-500 focus:outline-none"
                  />
                </section>

                <section className="bg-[#121826] border border-slate-800 rounded-2xl p-4 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                    3. {labels.skills}
                  </h3>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={skillInput}
                      onChange={(e) => setSkillInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          addSkillsFromInput()
                        }
                      }}
                      placeholder="Adicionar competências (separe por vírgula e pressione Enter)"
                      className="flex-1 bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={addSkillsFromInput}
                      className="inline-flex items-center gap-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {draft.skills.map((skill, idx) => (
                      <span
                        key={`${skill}-${idx}`}
                        className="inline-flex items-center gap-1 bg-indigo-500/15 border border-indigo-500/35 text-indigo-200 px-2.5 py-1 rounded-full text-[11px] font-medium"
                      >
                        {skill}
                        <button
                          type="button"
                          onClick={() =>
                            updateDraft((p) => ({
                              ...p,
                              skills: p.skills.filter((_, i) => i !== idx),
                            }))
                          }
                          className="hover:text-rose-300 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </section>

                <section className="bg-[#121826] border border-slate-800 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                      4. {labels.experience}
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft((p) => ({
                          ...p,
                          experiences: [
                            ...p.experiences,
                            { role: '', company: '', period: '', location: '', bullets: [''] },
                          ],
                        }))
                      }
                      className="inline-flex items-center gap-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Adicionar experiência
                    </button>
                  </div>

                  <div className="space-y-3">
                    {draft.experiences.map((exp, idx) => {
                      const expWarnings = (report?.warnings || []).filter(
                        (w) => w.experience_index === idx,
                      )
                      return (
                        <div
                          key={idx}
                          className={`bg-[#0b0f17] rounded-xl p-3 space-y-2.5 border ${
                            expWarnings.length > 0 ? 'border-amber-500/50' : 'border-slate-800'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-bold text-slate-400">
                                Experiência #{idx + 1}
                              </span>
                              {expWarnings.length > 0 && (
                                <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-200">
                                  <AlertTriangle className="w-2.5 h-2.5" /> {expWarnings.length} alerta(s)
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => moveExperience(idx, -1)}
                                className="p-1 text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer"
                                title="Mover para cima"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === draft.experiences.length - 1}
                                onClick={() => moveExperience(idx, 1)}
                                className="p-1 text-slate-400 hover:text-white disabled:opacity-30 cursor-pointer"
                                title="Mover para baixo"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateDraft((p) => ({
                                    ...p,
                                    experiences: p.experiences.filter((_, i) => i !== idx),
                                  }))
                                }
                                className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                                title="Remover experiência"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={exp.role}
                              onChange={(e) => updateExperience(idx, { role: e.target.value })}
                              placeholder="Cargo"
                              className="bg-[#121826] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                            />
                            <input
                              type="text"
                              value={exp.company}
                              onChange={(e) => updateExperience(idx, { company: e.target.value })}
                              placeholder="Empresa / Projeto"
                              className="bg-[#121826] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                            />
                            <input
                              type="text"
                              value={exp.period}
                              onChange={(e) => updateExperience(idx, { period: e.target.value })}
                              placeholder="Período (ex.: Ago/2021 - Atual)"
                              className="bg-[#121826] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                            />
                            <input
                              type="text"
                              value={exp.location || ''}
                              onChange={(e) => updateExperience(idx, { location: e.target.value })}
                              placeholder="Localidade / Remoto (opcional)"
                              className="bg-[#121826] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                              Bullets (1 item por linha)
                            </label>
                            <textarea
                              rows={Math.max(3, (exp.bullets?.length || 2) + 1)}
                              value={(exp.bullets || []).join('\n')}
                              onChange={(e) =>
                                updateExperience(idx, {
                                  bullets: e.target.value.split('\n'),
                                })
                              }
                              placeholder="Escreva um bullet por linha com verbo de ação e entrega real..."
                              className="w-full bg-[#121826] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 leading-relaxed focus:border-indigo-500 focus:outline-none"
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </section>

                <section className="bg-[#121826] border border-slate-800 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                      5. {labels.education}
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft((p) => ({
                          ...p,
                          education: [
                            ...p.education,
                            { degree: '', institution: '', period: '', details: '' },
                          ],
                        }))
                      }
                      className="inline-flex items-center gap-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Adicionar formação
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {draft.education.map((edu, idx) => (
                      <div
                        key={idx}
                        className="bg-[#0b0f17] border border-slate-800 rounded-xl p-3 space-y-2"
                      >
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={() =>
                              updateDraft((p) => ({
                                ...p,
                                education: p.education.filter((_, i) => i !== idx),
                              }))
                            }
                            className="text-slate-500 hover:text-rose-400 cursor-pointer"
                            title="Remover formação"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={edu.degree}
                            onChange={(e) => updateEducation(idx, { degree: e.target.value })}
                            placeholder="Curso / Grau"
                            className="bg-[#121826] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                          />
                          <input
                            type="text"
                            value={edu.institution}
                            onChange={(e) => updateEducation(idx, { institution: e.target.value })}
                            placeholder="Instituição"
                            className="bg-[#121826] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                          />
                          <input
                            type="text"
                            value={edu.period || ''}
                            onChange={(e) => updateEducation(idx, { period: e.target.value })}
                            placeholder="Período (opcional)"
                            className="bg-[#121826] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                          />
                          <input
                            type="text"
                            value={edu.details || ''}
                            onChange={(e) => updateEducation(idx, { details: e.target.value })}
                            placeholder="Detalhes adicionais (opcional)"
                            className="bg-[#121826] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="bg-[#121826] border border-slate-800 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5" /> 6. {labels.certifications}
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft((p) => ({
                          ...p,
                          certifications: [
                            ...(p.certifications || []),
                            { name: '', issuer: '', period: '', details: '' },
                          ],
                        }))
                      }
                      className="inline-flex items-center gap-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Adicionar certificação
                    </button>
                  </div>

                  {certifications.length === 0 ? (
                    <p className="text-[11px] text-slate-500">
                      Nenhuma certificação adicionada. Certificações do seu texto-base agora são preservadas automaticamente aqui.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {certifications.map((cert, idx) => (
                        <div
                          key={idx}
                          className="bg-[#0b0f17] border border-slate-800 rounded-xl p-3 space-y-2"
                        >
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() =>
                                updateDraft((p) => ({
                                  ...p,
                                  certifications: (p.certifications || []).filter((_, i) => i !== idx),
                                }))
                              }
                              className="text-slate-500 hover:text-rose-400 cursor-pointer"
                              title="Remover certificação"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={cert.name}
                              onChange={(e) => updateCertification(idx, { name: e.target.value })}
                              placeholder="Nome da certificação ou curso"
                              className="bg-[#121826] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                            />
                            <input
                              type="text"
                              value={cert.issuer || ''}
                              onChange={(e) => updateCertification(idx, { issuer: e.target.value })}
                              placeholder="Instituição emissora (opcional)"
                              className="bg-[#121826] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                            />
                            <input
                              type="text"
                              value={cert.period || ''}
                              onChange={(e) => updateCertification(idx, { period: e.target.value })}
                              placeholder="Ano / validade (opcional)"
                              className="bg-[#121826] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                            />
                            <input
                              type="text"
                              value={cert.details || ''}
                              onChange={(e) => updateCertification(idx, { details: e.target.value })}
                              placeholder="Credencial / detalhes (opcional)"
                              className="bg-[#121826] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="bg-[#121826] border border-slate-800 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-300 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5" /> 7. Seções Adicionais (Projetos, Prêmios, Publicações...)
                    </h3>
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft((p) => ({
                          ...p,
                          custom_sections: [
                            ...(p.custom_sections || []),
                            { title: 'Projetos Relevantes', items: [''] },
                          ],
                        }))
                      }
                      className="inline-flex items-center gap-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer"
                    >
                      <Plus className="w-3 h-3" /> Nova seção
                    </button>
                  </div>

                  {customSections.length === 0 ? (
                    <p className="text-[11px] text-slate-500">
                      Use para qualquer bloco fora do padrão (Projetos, Voluntariado, Palestras, Prêmios) para que nada suma do modelo.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {customSections.map((sec, idx) => (
                        <div
                          key={idx}
                          className="bg-[#0b0f17] border border-slate-800 rounded-xl p-3 space-y-2"
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={sec.title}
                              onChange={(e) => updateCustomSection(idx, { title: e.target.value })}
                              placeholder="Título da seção (ex.: Projetos, Prêmios, Voluntariado)"
                              className="flex-1 bg-[#121826] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white focus:border-indigo-500 focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                updateDraft((p) => ({
                                  ...p,
                                  custom_sections: (p.custom_sections || []).filter((_, i) => i !== idx),
                                }))
                              }
                              className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                              title="Remover seção"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <textarea
                            rows={Math.max(2, (sec.items?.length || 1) + 1)}
                            value={(sec.items || []).join('\n')}
                            onChange={(e) =>
                              updateCustomSection(idx, { items: e.target.value.split('\n') })
                            }
                            placeholder="1 item por linha..."
                            className="w-full bg-[#121826] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 leading-relaxed focus:border-indigo-500 focus:outline-none"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="bg-[#121826] border border-slate-800 rounded-2xl p-4 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                    8. {labels.languages}
                  </h3>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={langInput}
                      onChange={(e) => setLangInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          addLangFromInput()
                        }
                      }}
                      placeholder="Ex.: Inglês - Fluente (C2)"
                      className="flex-1 bg-[#0b0f17] border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:border-indigo-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={addLangFromInput}
                      className="inline-flex items-center gap-1 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {draft.languages.map((lang, idx) => (
                      <span
                        key={`${lang}-${idx}`}
                        className="inline-flex items-center gap-1 bg-cyan-500/15 border border-cyan-500/35 text-cyan-200 px-2.5 py-1 rounded-full text-[11px] font-medium"
                      >
                        {lang}
                        <button
                          type="button"
                          onClick={() =>
                            updateDraft((p) => ({
                              ...p,
                              languages: p.languages.filter((_, i) => i !== idx),
                            }))
                          }
                          className="hover:text-rose-300 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </section>
              </div>
            )}

            {viewMode !== 'edit' && (
              <div className="xl:sticky xl:top-20">
                <div className="bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-300 p-6 sm:p-8 font-sans leading-relaxed">
                  <div className="border-b-2 border-slate-800 pb-3 mb-4">
                    <h2 className="text-2xl font-bold text-slate-950 tracking-tight">
                      {draft.full_name || 'Seu Nome Completo'}
                    </h2>
                    {draft.headline && (
                      <p className="text-sm font-semibold text-slate-700 mt-0.5">{draft.headline}</p>
                    )}
                    {getContactParts(draft).length > 0 && (
                      <p className="text-xs text-slate-600 mt-1.5">
                        {getContactParts(draft).join('  |  ')}
                      </p>
                    )}
                  </div>

                  {draft.summary?.trim() && (
                    <div className="mb-4">
                      <h3 className="text-xs font-bold tracking-wider uppercase text-slate-900 border-b border-slate-300 pb-1 mb-2">
                        {labels.summary}
                      </h3>
                      <p className="text-xs text-slate-800 whitespace-pre-line">{draft.summary}</p>
                    </div>
                  )}

                  {draft.skills.filter((s) => s.trim()).length > 0 && (
                    <div className="mb-4">
                      <h3 className="text-xs font-bold tracking-wider uppercase text-slate-900 border-b border-slate-300 pb-1 mb-2">
                        {labels.skills}
                      </h3>
                      <p className="text-xs text-slate-800">
                        {draft.skills.filter((s) => s.trim()).join('  |  ')}
                      </p>
                    </div>
                  )}

                  {draft.experiences.length > 0 && (
                    <div className="mb-4">
                      <h3 className="text-xs font-bold tracking-wider uppercase text-slate-900 border-b border-slate-300 pb-1 mb-2">
                        {labels.experience}
                      </h3>
                      <div className="space-y-3">
                        {draft.experiences.map((exp, idx) => (
                          <div key={idx}>
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <span className="text-xs font-bold text-slate-950">
                                {exp.role || 'Cargo'}
                              </span>
                              {exp.period && (
                                <span className="text-[11px] text-slate-600">{exp.period}</span>
                              )}
                            </div>
                            {(exp.company || exp.location) && (
                              <div className="text-xs italic text-slate-700">
                                {[exp.company, exp.location].filter(Boolean).join('  |  ')}
                              </div>
                            )}
                            {exp.bullets.filter((b) => b.trim()).length > 0 && (
                              <ul className="list-disc pl-4 mt-1 space-y-0.5 text-xs text-slate-800">
                                {exp.bullets
                                  .filter((b) => b.trim())
                                  .map((b, bIdx) => (
                                    <li key={bIdx}>{b}</li>
                                  ))}
                              </ul>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {draft.education.length > 0 && (
                    <div className="mb-4">
                      <h3 className="text-xs font-bold tracking-wider uppercase text-slate-900 border-b border-slate-300 pb-1 mb-2">
                        {labels.education}
                      </h3>
                      <div className="space-y-2">
                        {draft.education.map((edu, idx) => (
                          <div key={idx}>
                            <div className="flex flex-wrap items-baseline justify-between gap-2">
                              <span className="text-xs font-bold text-slate-950">
                                {edu.degree || 'Formação'}
                              </span>
                              {edu.period && (
                                <span className="text-[11px] text-slate-600">{edu.period}</span>
                              )}
                            </div>
                            {(edu.institution || edu.details) && (
                              <div className="text-xs text-slate-700">
                                {[edu.institution, edu.details].filter(Boolean).join('  |  ')}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {certifications.filter((c) => c.name.trim()).length > 0 && (
                    <div className="mb-4">
                      <h3 className="text-xs font-bold tracking-wider uppercase text-slate-900 border-b border-slate-300 pb-1 mb-2">
                        {labels.certifications}
                      </h3>
                      <div className="space-y-2">
                        {certifications
                          .filter((c) => c.name.trim())
                          .map((cert, idx) => (
                            <div key={idx}>
                              <div className="flex flex-wrap items-baseline justify-between gap-2">
                                <span className="text-xs font-bold text-slate-950">{cert.name}</span>
                                {cert.period && (
                                  <span className="text-[11px] text-slate-600">{cert.period}</span>
                                )}
                              </div>
                              {(cert.issuer || cert.details) && (
                                <div className="text-xs text-slate-700">
                                  {[cert.issuer, cert.details].filter(Boolean).join('  |  ')}
                                </div>
                              )}
                            </div>
                          ))}
                      </div>
                    </div>
                  )}

                  {customSections
                    .filter((s) => s.title.trim() && s.items.some((it) => it.trim()))
                    .map((sec, sIdx) => (
                      <div key={sIdx} className="mb-4">
                        <h3 className="text-xs font-bold tracking-wider uppercase text-slate-900 border-b border-slate-300 pb-1 mb-2">
                          {sec.title.trim().toUpperCase()}
                        </h3>
                        <ul className="list-disc pl-4 space-y-0.5 text-xs text-slate-800">
                          {sec.items
                            .filter((it) => it.trim())
                            .map((it, iIdx) => (
                              <li key={iIdx}>{it}</li>
                            ))}
                        </ul>
                      </div>
                    ))}

                  {draft.languages.filter((l) => l.trim()).length > 0 && (
                    <div>
                      <h3 className="text-xs font-bold tracking-wider uppercase text-slate-900 border-b border-slate-300 pb-1 mb-2">
                        {labels.languages}
                      </h3>
                      <p className="text-xs text-slate-800">
                        {draft.languages.filter((l) => l.trim()).join('  |  ')}
                      </p>
                    </div>
                  )}
                </div>

                <p className="text-[11px] text-slate-500 text-center mt-2">
                  Layout coluna única ATS-friendly • Parse real do PDF validado antes do download
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {pdfCheckResult && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl bg-[#121826] border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {pdfCheckResult.passed ? (
                  <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" />
                ) : (
                  <XCircle className="w-5 h-5 text-rose-400 shrink-0" />
                )}
                <div>
                  <h2 className="text-sm font-bold text-white">
                    Pré-check ATS do PDF (Parse Real do Binário)
                  </h2>
                  <p className="text-[11px] text-slate-400">
                    {pdfCheckResult.pdf.filename} • {pdfCheckResult.pageCount}{' '}
                    {pdfCheckResult.pageCount === 1 ? 'página' : 'páginas'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPdfCheckResult(null)}
                className="text-slate-400 hover:text-white p-1 cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto">
              <div
                className={`text-xs px-3.5 py-2.5 rounded-xl border ${
                  pdfCheckResult.passed
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                    : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                }`}
              >
                {pdfCheckResult.passed
                  ? 'Leitura ATS aprovada! Nome, seções, cargos, empresas e datas foram extraídos na ordem correta do arquivo PDF.'
                  : 'Encontramos problemas de leitura/ordem no parse do PDF. Revise os alertas abaixo antes de baixar.'}
              </div>

              <div className="space-y-2">
                {pdfCheckResult.checks.map((chk) => (
                  <div
                    key={chk.id}
                    className="bg-[#0b0f17] border border-slate-800 rounded-xl px-3.5 py-2.5 flex items-start gap-2.5"
                  >
                    {chk.status === 'pass' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : chk.status === 'warn' ? (
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    )}
                    <div className="space-y-0.5 text-xs">
                      <div className="font-semibold text-slate-100">{chk.label}</div>
                      <div className="text-[11px] text-slate-400">{chk.detail}</div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="border border-slate-800 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowExtractedPdfText((v) => !v)}
                  className="w-full px-3.5 py-2 bg-[#0b0f17] flex items-center justify-between text-xs font-semibold text-slate-300 hover:text-white cursor-pointer"
                >
                  <span>Como um ATS lê seu PDF (texto real extraído)</span>
                  {showExtractedPdfText ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </button>
                {showExtractedPdfText && (
                  <pre className="p-3 bg-[#070a10] text-[11px] text-slate-300 font-mono whitespace-pre-wrap max-h-60 overflow-y-auto leading-relaxed border-t border-slate-800">
                    {pdfCheckResult.extractedText}
                  </pre>
                )}
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-800 flex flex-wrap items-center justify-end gap-2 bg-[#0b0f17]/60">
              <button
                type="button"
                onClick={() => setPdfCheckResult(null)}
                className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
              >
                Voltar ao editor
              </button>
              <button
                type="button"
                onClick={handleConfirmVerifiedPdfDownload}
                className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                {pdfCheckResult.passed ? 'Confirmar e baixar PDF' : 'Baixar mesmo assim'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
