import { createServer } from 'vite'
import { readFileSync, writeFileSync } from 'node:fs'
import { createElement as h } from 'react'
import { renderToString } from 'react-dom/server'
import { StaticRouter } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
// Only a public shell. No network data, requests, profiles or evidence at build time.
const server = await createServer({
  mode: 'production',
  cacheDir: '.local/ssr-cache',
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: 'custom',
  optimizeDeps: { noDiscovery: true },
})
try {
  const { App } = await server.ssrLoadModule('/src/main.tsx')
  const tree = h(
    QueryClientProvider,
    { client: new QueryClient() },
    h(StaticRouter, { location: '/' }, h(App)),
  )
  const html = readFileSync('dist/index.html', 'utf8')
  const shell = renderToString(tree)
  if (!shell.includes('hero-small.webp') || !shell.includes('Give where it'))
    throw Error('Public shell failed')
  writeFileSync('dist/app.html', html)
  const landing = html.replace(
    /<link rel="stylesheet"[^>]*href="(\/assets\/[\w.-]+\.css)"[^>]*>/g,
    (_, path) => '<style>' + readFileSync('dist' + path, 'utf8') + '</style>',
  )
  writeFileSync(
    'dist/index.html',
    landing.replace('<div id="root"></div>', () => '<div id="root">' + shell + '</div>'),
  )
} finally {
  await server.close()
}
