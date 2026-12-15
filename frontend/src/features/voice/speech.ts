import { LOCALE, translate, type Key, type Vars } from '../../i18n'
import { getPerson, type Language } from '../account/personStore'
import { getProfile } from '../profile/profileStore'

/**
 * Browser speech helpers (Web Speech API). All of it is optional and off by default.
 * - Speaking uses speechSynthesis (voices are provided by the operating system/browser).
 * - Listening uses SpeechRecognition. Chrome and Safari may send the audio to Google or Apple
 *   for recognition, so the screens say so before the user turns it on.
 */
interface RecognitionResultEvent {
  resultIndex?: number
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }>
}
interface Recognition {
  lang: string
  continuous: boolean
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

/** The device voice for a language. `unknown` = the browser has not listed its voices (yet). */
export function voiceFor(lang: Language): SpeechSynthesisVoice | 'unknown' | null {
  if (!canSpeak()) return null
  const all = window.speechSynthesis.getVoices?.() ?? []
  if (all.length === 0) return 'unknown'
  const match = all.filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith(lang))
  return match.find((v) => v.lang.replace('_', '-') === LOCALE[lang]) ?? match[0] ?? null
}
/** False only when the device surely has no voice for this language. */
export const hasVoice = (lang: Language) => voiceFor(lang) !== null

export function speak(text: string, opts: { interrupt?: boolean; lang?: Language; onEnd?: () => void } = {}) {
  if (!canSpeak()) {
    opts.onEnd?.()
    return
  }
  if (opts.interrupt) window.speechSynthesis.cancel()
  const lang = opts.lang ?? getPerson().language
  const u = new SpeechSynthesisUtterance(text.slice(0, 600))
  u.rate = Math.min(1.5, Math.max(0.6, getProfile().settings.voiceRate))
  u.lang = LOCALE[lang]
  const v = voiceFor(lang)
  if (v && v !== 'unknown') u.voice = v
  if (opts.onEnd) u.onend = u.onerror = opts.onEnd
  window.speechSynthesis.speak(u)
}

/** Says an app text in the user's language, or in English when the device has no voice for that language. */
export function say(key: Key, vars?: Vars, opts: { interrupt?: boolean } = {}) {
  const mine = getPerson().language
  const lang = hasVoice(mine) ? mine : 'en'
  speak(translate(lang, key, vars), { ...opts, lang })
}

export const isSpeaking = () => canSpeak() && window.speechSynthesis.speaking
export function stopSpeaking() {
  if (canSpeak()) window.speechSynthesis.cancel()
}

/** Listens once. Returns a stop function, or null when not supported. */
export function listenOnce(onText: (text: string) => void, onEnd: (error?: string) => void): (() => void) | null {
  const Ctor = recognitionCtor()
  if (!Ctor) return null
  const rec = new Ctor()
  rec.lang = LOCALE[getPerson().language]
  rec.interimResults = false
  rec.maxAlternatives = 1
  let error: string | undefined
  rec.onresult = (e) => {
    const text = e.results[0]?.[0]?.transcript
    if (text) onText(text)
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

const FATAL = ['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported']

/** Keeps listening until stopped. Browsers end recognition by themselves after a pause, so it is started again. */
export function listenContinuously(onText: (text: string) => void, onFatal: (error: string) => void): (() => void) | null {
  const Ctor = recognitionCtor()
  if (!Ctor) return null
  let stopped = false
  let startedAt = 0
  let quick = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  const rec = new Ctor()
  rec.lang = LOCALE[getPerson().language]
  rec.continuous = true
  rec.interimResults = false
  rec.maxAlternatives = 1
  const begin = () => {
    startedAt = Date.now()
    try {
      rec.start()
    } catch {
      // already running
    }
  }
  const fail = (e: string) => {
    if (stopped) return
    stopped = true
    onFatal(e)
  }
  rec.onresult = (e) => {
    for (let i = e.resultIndex ?? 0; i < e.results.length; i++) {
      const text = e.results[i]?.[0]?.transcript
      if (text && e.results[i].isFinal !== false) onText(text)
    }
  }
  rec.onerror = (e) => {
    if (FATAL.includes(e.error)) fail(e.error)
  }
  rec.onend = () => {
    if (stopped) return
    quick = Date.now() - startedAt < 1500 ? quick + 1 : 0
    if (quick > 5) return fail('keeps-ending')
    timer = setTimeout(begin, 300)
  }
  begin()
  return () => {
    stopped = true
    clearTimeout(timer)
    try {
      rec.stop()
    } catch {
      // not running
    }
  }
}
