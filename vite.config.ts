import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'
import { z } from 'zod'
export default defineConfig(({ command, mode }) => {
  if (command === 'build') {
    if (mode === 'demo') throw Error('Demo server is local only')
    z.object({
      VITE_SUPABASE_URL: z.string().regex(/^https:\/\/[a-z0-9-]+\.supabase\.co$/),
      VITE_SUPABASE_PUBLISHABLE_KEY: z.string().startsWith('sb_publishable_').min(28),
      VITE_TURNSTILE_SITE_KEY: z.string().min(12),
      VITE_CONTACT: z.email(),
      VITE_EMAIL_AUTH: z.enum(['true', 'false']).optional(),
    }).parse(loadEnv(mode, process.cwd()))
  }
  return {
    plugins: [react(), tailwindcss()],
    build: {
      sourcemap: false,
      rolldownOptions: {
        output: { codeSplitting: { groups: [{ name: 'supabase', test: /node_modules[\\/]@supabase/ }] } },
      },
    },
    server: {
      watch: { ignored: ['**/.local/**', '**/test-results/**'] },
      fs: { deny: ['.env*', '**/.git/**', '**/.local/**', '**/supabase/**'] },
    },
  }
})
