import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/inter'
import './styles/theme.css'
import './styles/global.css'
import './styles/components.css'
import './styles/camera.css'
import './styles/squat.css'
import './styles/feedback.css'
import './styles/features.css'
import './styles/responsive.css'
import './styles/app.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)

// Installable app (PWA): the service worker is registered only in production builds,
// so it never interferes with the dev server.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((err: unknown) => console.warn('[pwa] Service worker not registered', err))
  })
}
