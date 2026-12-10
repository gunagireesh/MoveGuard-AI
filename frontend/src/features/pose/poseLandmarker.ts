import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision'

// Both files are served by this app (see scripts/), so nothing is fetched from a CDN
// and no video ever leaves the browser.
const WASM_PATH = `${import.meta.env.BASE_URL}mediapipe/wasm`
const MODEL_PATH = `${import.meta.env.BASE_URL}models/pose_landmarker_lite.task`

export type Delegate = 'GPU' | 'CPU'

export interface LoadedLandmarker {
  landmarker: PoseLandmarker
  delegate: Delegate
}

async function create(delegate: Delegate): Promise<PoseLandmarker> {
  const fileset = await FilesetResolver.forVisionTasks(WASM_PATH)
  return PoseLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL_PATH, delegate },
    runningMode: 'VIDEO',
    numPoses: 1,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  })
}

/** Loads the pose model, preferring the GPU and falling back to the CPU. */
export async function loadPoseLandmarker(): Promise<LoadedLandmarker> {
  try {
    return { landmarker: await create('GPU'), delegate: 'GPU' }
  } catch (gpuError) {
    console.warn('[pose] GPU delegate unavailable, falling back to CPU.', gpuError)
    return { landmarker: await create('CPU'), delegate: 'CPU' }
  }
}
