import { database, uid } from '../scripts/harness.mjs'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, existsSync, mkdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
async function restoreDrill(source) {
  // Both handles come from this process's newly initialized local clusters.
  const target = await database()
  try {
    const tables = [
      'auth.users',
      ...[
        'settings',
        'profiles',
        'sample_needs',
        'roles',
        'categories',
        'locations',
        'rules',
        'organizations',
        'applications',
        'memberships',
        'reviews',
        'needs',
        'versions',
        'items',
        'payments',
        'contributions',
        'events',
        'media',
        'updates',
        'cases',
        'notifications',
        'saved',
        'audit',
        'receipts',
      ].map((t) => 'app.' + t),
    ]
    await target.query('truncate ' + tables.join(','))
    for (const table of tables) {
      const snapshot = async (conn) =>
        (
          await conn.query(
            "select coalesce(json_agg(x order by to_jsonb(x)::text)::text,'[]') dump from " + table + ' x',
          )
        ).rows[0].dump
      const rows = await snapshot(source)
      await target.query(
        'insert into ' +
          table +
          ' overriding system value select * from json_populate_recordset(null::' +
          table +
          ',$1)',
        [rows],
      )
      assert.equal(await snapshot(target), rows, table)
    }
    for (const [table, col] of [
      ['needs', 'ref'],
      ['audit', 'id'],
    ])
      await target.query(
        "select setval(pg_get_serial_sequence('app." +
          table +
          "','" +
          col +
          "'),(select max(" +
          col +
          ') from app.' +
          table +
          '))',
      )
    assert.deepEqual(await source.read(null, false, 'needs'), await target.read(null, false, 'needs'))
    console.log(`Restored and compared ${tables.length} local tables in a fresh database`)
  } finally {
    await target.stop()
  }
}
async function pgTap(db) {
  const zip = '.local/tap.zip'
  if (!existsSync(zip))
    execFileSync('curl', ['-fsSL', 'https://api.pgxn.org/dist/pgtap/1.3.3/pgtap-1.3.3.zip', '-o', zip])
  assert.equal(
    createHash('sha256').update(readFileSync(zip)).digest('hex'),
    '64f38f994d92435a7277327ef153e9cd1531fa8e0990e7d6c06dda448c7d41f3',
  )
  mkdirSync('.local/tap', { recursive: true })
  const path = 'pgtap-1.3.3/sql/pgtap.sql.in'
  if (process.platform === 'win32') execFileSync('tar', ['-xf', zip, '-C', '.local/tap', path])
  else execFileSync('unzip', ['-oq', zip, path, '-d', '.local/tap'])
  await db.query(
    readFileSync('.local/tap/' + path, 'utf8')
      .replaceAll('__VERSION__', '1.3')
      .replaceAll('__OS__', process.platform),
  )
  const result = await db.query(readFileSync('tests/policy.sql', 'utf8'))
  const lines = result.flatMap((r) => r.rows.map((row) => Object.values(row)[0]))
  console.log(lines.join('\n'))
  assert.equal(lines.filter((x) => x.startsWith('ok ')).length, 12)
}
const db = await database()
const act = (i, op, p = {}, key) => db.write(uid(i), [3, 4, 6].includes(i), op, p, key)
const get = (i, section, f) => db.read(i ? uid(i) : null, [3, 4, 6].includes(i), section, f)
const sql = async (q, args) => (await db.query(q, args)).rows
const deny = (promise, code) => assert.rejects(promise, (e) => e.message === code)
try {
  await pgTap(db)
  const client = await db.pool.connect()
  try {
    await client.query('begin')
    await client.query(
      "insert into app.sample_needs values ($1,1,'Sample desks','Education','Kandy','Kandy','Desks','Goods','sets',30,'Fictional example')",
      [uid(1)],
    )
    await client.query('set local role authenticated')
    const samples = async (id) => {
      await client.query("select set_config('request.jwt.claim.sub',$1,true)", [uid(id)])
      return (await client.query('select public.sample_needs() as rows')).rows[0].rows
    }
    assert.deepEqual(await samples(2), [])
    const own = await samples(1)
    assert.equal(own.length, 1)
    assert.equal(own[0].title, 'Sample desks')
    assert.ok(!('owner' in own[0]))
    await client.query('set local role anon')
    await assert.rejects(client.query('select public.sample_needs()'), /permission denied/)
  } finally {
    await client.query('rollback')
    client.release()
  }
  await assert.rejects(db.query('set role anon; select * from app.profiles'), /permission denied/)
  await db.query('reset role')
  await deny(get(0, 'mine'), 'FORBIDDEN')
  await deny(get(1, 'admin'), 'FORBIDDEN')
  await deny(db.write(uid(4), false, 'role', { id: uid(1), role: 'admin' }), 'FORBIDDEN')
  await deny(act(6, 'role', { id: uid(1), role: 'admin' }), 'FORBIDDEN')
  await deny(act(3, 'suspend', { id: uid(2), value: true }), 'FORBIDDEN')
  assert.equal((await get(0, 'needs')).length, 6)
  assert.equal((await get(0, 'needs', { q: 'desks', district: 'Kandy', kind: 'Goods' })).length, 1)
  assert.equal((await get(0, 'needs', { page: 1 })).length, 0)
  assert.equal((await get(0, 'needs', { priority: 'Urgent' }))[0].priority, 'Urgent')
  assert.equal((await get(1, 'mine')).length, 0)
  await act(1, 'profile', { name: 'Test Member', language: 'en', role: 'super_admin' })
  assert.equal((await get(1, 'context')).role, null)
  const { id: app } = await act(1, 'apply', {
    kind: 'School',
    name: 'Fictional School',
    reference: 'RG-1',
    contact: 'Desk number',
    statement: 'Test coordinator',
  })
  await deny(act(1, 'submit', { id: app }), 'EVIDENCE_REQUIRED')
  const superseded = crypto.randomUUID()
  await act(1, 'file', { id: superseded, purpose: 'authorization', application: app })
  await deny(act(5, 'retire_file', { id: superseded }), 'FORBIDDEN')
  await act(1, 'retire_file', { id: superseded })
  await deny(act(1, 'submit', { id: app }), 'EVIDENCE_REQUIRED')
  const file = crypto.randomUUID()
  await act(1, 'file', { id: file, purpose: 'authorization', application: app })
  await act(1, 'submit', { id: app })
  assert.equal((await get(5, 'applications')).length, 0)
  for (const i of [null, 5, 3, 1]) {
    const path = (await sql('select public.media_path($1,$2,$3) path', [i ? uid(i) : null, false, file]))[0]
      .path
    assert.equal(Boolean(path), i === 1)
  }
  const review = { id: app, status: 'reviewing', notes: 'Internal criteria', reason: 'Checking' }
  await act(4, 'role', { id: uid(1), role: 'moderator' })
  await deny(db.write(uid(1), true, 'verify', review), 'FORBIDDEN')
  await act(4, 'role', { id: uid(1), role: 'member' })
  await deny(db.write(uid(3), false, 'verify', review), 'FORBIDDEN')
  await act(3, 'verify', review)
  await deny(act(3, 'verify', { ...review, status: 'approved' }), 'CHECK_REQUIRED')
  await act(3, 'verify', { ...review, status: 'approved', independent: true })
  assert.equal((await get(1, 'applications'))[0].reviews, null)
  const item = { label: 'Desks', unit: 'sets', target: 10, kind: 'Goods' }
  const draft = {
    application: app,
    title: 'Classroom desks',
    category: 'Education',
    description: 'A test school needs desks',
    justification: 'Empty rooms',
    district: 'Kandy',
    location: 'Town',
    arrangements: 'Pickup here',
    priority: 'Standard',
    deadline: new Date(Date.now() + 864000000).toISOString().slice(0, 10),
    items: [item, { label: 'Teaching', unit: 'hours', target: 5, kind: 'Services' }],
  }
  await deny(act(5, 'draft', draft), 'FORBIDDEN')
  await deny(
    act(1, 'draft', { ...draft, items: [{ ...item, kind: 'Money', unit: 'LKR cents' }] }),
    'MONEY_DISABLED',
  )
  const { id } = await act(1, 'draft', draft)
  const visible = async () => (await get(0, 'needs', { id }))[0]
  assert.equal(await visible(), undefined)
  const publish = { id, status: 'published', reason: 'Checked' }
  await deny(act(3, 'transition', publish), 'INVALID_STATE')
  await act(1, 'transition', { id, status: 'pending' })
  await deny(act(1, 'transition', publish), 'FORBIDDEN')
  assert.equal(await visible(), undefined)
  await act(3, 'transition', publish)
  assert.equal((await visible()).application, undefined)
  await act(1, 'draft', { ...draft, id, title: 'Classroom furniture' })
  assert.equal(await visible(), undefined)
  await act(1, 'transition', { id, status: 'pending' })
  await act(3, 'transition', publish)
  assert.equal((await sql('select * from app.versions where need=$1', [id])).length, 2)
  console.log('Verification, visibility, authorization and revisions passed')
  const n = await visible(),
    key = crypto.randomUUID(),
    p = { item: n.items.find((i) => i.unit === 'sets').id, qty: 7 }
  await deny(act(2, 'pledge', { ...p, qty: 11 }), 'CAPACITY')
  const [a, b] = await Promise.all([act(2, 'pledge', p, key), act(2, 'pledge', p, key)])
  assert.deepEqual(a, b)
  await deny(act(2, 'pledge', { ...p, qty: 5 }, key), 'KEY_REUSED')
  const c = await act(5, 'pledge', p)
  const one = async () => (await visible()).items.find((i) => i.id === p.item)
  assert.equal((await one()).pledged, 14)
  const attempts = await Promise.allSettled([a, c].map((o) => act(1, 'move', { ...o, status: 'accepted' })))
  assert.equal(attempts.filter((r) => r.status === 'fulfilled').length, 1)
  const index = attempts.findIndex((r) => r.status === 'fulfilled'),
    winner = [a, c][index],
    donor = [2, 5][index]
  assert.equal(attempts[1 - index].reason.message, 'CAPACITY')
  assert.equal((await one()).remaining, 3)
  await deny(act(1, 'move', { ...winner, status: 'confirmed' }), 'INVALID_STATE')
  await act(donor, 'move', { ...winner, status: 'scheduled', schedule: new Date(Date.now() + 3600000) })
  await act(donor, 'move', { ...winner, status: 'delivered' })
  assert.equal((await visible()).progress, 0)
  await act(1, 'move', { ...winner, status: 'confirmed' })
  assert.equal((await visible()).progress, 35)
  assert.equal((await one()).confirmed, 7)
  await act(1, 'move', { ...[a, c][1 - index], status: 'declined' })
  const second = await act(5, 'pledge', { ...p, qty: 3 })
  await act(1, 'move', { ...second, status: 'accepted' })
  await act(5, 'move', { ...second, status: 'disputed', body: 'Damaged' })
  await act(3, 'move', { ...second, status: 'confirmed', reason: 'Resolved after replacement' })
  assert.equal((await one()).remaining, 0)
  await act(2, 'save', { id, saved: true })
  assert.equal((await get(2, 'saved')).length, 1)
  await act(2, 'case', { id, kind: 'report', reason: 'Fraud', body: 'Check address' })
  const ticket = (await get(3, 'cases')).find((r) => r.kind === 'report')
  await act(3, 'resolve', { id: ticket.id, status: 'investigating', reason: 'Checking' })
  await act(3, 'resolve', { id: ticket.id, status: 'resolved', reason: 'Reviewed' })
  await act(4, 'settings', { offers: false })
  const other = { item: n.items.find((i) => i.unit === 'hours').id, qty: 5 }
  await deny(act(2, 'pledge', other), 'UNAVAILABLE')
  await act(4, 'settings', { offers: true })
  await act(4, 'suspend', { id: uid(1), value: true })
  assert.equal(await visible(), undefined)
  await act(4, 'suspend', { id: uid(1), value: false })
  await act(4, 'organization', { id: n.org, value: false })
  assert.equal(await visible(), undefined)
  await act(4, 'organization', { id: n.org, value: true })
  const last = await act(5, 'pledge', other)
  for (const [i, status] of [
    [1, 'accepted'],
    [5, 'delivered'],
    [1, 'confirmed'],
  ])
    await act(i, 'move', { ...last, status })
  assert.equal((await visible()).status, 'fulfilled')
  await deny(act(3, 'transition', { id, status: 'completed', reason: 'Checked' }), 'EVIDENCE_REQUIRED')
  await act(1, 'file', { id: crypto.randomUUID(), purpose: 'completion', need: id })
  await act(3, 'transition', { id, status: 'completed', reason: 'Checked' })
  assert.equal((await visible()).progress, 100)
  await restoreDrill(db)
  await act(3, 'transition', { id, status: 'suspended', reason: 'Recheck' })
  assert.equal(await visible(), undefined)
  assert.equal((await get(2, 'saved')).length, 0)
  await sql("update app.applications set expires=now()-interval '1 day' where owner=$1", [uid(2)])
  assert.equal((await get(0, 'needs')).length, 0)
  await sql('select app.expire()')
  assert.equal((await get(2, 'applications'))[0].status, 'expired')
  const del = await act(5, 'case', { kind: 'deletion', body: 'Please erase my account', reason: 'deletion' })
  await deny(act(3, 'resolve', { ...del, status: 'investigating', reason: 'Checking' }), 'FORBIDDEN')
  await act(4, 'resolve', { ...del, status: 'investigating', reason: 'Checking' })
  const erased = await act(4, 'resolve', {
    ...del,
    status: 'resolved',
    reason: 'Verified request',
    erase: true,
  })
  assert.equal(erased.erase_id, uid(5))
  await deny(act(5, 'profile', { name: 'Revival', language: 'en' }), 'SUSPENDED')
  await act(1, 'read')
  assert.equal((await get(1, 'context')).unread, 0)
  console.log('Concurrency, idempotency, mixed units, dispute, completion, suspension and expiry passed')
} finally {
  await db.stop()
}
