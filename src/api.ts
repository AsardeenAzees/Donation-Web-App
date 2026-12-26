import { createClient } from '@supabase/supabase-js'
import { QueryClient, useQuery } from '@tanstack/react-query'
import { createContext, useContext } from 'react'
import type { Database, Json } from './database'
import type { Context } from './model'
export const env = import.meta.env
export const demo =
  import.meta.env.DEV && (import.meta.env.MODE === 'demo' || import.meta.env.MODE === 'test')
export const brand = env.VITE_BRAND || 'Karuna'
export const supa =
  demo || import.meta.env.SSR
    ? null
    : createClient<Database>(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, {
        auth: { flowType: 'pkce', detectSessionInUrl: true },
      })
export const cache = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 0,
      gcTime: 0,
      refetchOnWindowFocus: 'always',
      refetchInterval: 60000,
      networkMode: 'always',
    },
  },
})
export const Account = createContext<Context | null>(null)
export const useAccount = () => useContext(Account)!
export const asDemo = () => Number(sessionStorage.getItem('as'))
export type Payload = Record<string, unknown>
export const messages: Record<string, string> = {
  KEY_REUSED: 'This retry differs from the original submission. Refresh before trying again.',
  ERASURE_PENDING: 'The profile was disabled. Auth deletion requires operator follow-up.',
  SESSION: 'Your session expired. Sign in again.',
  UNAVAILABLE: 'This request is no longer accepting contributions.',
  FORBIDDEN: 'You do not have permission for this action.',
  CHECK_REQUIRED: 'Complete the independent verification checks first.',
  EVIDENCE_REQUIRED: 'Attach the required evidence first.',
  CAPACITY: 'The available quantity has changed. Check remaining capacity.',
  ACTIVE_OFFERS: 'Resolve active contributions before making this change.',
  ITEM_LOCKED: 'Existing items with contributions can only increase their targets.',
  PUBLICATION_BLOCKED: 'Publication is paused or eligibility expired.',
  INVALID_STATE: 'This action is unavailable at the current stage.',
  MONEY_DISABLED: 'Money is disabled.',
  SUSPENDED: 'This account is suspended.',
  ACCEPT_TERMS: 'Review and accept the terms and privacy policy.',
  INVALID_INPUT: 'Check the fields and try again.',
  RATE_LIMIT: 'Too many submissions. Please try again later.',
  FILE_LIMIT: 'Check the file size and attachment limit.',
  CAPTCHA: 'Verification expired. Please try again.',
  INVALID_IMAGE: 'Use a valid JPEG under 2 MB and 3 megapixels.',
  STORAGE: 'Storage is unavailable. Please retry later.',
  AUTH: 'Sign-in failed or was cancelled. Check your credentials and try again.',
  NETWORK: 'Connection interrupted. Check the current status before retrying.',
  SERVICE: 'The service could not complete this action. Please try again.',
}
export function explain(e: unknown) {
  const [code, trace] = (e instanceof Error ? e.message : 'SERVICE').split('|')
  return (messages[code] || messages.SERVICE) + (trace ? ' Reference ' + trace : '')
}
export async function exchange<T>(body: Payload): Promise<T> {
  const session = await supa?.auth.getSession()
  if (session?.error) throw Error('SESSION')
  const token = session?.data.session?.access_token
  const res = await fetch(demo ? '/demo' : env.VITE_SUPABASE_URL + '/functions/v1/exchange', {
    method: 'POST',
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      ...(!demo ? { apikey: env.VITE_SUPABASE_PUBLISHABLE_KEY } : {}),
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: JSON.stringify(demo ? { ...body, as: asDemo() } : body),
    signal: AbortSignal.timeout(18000),
  }).catch(() => {
    throw Error('NETWORK')
  })
  const data = await res.json()
  if (!res.ok || data.error) throw Error((data.error || 'SERVICE') + (data.trace ? '|' + data.trace : ''))
  return data
}
export async function read<T>(section: string, f: Payload = {}): Promise<T> {
  if (!supa) return exchange({ section, f })
  const { data, error } = await supa
    .rpc('browse', { section, f: f as Json })
    .abortSignal(AbortSignal.timeout(12000))
  if (error) throw Error(error.code === 'PGRST301' ? 'SESSION' : 'SERVICE')
  return data as T
}
export function useData<T>(section: string, f: Payload = {}) {
  const user = useAccount()
  return useQuery({ queryKey: [section, f, user?.userId, user?.staff], queryFn: () => read<T>(section, f) })
}
