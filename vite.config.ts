/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { randomBytes } from 'node:crypto'
import { defineConfig } from 'vite'

// In dev the UI runs on Vite and the API on the git-desk server (port 4321).
const api = { target: 'http://127.0.0.1:4321', changeOrigin: false }
const UI_PORT = 5180

/**
 * The page's rules in dev, as close to the server's (contentPolicy in server/http/server.ts) as
 * Vite allows: its own scripts carry a nonce (React's refresh preamble is inline), so a slip in
 * sanitizing still cannot run script through an attribute (onerror=…) with your session.
 */
function devPolicy(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https:",
    "font-src 'self' data:",
    `connect-src 'self' ws://localhost:${UI_PORT} ws://127.0.0.1:${UI_PORT}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ].join('; ')
}

export default defineConfig(({ command }) => {
  const nonce = randomBytes(16).toString('base64url')
  const dev = command === 'serve'
  return {
    plugins: [react(), tailwindcss()],
    ...(dev ? { html: { cspNonce: nonce } } : {}),
    server: {
      port: UI_PORT,
      strictPort: true,
      headers: { 'content-security-policy': devPolicy(nonce), 'x-frame-options': 'DENY' },
      proxy: { '/api': { ...api, ws: true }, '/auth': api },
    },
    // UI hooks and components: pnpm test runs these after the node --test files in test/.
    test: { environment: 'jsdom', include: ['src/**/*.test.{ts,tsx}'] },
  }
})
