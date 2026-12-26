import { createClient } from 'npm:@supabase/supabase-js@2.121.0'
import jpeg from 'npm:jpeg-js@0.4.4'
const env = (key: string) => Deno.env.get(key) ?? ''
const origin = env('SITE_ORIGIN')
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
  auth: { persistSession: false, autoRefreshToken: false },
})
const bucket = db.storage.from('evidence')
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
Deno.serve(async (req) => {
  const trace = crypto.randomUUID()
  const headers = {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json',
  }
  const reply = (data: unknown, status = 200) => new Response(JSON.stringify(data), { headers, status })
  const fail = (error: string, status = 400) => {
    console.warn(JSON.stringify({ trace, status, error }))
    return reply({ error, trace }, status)
  }
  if (!origin || req.headers.get('origin') !== origin) return fail('FORBIDDEN', 403)
  if (req.method === 'OPTIONS') return new Response(null, { headers })
  if (req.method !== 'POST' || !req.headers.get('content-type')?.includes('application/json'))
    return fail('INVALID_INPUT')
  try {
    const token = req.headers.get('authorization')?.replace(/^Bearer /, '')
    let actor: string | null = null,
      assured = false
    if (token) {
      const { data, error } = await db.auth.getUser(token)
      if (error || !data.user) return fail('SESSION', 401)
      actor = data.user.id
      // Only decode the same access token after verification with Auth.
      const claims = JSON.parse(atob(token.split('.')[1].replaceAll('-', '+').replaceAll('_', '/')))
      if (claims.sub !== actor || claims.role !== 'authenticated' || claims.is_anonymous)
        return fail('SESSION', 401)
      assured = claims.aal === 'aal2'
    }
    const len = Number(req.headers.get('content-length'))
    if (len > 2900000 || !req.body) return fail('FILE_LIMIT')
    const reader = req.body.getReader()
    const decoder = new TextDecoder()
    let count = 0,
      body = ''
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      count += value.length
      if (count > 2900000) {
        await reader.cancel()
        return fail('FILE_LIMIT')
      }
      body += decoder.decode(value, { stream: true })
    }
    const { op, p, nonce, captcha, file, media } = JSON.parse(body + decoder.decode())
    if (media) {
      if (!uuid.test(media)) return fail('INVALID_INPUT')
      const { data: path, error } = await db.rpc('media_path', { actor, assured, file_id: media })
      if (error || !path) return fail('FORBIDDEN', 403)
      const { data, error: sign } = await bucket.createSignedUrl(path, 45)
      return sign ? fail('STORAGE', 503) : reply({ url: data.signedUrl })
    }
    if (!actor) return fail('SESSION', 401)
    if (!uuid.test(nonce) || !p || typeof op !== 'string' || op.length > 32) return fail('INVALID_INPUT')
    if (['profile', 'apply', 'case', 'draft', 'pledge', 'file'].includes(op)) {
      if (typeof captcha !== 'string' || captcha.length > 2048 || !env('TURNSTILE_SECRET'))
        return fail('CAPTCHA')
      const verify = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        body: new URLSearchParams({ secret: env('TURNSTILE_SECRET'), response: captcha }),
        signal: AbortSignal.timeout(6000),
      })
      const check = await verify.json()
      if (!check.success || check.hostname !== new URL(origin).hostname) return fail('CAPTCHA')
    }
    let path = ''
    if (op === 'file') {
      if (typeof file !== 'string' || !uuid.test(p.id) || p.id !== nonce) return fail('INVALID_INPUT')
      let clean: Uint8Array
      try {
        const bytes = Uint8Array.from(atob(file), (c) => c.charCodeAt(0))
        if (bytes.length > 2097152 || bytes[0] !== 255 || bytes[1] !== 216) throw Error()
        const image = jpeg.decode(bytes, {
          useTArray: true,
          maxResolutionInMP: 3,
          maxMemoryUsageInMB: 48,
          tolerantDecoding: false,
        })
        clean = new Uint8Array(
          jpeg.encode({ width: image.width, height: image.height, data: image.data }, 85).data,
        )
      } catch {
        return fail('INVALID_IMAGE')
      }
      path = actor + '/' + nonce + '.jpg'
      const { error } = await bucket.upload(path, clean, { contentType: 'image/jpeg', upsert: false })
      if (error && String('statusCode' in error ? error.statusCode : '') !== '409')
        return fail('STORAGE', 503)
      if (error) path = ''
    }
    const { data, error } = await db.rpc('command', { actor, assured, op, p, nonce })
    if (error) {
      if (path && error.code === 'P0001') await bucket.remove([path])
      return fail(
        error.code === 'P0001' && /^[A-Z_]+$/.test(error.message)
          ? error.message
          : error.code.startsWith('2')
            ? 'INVALID_INPUT'
            : 'SERVICE',
      )
    }
    if (data?.erase_id) {
      const { error: deletion } = await db.auth.admin.deleteUser(data.erase_id, true)
      if (deletion && deletion.status !== 404) return fail('ERASURE_PENDING', 503)
    }
    return reply({ id: data.id })
  } catch {
    return fail('SERVICE', 503)
  }
})
