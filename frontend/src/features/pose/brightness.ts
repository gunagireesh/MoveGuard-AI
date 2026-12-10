/** Average brightness of the current video frame, 0 (black) to 255 (white). */
export function measureBrightness(video: HTMLVideoElement, sampler: HTMLCanvasElement): number | null {
  const ctx = sampler.getContext('2d', { willReadFrequently: true })
  if (!ctx || video.videoWidth === 0) return null
  sampler.width = 32
  sampler.height = 18
  ctx.drawImage(video, 0, 0, 32, 18)
  const { data } = ctx.getImageData(0, 0, 32, 18)
  let sum = 0
  for (let i = 0; i < data.length; i += 4) sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]
  return sum / (data.length / 4)
}

export type LightingLevel = 'low' | 'ok' | 'bright'

export function lightingLevel(brightness: number): LightingLevel {
  if (brightness < 50) return 'low'
  if (brightness > 215) return 'bright'
  return 'ok'
}
