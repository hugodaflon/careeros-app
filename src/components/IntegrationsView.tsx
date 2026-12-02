import { useState } from 'react'
import { callEdgeFunction } from '../lib/supabase'
import type { AiUsage, SweepRun, UserIntegration, UserProfile } from '../types'
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  KeyRound,
  Mail,
  Radar,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react'

interface Props {
  profile: UserProfile | null
  integration: UserIntegration | null
  aiUsage: AiUsage
  sweepRuns: SweepRun[]
  onRefreshAll: () => Promise<void>
  onToast: (msg: string) => void
}

const FREE_DAILY_LIMIT = 15

export function IntegrationsView({
  profile,
  integration,
  aiUsage,
  sweepRuns,
  onRefreshAll,
  onToast,
}: Props) {
  const [apiKeyInput, setApiKeyInput] = useState('')
  const [busyAction, setBusyAction] = useState<string | null>(null)
  const [statusError, setStatusError] = useState<string | null>(null)
  const [windowDays, setWindowDays] = useState<number>(profile?.janela_varredura_dias ?? 14)

  const hasCustomKey = Boolean(integration?.has_custom_ai_key)
  const gmailConnected = Boolean(integration?.gmail_connected)
  const outlookConnected = Boolean(integration?.outlook_connected)
  const anyEmailConnected = gmailConnected || outlookConnected
  const usedPct = Math.min(100, Math.round((aiUsage.actions_count / FREE_DAILY_LIMIT) * 100))

  async function handleSaveAiKey() {
    if (!apiKeyInput.trim()) return
    setBusyAction('save_key')
    setStatusError(null)
    try {
      const res = await callEdgeFunction<{ message?: string }>('manage-secrets', {
        action: 'save_ai_key',
        api_key: apiKeyInput.trim(),
      })
      setApiKeyInput('')
      await onRefreshAll()
      onToast(res.message || 'Chave Gemini salva com sucesso!')
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Erro ao salvar chave.')
    } finally {
      setBusyAction(null)
    }
  }

  async function handleRemoveAiKey() {
    setBusyAction('remove_key')
    setStatusError(null)
    try {
      await callEdgeFunction('manage-secrets', { action: 'remove_ai_key' })
      await onRefreshAll()
      onToast('Chave removida. Conta no plano gratuito diário.')
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Erro ao remover chave.')
    } finally {
      setBusyAction(null)
    }
  }

  async function handleConnectGmail() {
    setBusyAction('gmail_connect')
    setStatusError(null)
    try {
      const res = await callEdgeFunction<{ auth_url?: string }>('gmail-oauth', {
        redirect_origin: `${window.location.origin}${window.location.pathname}`,
      })
      if (res.auth_url) {
        window.location.href = res.auth_url
      }
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Erro ao iniciar conexão com Gmail.')
      setBusyAction(null)
    }
  }

  async function handleDisconnectGmail() {
    setBusyAction('gmail_disconnect')
    setStatusError(null)
    try {
      await callEdgeFunction('manage-secrets', { action: 'disconnect_gmail' })
      await onRefreshAll()
      onToast('Gmail desconectado.')
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Erro ao desconectar Gmail.')
    } finally {
      setBusyAction(null)
    }
  }

  async function handleRunGmailRadar() {
    setBusyAction('gmail_radar')
    setStatusError(null)
    try {
      const res = await callEdgeFunction<{ summary?: string }>('gmail-radar', {})
      await onRefreshAll()
      onToast(res.summary || 'Radar Gmail concluído!')
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Erro no Radar Gmail.')
    } finally {
      setBusyAction(null)
    }
  }

  async function handleConnectOutlook() {
    setBusyAction('outlook_connect')
    setStatusError(null)
    try {
      const res = await callEdgeFunction<{ auth_url?: string }>('outlook-oauth', {
        redirect_origin: `${window.location.origin}${window.location.pathname}`,
      })
      if (res.auth_url) {
        window.location.href = res.auth_url
      }
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Erro ao iniciar conexão com Outlook / Hotmail.')
      setBusyAction(null)
    }
  }

  async function handleDisconnectOutlook() {
    setBusyAction('outlook_disconnect')
    setStatusError(null)
    try {
      await callEdgeFunction('manage-secrets', { action: 'disconnect_outlook' })
      await onRefreshAll()
      onToast('Outlook / Hotmail desconectado.')
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Erro ao desconectar Outlook / Hotmail.')
    } finally {
      setBusyAction(null)
    }
  }

  async function handleRunOutlookRadar() {
    setBusyAction('outlook_radar')
    setStatusError(null)
    try {
      const res = await callEdgeFunction<{ summary?: string }>('outlook-radar', {})
      await onRefreshAll()
      onToast(res.summary || 'Radar Outlook concluído!')
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Erro no Radar Outlook.')
    } finally {
      setBusyAction(null)
    }
  }

  async function handleRunJobSweep() {
    setBusyAction('job_sweep')
    setStatusError(null)
    try {
      const res = await callEdgeFunction<{ summary?: string }>('job-sweep', {
        window_days: windowDays,
      })
      await onRefreshAll()
      onToast(res.summary || 'Varredura concluída!')
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Erro na varredura.')
    } finally {
      setBusyAction(null)
    }
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Integrações, IA & Automações</h1>
        <p className="text-sm text-slate-400 mt-0.5">
          Conecte seu e-mail (Gmail ou Outlook/Hotmail), ative uso ilimitado de IA com sua própria chave Gemini (BYOK) e dispare varreduras na nuvem.
        </p>
      </div>

      {statusError && (
        <div className="text-xs px-4 py-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-200">
          {statusError}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-[#121826] border border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-300">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-white">Motor de IA (Gemini)</h2>
                  <p className="text-xs text-slate-400">Currículos ATS + análise de fit + convites LinkedIn</p>
                </div>
              </div>
              {hasCustomKey ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 px-2.5 py-1 rounded-full">
                  <CheckCircle2 className="w-3.5 h-3.5" /> BYOK Ilimitado
                </span>
              ) : (
                <span className="text-[11px] font-semibold bg-slate-800 border border-slate-700 text-slate-300 px-2.5 py-1 rounded-full">
                  Plano Gratuito
                </span>
              )}
            </div>

            {!hasCustomKey ? (
              <div className="bg-[#0b0f17] border border-slate-800 rounded-xl p-3.5 space-y-2">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-400">Uso gratuito hoje</span>
                  <span className="font-semibold text-slate-200">
                    {aiUsage.actions_count} / {FREE_DAILY_LIMIT} ações
                  </span>
                </div>
                <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-indigo-500 transition-all"
                    style={{ width: `${usedPct}%` }}
                  />
                </div>
                <p className="text-[11px] text-slate-500">
                  Quer usar sem limites? Insira abaixo sua própria chave gratuita do Google AI Studio.
                </p>
              </div>
            ) : (
              <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-3.5 text-xs text-emerald-200 flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  Sua Gemini API Key pessoal está salva em cofre privado no servidor ({aiUsage.byok_actions_count} ações BYOK hoje). Uso ilimitado ativo!
                </div>
              </div>
            )}

            <div className="space-y-2">
              <label className="text-xs font-semibold text-slate-400 flex items-center justify-between">
                <span>Sua Gemini API Key (BYOK)</span>
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-indigo-400 hover:text-indigo-300 inline-flex items-center gap-1 font-medium"
                >
                  Gerar grátis <ExternalLink className="w-3 h-3" />
                </a>
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <KeyRound className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-3" />
                  <input
                    type="password"
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                    placeholder={hasCustomKey ? '•••••••••••••••••••• (atualizar chave)' : 'AIzaSy...'}
                    className="w-full bg-[#0b0f17] border border-slate-700 rounded-lg pl-8 pr-3 py-2 text-xs text-white focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  disabled={busyAction !== null || !apiKeyInput.trim()}
                  onClick={handleSaveAiKey}
                  className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  {busyAction === 'save_key' ? 'Validando...' : 'Salvar'}
                </button>
              </div>
            </div>
          </div>

          {hasCustomKey && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleRemoveAiKey}
              className="inline-flex items-center justify-center gap-1.5 text-xs font-semibold bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 py-2 rounded-lg cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> Remover chave própria
            </button>
          )}
        </section>

        <section className="bg-[#121826] border border-slate-800 rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-300">
                  <Mail className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-white">Radar de E-mails</h2>
                  <p className="text-xs text-slate-400">Detecta entrevistas, testes e negativas automaticamente</p>
                </div>
              </div>
              {anyEmailConnected ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 px-2.5 py-1 rounded-full">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Ativo
                </span>
              ) : (
                <span className="text-[11px] font-semibold bg-slate-800 border border-slate-700 text-slate-400 px-2.5 py-1 rounded-full">
                  Desconectado
                </span>
              )}
            </div>

            <p className="text-[11px] text-slate-400">
              Acesso somente leitura para monitorar retornos de Gupy, Inhire, Greenhouse, Workday, Ashby, LinkedIn e recrutadores. Conecte Gmail, Outlook/Hotmail ou ambos.
            </p>

            <div className="bg-[#0b0f17] border border-slate-800 rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-white">Google Gmail</div>
                  <div className="text-[11px] text-slate-500">@gmail.com ou Google Workspace</div>
                </div>
                {gmailConnected ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 px-2 py-0.5 rounded-full">
                    <CheckCircle2 className="w-3 h-3" /> Conectado
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-500">Não conectado</span>
                )}
              </div>

              {gmailConnected ? (
                <>
                  <div className="text-[11px] space-y-0.5">
                    <div className="text-slate-300">
                      Conta: <strong className="text-white">{integration?.gmail_email || 'Gmail'}</strong>
                    </div>
                    <div className="text-slate-500">
                      Última sincronização:{' '}
                      {integration?.gmail_last_sync_at
                        ? new Date(integration.gmail_last_sync_at).toLocaleString('pt-BR')
                        : 'Ainda não sincronizado'}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleRunGmailRadar}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white py-1.5 px-3 rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'gmail_radar' ? 'animate-spin' : ''}`} />
                      {busyAction === 'gmail_radar' ? 'Lendo Gmail...' : 'Sincronizar Gmail'}
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleDisconnectGmail}
                      className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 py-1.5 px-3 rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      Desconectar
                    </button>
                  </div>
                </>
              ) : (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleConnectGmail}
                  className="w-full inline-flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white py-2 px-3 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5" />
                  {busyAction === 'gmail_connect' ? 'Redirecionando...' : 'Conectar Gmail (1 clique)'}
                </button>
              )}
            </div>

            <div className="bg-[#0b0f17] border border-slate-800 rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-bold text-white">Microsoft Outlook / Hotmail</div>
                  <div className="text-[11px] text-slate-500">@outlook.com, @hotmail.com, @live.com ou Microsoft 365</div>
                </div>
                {outlookConnected ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 px-2 py-0.5 rounded-full">
                    <CheckCircle2 className="w-3 h-3" /> Conectado
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-500">Não conectado</span>
                )}
              </div>

              {outlookConnected ? (
                <>
                  <div className="text-[11px] space-y-0.5">
                    <div className="text-slate-300">
                      Conta: <strong className="text-white">{integration?.outlook_email || 'Outlook'}</strong>
                    </div>
                    <div className="text-slate-500">
                      Última sincronização:{' '}
                      {integration?.outlook_last_sync_at
                        ? new Date(integration.outlook_last_sync_at).toLocaleString('pt-BR')
                        : 'Ainda não sincronizado'}
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleRunOutlookRadar}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white py-1.5 px-3 rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'outlook_radar' ? 'animate-spin' : ''}`} />
                      {busyAction === 'outlook_radar' ? 'Lendo Outlook...' : 'Sincronizar Outlook'}
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleDisconnectOutlook}
                      className="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 py-1.5 px-3 rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      Desconectar
                    </button>
                  </div>
                </>
              ) : (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleConnectOutlook}
                  className="w-full inline-flex items-center justify-center gap-2 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white py-2 px-3 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5" />
                  {busyAction === 'outlook_connect' ? 'Redirecionando...' : 'Conectar Outlook / Hotmail (1 clique)'}
                </button>
              )}
            </div>
          </div>
        </section>
      </div>

      <section className="bg-[#121826] border border-slate-800 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 max-w-2xl">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-300 shrink-0 mt-0.5">
              <Radar className="w-4 h-4" />
            </div>
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-white">Varredura de Vagas na Nuvem</h2>
              <p className="text-xs text-slate-400">
                Consulta múltiplas fontes reais em paralelo:{' '}
                <strong className="text-slate-200">
                  Himalayas, Greenhouse BR (QuintoAndar, Stone, Inter, Wellhub, VTEX, EBANX, Brex, Wildlife, RD Station), Jobicy, Remotive, RemoteOK e GitHub Vagas BR
                </strong>.
              </p>
              <p className="text-[11px] text-slate-500">
                Usa conectores diretos de portais (não consome sua chave Gemini nem cota de IA) e separa falhas/coleta das fontes dos descartes pelos seus filtros.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 bg-[#0b0f17] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-300">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={windowDays}
                onChange={(e) => setWindowDays(Number(e.target.value))}
                aria-label="Janela de tempo da varredura"
                className="bg-transparent text-xs font-semibold text-white focus:outline-none cursor-pointer"
              >
                <option value={2} className="bg-[#121826]">Últimas 48h</option>
                <option value={7} className="bg-[#121826]">Últimos 7d</option>
                <option value={14} className="bg-[#121826]">Últimos 14d</option>
                <option value={30} className="bg-[#121826]">Últimos 30d</option>
              </select>
            </label>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={handleRunJobSweep}
              className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer"
            >
              <Radar className={`w-3.5 h-3.5 ${busyAction === 'job_sweep' ? 'animate-spin' : ''}`} />
              {busyAction === 'job_sweep' ? 'Varrendo fontes...' : 'Rodar Varredura Agora'}
            </button>
          </div>
        </div>

        <div className="border-t border-slate-800 pt-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2.5">
            Histórico Recente de Execuções
          </h3>
          {sweepRuns.length === 0 ? (
            <p className="text-xs text-slate-500">Nenhuma execução na nuvem registrada ainda.</p>
          ) : (
            <div className="space-y-2.5">
              {sweepRuns.slice(0, 8).map((run) => {
                const sources = Array.isArray(run.details?.sources) ? run.details.sources : []
                const funnel = run.details?.funnel
                const totalFilterDiscards = funnel
                  ? funnel.discarded_talent_pool +
                    funnel.discarded_seniority +
                    funnel.discarded_blocked_company +
                    funnel.discarded_negative_keyword +
                    funnel.discarded_low_relevance
                  : null

                return (
                  <div
                    key={run.id}
                    className={`bg-[#0b0f17] rounded-lg px-3 py-2.5 text-xs space-y-2 border ${
                      run.status === 'error' ? 'border-rose-500/40' : 'border-slate-800'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded font-semibold text-[11px] ${
                            run.status === 'error'
                              ? 'bg-rose-500/15 text-rose-300'
                              : run.run_type === 'job_sweep'
                                ? 'bg-indigo-500/15 text-indigo-300'
                                : run.run_type === 'outlook_radar'
                                  ? 'bg-sky-500/15 text-sky-300'
                                  : 'bg-cyan-500/15 text-cyan-300'
                          }`}
                        >
                          {run.status === 'error'
                            ? 'Falha nas fontes'
                            : run.run_type === 'job_sweep'
                              ? 'Vagas'
                              : run.run_type === 'outlook_radar'
                                ? 'Outlook'
                                : 'Gmail'}
                        </span>
                        {run.details?.window_days && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] font-semibold">
                            Janela {run.details.window_days}d
                          </span>
                        )}
                        <span className="text-slate-200">{run.summary || 'Execução concluída'}</span>
                      </div>
                      <span className="text-slate-500 text-[11px]">
                        {new Date(run.created_at).toLocaleString('pt-BR')}
                      </span>
                    </div>

                    {sources.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-800/70">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 mr-1">
                          Fontes:
                        </span>
                        {sources.map((src, sIdx) => (
                          <span
                            key={sIdx}
                            title={src.error || `HTTP ${src.http_status || 200}`}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium border ${
                              src.ok
                                ? src.raw_count > 0
                                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                                  : 'bg-slate-800/70 border-slate-700 text-slate-400'
                                : 'bg-rose-500/10 border-rose-500/35 text-rose-200'
                            }`}
                          >
                            {src.ok ? (
                              <CheckCircle2 className="w-2.5 h-2.5 text-emerald-400" />
                            ) : (
                              <XCircle className="w-2.5 h-2.5 text-rose-400" />
                            )}
                            {src.source}: {src.ok ? src.raw_count : src.error || 'erro'}
                          </span>
                        ))}
                      </div>
                    )}

                    {funnel && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                        <span>
                          Coletadas (únicas): <strong className="text-slate-200">{funnel.raw_fetched_unique}</strong>
                        </span>
                        {funnel.discarded_out_of_window > 0 && (
                          <span>
                            Fora da janela: <strong className="text-amber-300">{funnel.discarded_out_of_window}</strong>
                          </span>
                        )}
                        {funnel.discarded_already_in_pipeline > 0 && (
                          <span>
                            Já no pipeline: <strong className="text-slate-300">{funnel.discarded_already_in_pipeline}</strong>
                          </span>
                        )}
                        {totalFilterDiscards !== null && totalFilterDiscards > 0 && (
                          <span
                            title={`Banco de talentos: ${funnel.discarded_talent_pool} | Senioridade: ${funnel.discarded_seniority} | Empresas bloqueadas: ${funnel.discarded_blocked_company} | Termos negativos: ${funnel.discarded_negative_keyword} | Baixa aderência: ${funnel.discarded_low_relevance}`}
                            className="inline-flex items-center gap-1"
                          >
                            <AlertTriangle className="w-3 h-3 text-amber-400" />
                            Filtros descartaram: <strong className="text-amber-200">{totalFilterDiscards}</strong>
                          </span>
                        )}
                        <span>
                          Aprovadas: <strong className="text-emerald-300">{funnel.approved}</strong>
                        </span>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
