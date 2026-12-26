import { createServer } from 'vite'
import { database, uid } from './harness.mjs'
import sharp from 'sharp'
const db = await database()
const files = new Map()
const app = await createServer({
  mode: 'demo',
  server: { host: '127.0.0.1', strictPort: true, port: 5173, cors: false },
  plugins: [
    {
      name: 'local-only',
      configureServer(server) {
        server.middlewares.use('/demo', async (req, res) => {
          res.setHeader('Content-Type', 'application/json')
          res.setHeader('Cache-Control', 'no-store')
          if (
            req.headers.host !== '127.0.0.1:5173' ||
            req.headers.origin !== 'http://127.0.0.1:5173' ||
            req.method !== 'POST' ||
            req.headers['content-type'] !== 'application/json'
          ) {
            res.writeHead(403).end()
            return
          }
          try {
            let raw = ''
            for await (const chunk of req) {
              raw += chunk
              if (raw.length > 3100000) throw Error('FILE_LIMIT')
            }
            const { as, section, f, op, p, nonce, file, media } = JSON.parse(raw)
            const actor = [1, 2, 3, 4, 5, 6].includes(as) ? uid(as) : null
            const aal = [3, 4, 6].includes(as)
            if (media) {
              const path = (await db.query('select public.media_path($1,$2,$3) path', [actor, aal, media]))
                .rows[0].path
              if (!path || !files.has(path)) throw Error('FORBIDDEN')
              res.end(JSON.stringify({ url: files.get(path) }))
              return
            }
            if (op === 'file') {
              const img = sharp(Buffer.from(file, 'base64'), { limitInputPixels: 4000000 })
              if ((await img.metadata()).format !== 'jpeg') throw Error('INVALID_INPUT')
              const encoded = await img.jpeg().toBuffer()
              const result = await db.write(actor, aal, op, p, nonce)
              files.set(actor + '/' + p.id + '.jpg', 'data:image/jpeg;base64,' + encoded.toString('base64'))
              res.end(JSON.stringify(result))
              return
            }
            res.end(
              JSON.stringify(
                section ? await db.read(actor, aal, section, f) : await db.write(actor, aal, op, p, nonce),
              ),
            )
          } catch (e) {
            console.error(e.code, e.message)
            res.statusCode = 400
            res.end(JSON.stringify({ error: /^[A-Z_]+$/.test(e.message) ? e.message : 'INVALID_INPUT' }))
          }
        })
      },
    },
  ],
})
await app.listen()
app.printUrls()
if (process.send) {
  process.send('ready')
  process.on('message', async (signal) => {
    if (signal === 'stop') {
      await app.close()
      await db.stop()
      process.disconnect()
    }
  })
}
