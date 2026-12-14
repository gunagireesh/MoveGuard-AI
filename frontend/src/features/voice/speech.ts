/**
 * Browser speech helpers (Web Speech API). Both are optional and off by default.
 * - Speaking uses speechSynthesis (voices are provided by the operating system/browser).
 * - Listening uses SpeechRecognition. In Chrome this sends the audio to Google's servers
 *   for recognition, so the UI says so before the user turns it on.
 */

interface RecognitionResultEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }>>
}
interface Recognition {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  onresult: ((e: RecognitionResultEvent) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
}
type RecognitionCtor = new () => Recognition

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window
export const canListen = () => recognitionCtor() !== null

export function speak(text: string, opts: { interrupt?: boolean } = {}) {
  if (!canSpeak()) return
  if (opts.interrupt) window.speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text.slice(0, 600))
  u.rate = 1
  u.lang = 'en-IN'
  window.speechSynthesis.speak(u)
}

export function stopSpeaking() {
  if (canSpeak()) window.speechSynthesis.cancel()
}

/** Listens once. Returns a stop function, or null when not supported. */
export function listenOnce(onText: (text: string) => void, onEnd: (error?: string) => void): (() => void) | null {
  const Ctor = recognitionCtor()
  if (!Ctor) return null
  const rec = new Ctor()
  rec.lang = 'en-IN'
  rec.interimResults = false
  rec.maxAlternatives = 1
  let error: string | undefined
  rec.onresult = (e) => {
    const t = e.results[0]?.[0]?.transcript
    if (t) onText(t)
  }
  rec.onerror = (e) => {
    error = e.error
  }
  rec.onend = () => onEnd(error)
  try {
    rec.start()
  } catch {
    onEnd('start-failed')
    return null
  }
  return () => rec.stop()
}
