import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { Lock, Mail, Sparkles } from 'lucide-react'

interface Props {
  isRecoveryMode: boolean
  onRecoveryComplete: () => void
}

export function AuthView({ isRecoveryMode, onRecoveryComplete }: Props) {
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [alert, setAlert] = useState<{ type: 'error' | 'ok'; msg: string } | null>(null)

  const redirectUrl = `${window.location.origin}${window.location.pathname}`

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setAlert(null)
    setLoading(true)
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (error) throw error
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: redirectUrl },
        })
        if (error) throw error
        if (!data.session) {
          setAlert({
            type: 'ok',
            msg: 'Conta criada! Verifique sua caixa de entrada para confirmar o e-mail e iniciar seu onboarding.',
          })
        }
      }
    } catch (err) {
      setAlert({ type: 'error', msg: err instanceof Error ? err.message : 'Erro ao autenticar.' })
    } finally {
      setLoading(false)
    }
  }

  async function handleForgot() {
    setAlert(null)
    if (!email.trim()) {
      setAlert({ type: 'error', msg: 'Digite seu e-mail acima antes de solicitar a recuperação.' })
      return
    }
    setLoading(true)
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: redirectUrl,
      })
      if (error) throw error
      setAlert({
        type: 'ok',
        msg: `E-mail de recuperação enviado para ${email.trim()}. Abra o link recebido para redefinir sua senha.`,
      })
    } catch (err) {
      setAlert({ type: 'error', msg: err instanceof Error ? err.message : 'Erro ao enviar e-mail.' })
    } finally {
      setLoading(false)
    }
  }

  async function handleRecoverySubmit(e: FormEvent) {
    e.preventDefault()
    setAlert(null)
    if (newPassword !== confirmPassword) {
      setAlert({ type: 'error', msg: 'As senhas não coincidem.' })
      return
    }
    setLoading(true)
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword })
      if (error) throw error
      if (window.history.replaceState) {
        window.history.replaceState({}, document.title, window.location.pathname)
      }
      onRecoveryComplete()
    } catch (err) {
      setAlert({ type: 'error', msg: err instanceof Error ? err.message : 'Erro ao atualizar senha.' })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-[#121826] border border-slate-800 rounded-2xl p-8 shadow-2xl">
        <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-300 bg-indigo-500/15 px-3 py-1 rounded-full mb-4">
          <Sparkles className="w-3.5 h-3.5" />
          CareerOS • Inteligência de Carreira
        </div>

        <h1 className="text-2xl font-bold text-slate-50 mb-1">
          {isRecoveryMode ? 'Definir nova senha' : 'Seu CRM de Carreira'}
        </h1>
        <p className="text-sm text-slate-400 mb-6">
          {isRecoveryMode
            ? 'Link validado! Escolha uma nova senha para acessar sua conta.'
            : mode === 'login'
              ? 'Pipeline Kanban, varredura de vagas, radar de e-mails (Gmail e Outlook) e networking com IA.'
              : 'Crie sua conta gratuita com qualquer e-mail e configure seu perfil em 4 passos rápidos.'}
        </p>

        {!isRecoveryMode && (
          <div className="grid grid-cols-2 gap-1.5 bg-[#0b0f17] p-1 rounded-xl border border-slate-800 mb-5">
            <button
              type="button"
              onClick={() => { setMode('login'); setAlert(null) }}
              className={`py-2 rounded-lg text-sm font-semibold transition ${
                mode === 'login' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => { setMode('signup'); setAlert(null) }}
              className={`py-2 rounded-lg text-sm font-semibold transition ${
                mode === 'signup' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Criar Conta
            </button>
          </div>
        )}

        {alert && (
          <div
            className={`text-xs px-3.5 py-2.5 rounded-lg mb-4 border ${
              alert.type === 'ok'
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
            }`}
          >
            {alert.msg}
          </div>
        )}

        {isRecoveryMode ? (
          <form onSubmit={handleRecoverySubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1.5">Nova senha</label>
              <input
                type="password"
                minLength={6}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full bg-[#0b0f17] border border-slate-700/80 rounded-lg px-3 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1.5">Confirmar nova senha</label>
              <input
                type="password"
                minLength={6}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repita a nova senha"
                className="w-full bg-[#0b0f17] border border-slate-700/80 rounded-lg px-3 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold py-2.5 rounded-lg text-sm transition cursor-pointer"
            >
              {loading ? 'Salvando...' : 'Salvar nova senha'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1.5">E-mail</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="seu@email.com"
                  className="w-full bg-[#0b0f17] border border-slate-700/80 rounded-lg pl-9 pr-3 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1.5">Senha</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-3" />
                <input
                  type="password"
                  minLength={6}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Mínimo 6 caracteres"
                  className="w-full bg-[#0b0f17] border border-slate-700/80 rounded-lg pl-9 pr-3 py-2.5 text-sm text-white focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold py-2.5 rounded-lg text-sm transition cursor-pointer"
            >
              {loading ? 'Aguarde...' : mode === 'login' ? 'Entrar no CareerOS' : 'Criar conta gratuita'}
            </button>

            {mode === 'login' && (
              <button
                type="button"
                disabled={loading}
                onClick={handleForgot}
                className="w-full bg-slate-800/80 hover:bg-slate-800 border border-slate-700 text-slate-300 font-medium py-2 rounded-lg text-xs transition cursor-pointer"
              >
                Esqueci minha senha
              </button>
            )}
          </form>
        )}
      </div>
    </div>
  )
}
