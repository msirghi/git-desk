import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { PrototypeApp } from './prototype/PrototypeApp.tsx'

// Prototype branch: the four layout variants on mock data (← → or ?variant=A|B|C|D).
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <PrototypeApp />
  </StrictMode>,
)
