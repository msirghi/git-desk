/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// In dev the UI runs on Vite and the API on the git-desk server (port 4321).
const api = { target: 'http://127.0.0.1:4321', changeOrigin: false }

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: { port: 5180, strictPort: true, proxy: { '/api': { ...api, ws: true }, '/auth': api } },
  // UI hooks and components: pnpm test runs these after the node --test files in test/.
  test: { environment: 'jsdom', include: ['src/**/*.test.{ts,tsx}'] },
})
