import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { rmSync, mkdirSync } from 'node:fs'
import pg from 'pg'
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', windowsHide: true }).trim()
export const uid = (i) => '00000000-0000-4000-8000-00000000000' + i
export async function database(image = 'postgres:16-alpine') {
  const password = randomBytes(20).toString('hex')
  let port, stop, id
  if (process.env.USE_DOCKER === 'true') {
    id = docker('run', '--rm', '-d', '-e', 'POSTGRES_PASSWORD=' + password, '-p', '127.0.0.1::5432', image)
    stop = () => {
      try {
        docker('stop', '-t', '1', id)
      } catch {
        console.error('Check disposable container', id)
      }
    }
    process.once('exit', stop)
    port = Number(docker('port', id, '5432/tcp').split(':').pop())
  } else {
    const { default: Embedded } = await import('embedded-postgres')
    port = 30000 + Math.floor(Math.random() * 20000)
    mkdirSync('.local', { recursive: true })
    const databaseDir = '.local/db-' + crypto.randomUUID()
    const server = new Embedded({
      databaseDir,
      user: 'postgres',
      password,
      port,
      persistent: false,
      authMethod: 'scram-sha-256',
      onLog: () => {},
    })
    await server.initialise()
    if (process.platform === 'win32') {
      const { pg_ctl } = await import('@embedded-postgres/windows-x64')
      const ctl = (...args) =>
        execFileSync(pg_ctl, ['-D', databaseDir, '-w', ...args], { windowsHide: true, stdio: 'ignore' })
      ctl('start', '-l', databaseDir + '/server.log', '-o', '-h 127.0.0.1 -p ' + port)
      stop = () => {
        ctl('stop', '-m', 'fast')
        rmSync(databaseDir, { recursive: true, force: true, maxRetries: 4 })
      }
      process.once('exit', stop)
    } else {
      await server.start()
      stop = () => server.stop()
    }
  }
  process.once('SIGINT', () => process.exit())
  process.once('SIGTERM', () => process.exit())
  const pool = new pg.Pool({
    port,
    user: 'postgres',
    host: '127.0.0.1',
    database: 'postgres',
    password,
    connectionTimeoutMillis: 3000,
  })
  for (let n = 0; n < 80; n++) {
    try {
      await pool.query('select 1')
      break
    } catch {
      await sleep(400)
    }
  }
  const query = (sql, args) => pool.query(sql, args)
  await query(`create role anon;create role authenticated;create role service_role;
 create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('aal',current_setting('request.jwt.claim.aal',true)) $$;
 create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit int,allowed_mime_types text[]);`)
  for (const file of readdirSync('supabase/migrations').sort())
    await query(readFileSync('supabase/migrations/' + file, 'utf8'))
  await query(readFileSync('scripts/fixtures.sql', 'utf8'))
  async function read(actor, assured, section, f = {}) {
    const c = await pool.connect()
    try {
      await c.query('begin')
      await c.query(actor ? 'set local role authenticated' : 'set local role anon')
      await c.query(
        "select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claim.aal',$2,true)",
        [actor || '', assured ? 'aal2' : 'aal1'],
      )
      return (await c.query('select public.browse($1,$2) value', [section, f])).rows[0].value
    } finally {
      await c.query('rollback')
      c.release()
    }
  }
  const write = async (actor, assured, op, p, nonce = crypto.randomUUID()) =>
    (await query('select public.command($1,$2,$3,$4,$5) value', [actor, assured, op, p, nonce])).rows[0].value
  return {
    read,
    write,
    query,
    pool,
    id,
    stop: async () => {
      await pool.end()
      process.off('exit', stop)
      await stop()
    },
  }
}
