// Re-downloads the MediaPipe Pose Landmarker (lite) model into public/models.
// The model already ships with the project; use this only if the file is missing.
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task'
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dest = join(root, 'public', 'models', 'pose_landmarker_lite.task')

const res = await fetch(URL)
if (!res.ok) {
  console.error(`[model] Download failed: HTTP ${res.status}`)
  process.exit(1)
}
mkdirSync(dirname(dest), { recursive: true })
writeFileSync(dest, Buffer.from(await res.arrayBuffer()))
console.log(`[model] Saved ${dest}`)
