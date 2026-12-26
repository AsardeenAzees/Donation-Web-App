import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'
const site = new URL(process.argv[2])
assert.equal(site.protocol, 'https:')
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
assert.ok(key?.startsWith('sb_publishable_'))
async function check() {
  for (const path of ['/', '/needs', '/login', '/trust']) {
    const html = await fetch(new URL(path, site), { redirect: 'error', signal: AbortSignal.timeout(12000) })
    assert.equal(html.status, 200)
    assert.match(html.headers.get('content-security-policy') || '', /frame-ancestors 'none'/)
    assert.match(await html.text(), /id="root"/)
  }
  const result = await fetch(new URL('/rest/v1/rpc/browse', process.env.VITE_SUPABASE_URL), {
    method: 'POST',
    headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ section: 'needs', f: {} }),
  })
  assert.equal(result.status, 200)
  const rows = await result.json()
  assert.ok(
    Array.isArray(rows) &&
      rows.length <= 13 &&
      rows.every((n) => !n.application && !n.reason && !n.payment && !n.demo_image),
  )
  const edge = await fetch(new URL('/functions/v1/exchange', process.env.VITE_SUPABASE_URL), {
    method: 'POST',
    headers: { apikey: key, Origin: site.origin, 'Content-Type': 'application/json' },
    body: '{}',
  })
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
