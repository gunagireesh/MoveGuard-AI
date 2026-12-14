import react from '@vitejs/plugin-react'
import basicSsl from '@vitejs/plugin-basic-ssl'
import { defineConfig } from 'vite'

// https://vite.dev/config/
// `npm run dev`        -> http://localhost:5173 (camera works on this computer)
// `npm run dev:phone`  -> https://<your-PC-IP>:5173 on your Wi-Fi, so a phone can use its camera.
//                         Phones only allow the camera on HTTPS, so a self-signed certificate is used.
export default defineConfig(({ mode }) => {
  const phone = mode === 'phone'
  return {
    plugins: [react(), ...(phone ? [basicSsl()] : [])],
    server: {
      port: 5173,
      strictPort: true,
      host: phone ? true : undefined,
      // The FastAPI backend (backend/, port 8000) holds all secrets. The browser only calls /api on this origin.
      proxy: { '/api': { target: 'http://127.0.0.1:8000', changeOrigin: false } },
    },
    preview: {
      proxy: { '/api': { target: 'http://127.0.0.1:8000', changeOrigin: false } },
    },
  }
})
