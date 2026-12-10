// Copies the MediaPipe WASM runtime from node_modules into public/ so the app
// serves it locally (no CDN needed). Runs automatically before dev and build.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const src = join(root, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm')
const dest = join(root, 'public', 'mediapipe', 'wasm')
const files = ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']

if (!existsSync(src)) {
  console.error('[mediapipe] node_modules/@mediapipe/tasks-vision is missing. Run "npm install" first.')
  process.exit(1)
}
mkdirSync(dest, { recursive: true })
for (const file of files) copyFileSync(join(src, file), join(dest, file))
console.log('[mediapipe] WASM files copied to public/mediapipe/wasm')
