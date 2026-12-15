import type { Acoustic } from './store'

/**
 * EXPERIMENTAL, on this device only, and only after the user turned it on.
 * Turns short pieces of sound into three numbers and throws the sound away at once.
 * Not validated: the numbers depend on the microphone, the room and the distance, and say nothing about health.
 */
export interface Piece { db: number; pitchHz: number | null }

/** Loudness and pitch of one piece of sound (samples between -1 and 1). */
export function measurePiece(x: Float32Array, rate: number): Piece {
  let sum = 0
  for (const v of x) sum += v * v
  const rms = Math.sqrt(sum / x.length)
  const db = 20 * Math.log10(Math.max(rms, 1e-5))
  return { db, pitchHz: rms < 0.005 ? null : pitch(x, rate) }
}

/** Normalised autocorrelation between 70 and 400 Hz. null when no clear pitch. */
function pitch(x: Float32Array, rate: number): number | null {
  const lo = Math.floor(rate / 400)
  const hi = Math.min(Math.ceil(rate / 70), Math.floor(x.length / 2))
  const score = (lag: number) => {
    let xy = 0
    let xx = 0
    let yy = 0
    for (let i = 0; i + hi < x.length; i++) {
      xy += x[i] * x[i + lag]
      xx += x[i] * x[i]
      yy += x[i + lag] * x[i + lag]
    }
    return xx && yy ? xy / Math.sqrt(xx * yy) : 0
  }
  const s: number[] = []
  let best = 0
  for (let lag = lo; lag <= hi; lag++) best = Math.max(best, (s[lag] = score(lag)))
  if (best < 0.6) return null
  // The first peak almost as high as the best one: avoids reading the voice an octave too low.
  for (let lag = lo + 1; lag < hi; lag++) if (s[lag] >= 0.9 * best && s[lag] >= s[lag - 1] && s[lag] >= s[lag + 1]) return rate / lag
  return null
}

/** null when there was too little speech to say anything. */
export function summarise(pieces: Piece[], seconds: number): Acoustic | null {
  if (seconds < 5 || pieces.length < 20) return null
  const sorted = pieces.map((p) => p.db).sort((a, b) => a - b)
  const quiet = sorted[Math.floor(sorted.length * 0.1)]
  const loud = sorted[Math.floor(sorted.length * 0.95)]
  if (loud < -50 || loud - quiet < 10) return null
  const limit = quiet + (loud - quiet) * 0.4
  const speech = pieces.filter((p) => p.db > limit)
  if (speech.length < 10) return null
  const pitches = speech.map((p) => p.pitchHz).filter((p): p is number => p !== null).sort((a, b) => a - b)
  return {
    loudnessDb: Math.round((speech.reduce((s, p) => s + p.db, 0) / speech.length) * 10) / 10,
    pauseShare: Math.round((1 - speech.length / pieces.length) * 100) / 100,
    pitchHz: pitches.length >= 10 ? Math.round(pitches[Math.floor(pitches.length / 2)]) : null,
    seconds: Math.round(seconds),
  }
}

/** Starts measuring. `stop` closes the microphone and returns the numbers. No sound is stored or sent by this code. */
export async function startMeasuring(): Promise<{ stop: () => Acoustic | null } | null> {
  let stream: MediaStream
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
  } catch {
    return null
  }
  const ctx = new AudioContext()
  const analyser = ctx.createAnalyser()
  analyser.fftSize = 2048
  ctx.createMediaStreamSource(stream).connect(analyser)
  const buffer = new Float32Array(analyser.fftSize)
  const pieces: Piece[] = []
  const t0 = performance.now()
  const id = window.setInterval(() => {
    analyser.getFloatTimeDomainData(buffer)
    pieces.push(measurePiece(buffer, ctx.sampleRate))
  }, 100)
  return {
    stop: () => {
      window.clearInterval(id)
      stream.getTracks().forEach((track) => track.stop())
      void ctx.close()
      buffer.fill(0)
      return summarise(pieces, (performance.now() - t0) / 1000)
    },
  }
}
