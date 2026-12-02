import { useCallback, useEffect, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { callEdgeFunction, supabase } from './lib/supabase'
import {
  formatNowSP,
  type AiUsage,
  type AtsResumeRecord,
  type Job,
  type StageKey,
  type SweepRun,
  type UserIntegration,
  type UserProfile,
} from './types'
import { AuthView } from './components/AuthView'
import { OnboardingView } from './components/OnboardingView'
import { KanbanBoard } from './components/KanbanBoard'
import { ResumesView } from './components/ResumesView'
import { IntegrationsView } from './components/IntegrationsView'
import { JobModal } from './components/JobModal'
import { FileText, KanbanSquare, LogOut, Plug, User as UserIcon } from 'lucide-react'

type ActiveTab = 'kanban' | 'resumes' | 'integrations' | 'profile'

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [profileLoaded, setProfileLoaded] = useState(false)
  const [isRecoveryMode, setIsRecoveryMode] = useState(() =>
    window.location.hash.includes('type=recovery'),
  )

  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [jobs, setJobs] = useState<Job[]>([])
  const [resumes, setResumes] = useState<AtsResumeRecord[]>([])
  const [integration, setIntegration] = useState<UserIntegration | null>(null)
  const [aiUsage, setAiUsage] = useState<AiUsage>({ actions_count: 0, byok_actions_count: 0 })
  const [sweepRuns, setSweepRuns] = useState<SweepRun[]>([])

  const [activeTab, setActiveTab] = useState<ActiveTab>('kanban')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingJob, setEditingJob] = useState<Job | null>(null)
  const [sweeping, setSweeping] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const showToast = useCallback((msg: string) => {
    setToast(msg)
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr))
    }, 3200)
  }, [])

  const loadAllUserData = useCallback(async (uid: string) => {
    const todaySP = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Sao_Paulo',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date())

    const [profRes, jobsRes, resumesRes, intRes, usageRes, runsRes] = await Promise.all([
      supabase.from('perfis').select('*').eq('user_id', uid).maybeSingle(),
      supabase.from('vagas').select('*').eq('user_id', uid).order('updated_at', { ascending: false }),
      supabase.from('curriculos_ats').select('*').eq('user_id', uid).order('updated_at', { ascending: false }),
      supabase.from('user_integrations').select('*').eq('user_id', uid).maybeSingle(),
      supabase.from('ai_usage').select('actions_count, byok_actions_count').eq('user_id', uid).eq('usage_date', todaySP).maybeSingle(),
      supabase.from('sweep_runs').select('*').eq('user_id', uid).order('created_at', { ascending: false }).limit(12),
    ])

    if (!profRes.error) {
      setProfile((profRes.data as UserProfile) || null)
    }
    if (!jobsRes.error) {
      setJobs((jobsRes.data as Job[]) || [])
    }
    if (!resumesRes.error) {
      setResumes((resumesRes.data as AtsResumeRecord[]) || [])
    }
    if (!intRes.error) {
      setIntegration((intRes.data as UserIntegration) || null)
    }
    if (!usageRes.error) {
      setAiUsage((usageRes.data as AiUsage) || { actions_count: 0, byok_actions_count: 0 })
    }
    if (!runsRes.error) {
      setSweepRuns((runsRes.data as SweepRun[]) || [])
    }
    setProfileLoaded(true)
  }, [])

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const gmailStatus = params.get('gmail')
    const outlookStatus = params.get('outlook')

    if (gmailStatus) {
      if (gmailStatus === 'connected') {
        showToast('Gmail conectado com sucesso!')
        setActiveTab('integrations')
      } else if (gmailStatus === 'missing_scope') {
        showToast('Atenção: na tela do Google, marque a caixinha "Ver suas mensagens de e-mail" para o Radar Gmail funcionar!')
        setActiveTab('integrations')
      } else if (gmailStatus === 'cancelled') {
        showToast('Conexão com Gmail cancelada.')
      } else {
        showToast(`Erro ao conectar Gmail (${gmailStatus}).`)
      }
      window.history.replaceState({}, document.title, window.location.pathname)
    } else if (outlookStatus) {
      if (outlookStatus === 'connected') {
        showToast('Outlook / Hotmail conectado com sucesso!')
        setActiveTab('integrations')
      } else if (outlookStatus === 'missing_scope') {
        showToast('Atenção: permita o acesso de leitura de e-mails (Mail.Read) na tela da Microsoft para o Radar funcionar.')
        setActiveTab('integrations')
      } else if (outlookStatus === 'cancelled') {
        showToast('Conexão com Outlook / Hotmail cancelada.')
      } else {
        showToast(`Erro ao conectar Outlook / Hotmail (${outlookStatus}).`)
      }
      window.history.replaceState({}, document.title, window.location.pathname)
    }

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      const nextUser = session?.user || null
      setUser(nextUser)
      setAuthReady(true)

      if (event === 'PASSWORD_RECOVERY') {
        setIsRecoveryMode(true)
      } else if (!nextUser) {
        setProfile(null)
        setJobs([])
        setResumes([])
        setIntegration(null)
        setProfileLoaded(false)
      }
    })

    return () => sub.subscription.unsubscribe()
  }, [showToast])

  useEffect(() => {
    if (user?.id && !isRecoveryMode) {
      void loadAllUserData(user.id)
    }
  }, [user?.id, isRecoveryMode, loadAllUserData])

  async function handleMoveStage(job: Job, targetStage: StageKey) {
    if (!user) return
    if (targetStage === 'Abordagem / Networking' && (job.etapa === 'Mapeada' || job.etapa === 'Inscrição')) {
      const ok = confirm(
        'Regra CareerOS: o networking no LinkedIn só começa após a candidatura concluída (Inscrito). Deseja mover mesmo assim?',
      )
      if (!ok) return
    }

    const nowSP = formatNowSP()
    const { data, error } = await supabase
      .from('vagas')
      .update({ etapa: targetStage, updated_at: new Date().toISOString(), verificada_em: nowSP })
      .eq('id', job.id)
      .eq('user_id', user.id)
      .select()
      .single()

    if (error) {
      showToast('Erro ao mover vaga: ' + error.message)
      return
    }
    setJobs((prev) => prev.map((j) => (j.id === job.id ? (data as Job) : j)))
    showToast(`"${job.empresa}" movida para ${targetStage}`)
  }

  async function handleInlineNextStep(job: Job, value: string) {
    if (!user) return
    const nowSP = formatNowSP()
    const { data, error } = await supabase
      .from('vagas')
      .update({
        proxima_etapa: value || null,
        updated_at: new Date().toISOString(),
        verificada_em: nowSP,
      })
      .eq('id', job.id)
      .eq('user_id', user.id)
      .select()
      .single()

    if (error) {
      showToast('Erro ao salvar próxima etapa: ' + error.message)
      return
    }
    setJobs((prev) => prev.map((j) => (j.id === job.id ? (data as Job) : j)))
  }

  async function handleRunSweep() {
    if (!user) return
    setSweeping(true)
    try {
      const res = await callEdgeFunction<{ summary?: string }>('job-sweep', {})
      await loadAllUserData(user.id)
      showToast(res.summary || 'Varredura concluída!')
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro na varredura.')
    } finally {
      setSweeping(false)
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut()
    setActiveTab('kanban')
    setIsRecoveryMode(false)
    setUser(null)
    setProfile(null)
    setProfileLoaded(false)
    setJobs([])
    setResumes([])
  }

  if (!authReady || (user && !isRecoveryMode && !profileLoaded)) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-400">
        Carregando CareerOS...
      </div>
    )
  }

  if (!user || isRecoveryMode) {
    return (
      <AuthView
        isRecoveryMode={isRecoveryMode}
        onRecoveryComplete={async () => {
          setIsRecoveryMode(false)
          if (user) await loadAllUserData(user.id)
          showToast('Senha atualizada com sucesso!')
        }}
      />
    )
  }

  if (!profile || !profile.onboarding_completo) {
    return (
      <OnboardingView
        userId={user.id}
        userEmail={user.email || ''}
        profile={profile}
        isEditMode={false}
        onSaved={(saved) => {
          setProfile(saved)
          setActiveTab('kanban')
          showToast('Onboarding concluído! Bem-vindo ao CareerOS.')
        }}
        onLogout={handleLogout}
        onToast={showToast}
      />
    )
  }

  const allEixos = Array.from(
    new Set([...(profile.eixos_alvo || []), ...jobs.map((j) => j.eixo).filter(Boolean) as string[]]),
  )
  const allModels = Array.from(
    new Set([...(profile.modelos_aceitos || []), ...jobs.map((j) => j.modelo).filter(Boolean) as string[]]),
  )

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 backdrop-blur-md bg-[#0b0f17]/85 border-b border-slate-800 px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setActiveTab('kanban')}
            className="flex items-center gap-2.5 font-bold text-base text-white cursor-pointer"
          >
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-cyan-500 flex items-center justify-center text-sm font-extrabold text-white">
              C
            </div>
            <span>CareerOS</span>
          </button>

          <nav className="flex items-center gap-1 bg-[#121826] border border-slate-800 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('kanban')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === 'kanban'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <KanbanSquare className="w-3.5 h-3.5" /> Pipeline
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('resumes')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === 'resumes'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <FileText className="w-3.5 h-3.5" /> Currículos ATS
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('integrations')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === 'integrations'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Plug className="w-3.5 h-3.5" /> Integrações & IA
            </button>
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab(activeTab === 'profile' ? 'kanban' : 'profile')}
            className={`inline-flex items-center gap-1.5 border px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition ${
              activeTab === 'profile'
                ? 'bg-indigo-600 border-indigo-500 text-white'
                : 'bg-[#121826] hover:bg-slate-800 border-slate-800 text-slate-200'
            }`}
          >
            <UserIcon className={`w-3.5 h-3.5 ${activeTab === 'profile' ? 'text-white' : 'text-indigo-300'}`} />
            {profile.nome_completo?.split(' ')[0] || 'Meu Perfil'}
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 bg-[#121826] hover:bg-rose-500/20 border border-slate-800 hover:border-rose-500/40 text-slate-300 hover:text-rose-200 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
            title="Sair da conta"
          >
            <LogOut className="w-3.5 h-3.5" /> Sair
          </button>
        </div>
      </header>

      <main className="flex-1">
        {activeTab === 'kanban' ? (
          <KanbanBoard
            jobs={jobs}
            profile={profile}
            sweeping={sweeping}
            onOpenModal={(j) => {
              setEditingJob(j)
              setModalOpen(true)
            }}
            onMoveStage={handleMoveStage}
            onInlineNextStep={handleInlineNextStep}
            onRunSweep={handleRunSweep}
            onRefresh={() => loadAllUserData(user.id)}
          />
        ) : activeTab === 'resumes' ? (
          <ResumesView
            userId={user.id}
            userEmail={user.email || ''}
            profile={profile}
            resumes={resumes}
            jobs={jobs}
            onResumeSaved={(saved) => {
              setResumes((prev) => {
                const exists = prev.some((r) => r.id === saved.id)
                return exists
                  ? prev.map((r) => (r.id === saved.id ? saved : r))
                  : [saved, ...prev]
              })
            }}
            onResumeDeleted={(id) => {
              setResumes((prev) => prev.filter((r) => r.id !== id))
            }}
            onGoToProfile={() => setActiveTab('profile')}
            onRefreshUsage={() => loadAllUserData(user.id)}
            onToast={showToast}
          />
        ) : activeTab === 'integrations' ? (
          <IntegrationsView
            profile={profile}
            integration={integration}
            aiUsage={aiUsage}
            sweepRuns={sweepRuns}
            onRefreshAll={() => loadAllUserData(user.id)}
            onToast={showToast}
          />
        ) : (
          <OnboardingView
            userId={user.id}
            userEmail={user.email || ''}
            profile={profile}
            isEditMode={true}
            onSaved={(saved) => {
              setProfile(saved)
              setActiveTab('kanban')
              showToast('Perfil atualizado com sucesso!')
            }}
            onBack={() => setActiveTab('kanban')}
            onLogout={handleLogout}
            onToast={showToast}
          />
        )}
      </main>

      {modalOpen && (
        <JobModal
          userId={user.id}
          profile={profile}
          job={editingJob}
          allEixos={allEixos}
          allModels={allModels}
          onClose={() => {
            setModalOpen(false)
            setEditingJob(null)
          }}
          onSaved={(saved, isNew) => {
            setJobs((prev) =>
              isNew ? [saved, ...prev] : prev.map((j) => (j.id === saved.id ? saved : j)),
            )
            setModalOpen(false)
            setEditingJob(null)
            showToast(isNew ? 'Vaga criada no Supabase!' : 'Vaga atualizada!')
          }}
          onJobPatched={(patched) => {
            setJobs((prev) => prev.map((j) => (j.id === patched.id ? patched : j)))
            setEditingJob((curr) => (curr && curr.id === patched.id ? patched : curr))
          }}
          onToast={showToast}
        />
      )}

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#192234] border border-slate-700 text-slate-100 px-4 py-2.5 rounded-xl text-xs font-semibold shadow-2xl">
          {toast}
        </div>
      )}
    </div>
  )
}
