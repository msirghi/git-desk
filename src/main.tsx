import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// JetBrains Mono ships with the app (OFL licence), so code looks the same on every machine.
import '@fontsource-variable/jetbrains-mono'
import './index.css'
import './lib/install'
import './lib/appearance'
import { applyLanguage, lang } from './lib/i18n'
import { App } from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Installable as an app (Chrome / Edge: the install icon in the address bar, or Settings).
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  void navigator.serviceWorker.register('/sw.js')
}

applyLanguage(lang())
