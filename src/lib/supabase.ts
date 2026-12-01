import { createClient } from '@supabase/supabase-js'

export const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || 'https://exnbveuuwfmzzwzrxmfw.supabase.co'

export const SUPABASE_PUBLISHABLE_KEY =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  'sb_publishable_TN39__8pWx3H4N4mYBpC6A_FxZOyduL'

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)

export async function callEdgeFunction<T = Record<string, unknown>>(
  name: string,
  body: Record<string, unknown>,
  timeoutMs = 50_000,
): Promise<T> {
  const sessionPromise = supabase.auth.getSession()
  const sessionTimeout = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error('Sessão demorou para responder. Recarregue a página (Ctrl + F5) e tente novamente.')), 8_000),
  )
  const { data: sessionData } = await Promise.race([sessionPromise, sessionTimeout])
  const token = sessionData.session?.access_token
  if (!token) throw new Error('Sessão expirada. Faça login novamente.')

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  let res: Response
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/${name}`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    })
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(`Tempo limite excedido (${Math.round(timeoutMs / 1000)}s) ao aguardar resposta da IA. Tente novamente.`)
    }
    throw err
  } finally {
    clearTimeout(timer)
  }

  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data?.error || `Erro na função ${name} (${res.status})`)
  }
  return data as T
}
