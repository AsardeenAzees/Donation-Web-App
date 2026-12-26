import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
const site = new URL(process.argv[2])
assert.equal(site.protocol, 'https:')
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
assert.ok(key?.startsWith('sb_publishable_'))
async function check() {
  for (const path of ['/', '/needs', '/login', '/trust', '/auth?probe=1', '/dashboard']) {
    const html = await fetch(new URL(path, site), { redirect: 'manual', signal: AbortSignal.timeout(12000) })
    assert.equal(
      html.status,
      200,
      `${path} must load directly. Received HTTP ${html.status}. Check _redirects.`,
    )
    assert.match(html.headers.get('content-security-policy') || '', /frame-ancestors 'none'/)
    assert.match(await html.text(), /id="root"/)
  }
  const result = await fetch(new URL('/rest/v1/rpc/browse', process.env.VITE_SUPABASE_URL), {
    method: 'POST',
    headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ section: 'needs', f: {} }),
    signal: AbortSignal.timeout(12000),
  })
  assert.equal(result.status, 200)
  const rows = await result.json()
  assert.ok(
    Array.isArray(rows) &&
      rows.length <= 13 &&
      rows.every((n) => !n.application && !n.reason && !n.payment && !n.demo_image),
  )
  // Browsers preflight authenticated profile saves before sending the POST.
  // A direct server-side POST alone cannot detect blocked browser requests.
  const url = new URL('/functions/v1/exchange', process.env.VITE_SUPABASE_URL)
  const requested = ['authorization', 'apikey', 'content-type']
  const preflight = await fetch(url, {
    method: 'OPTIONS',
    headers: {
      Origin: site.origin,
      'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': requested.join(', '),
    },
    signal: AbortSignal.timeout(18000),
    redirect: 'error',
  })
  if (preflight.status === 404)
    throw new Error('Missing Supabase exchange function. Check the deployment target.')
  assert.ok(preflight.ok, `Profile preflight returned HTTP ${preflight.status}. Check SITE_ORIGIN.`)
  assert.equal(preflight.headers.get('access-control-allow-origin'), site.origin, 'Wrong SITE_ORIGIN')
  const allowed = (preflight.headers.get('access-control-allow-headers') ?? '').toLowerCase().split(/\s*,\s*/)
  for (const name of requested) assert.ok(allowed.includes(name), `Profile preflight blocked ${name}`)
  const edge = await fetch(url, {
    method: 'POST',
    headers: { apikey: key, Origin: site.origin, 'Content-Type': 'application/json' },
    body: '{}',
    signal: AbortSignal.timeout(18000),
  })
  assert.equal(edge.headers.get('access-control-allow-origin'), site.origin)
  assert.equal(edge.status, 401)
  assert.equal((await edge.json()).error, 'SESSION')
}
for (let i = 0; i < 4; i++) {
  try {
    await check()
    console.log('Read-only smoke checks passed')
    break
  } catch (error) {
    if (i === 3) throw error
    await sleep(6000)
  }
}
