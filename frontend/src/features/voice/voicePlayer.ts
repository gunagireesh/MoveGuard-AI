import { LOCALE } from '../../i18n'
import { authHeaders } from '../../lib/api'
import type { Language } from '../account/personStore'
import { getProfile } from '../profile/profileStore'
import { canSpeak, voiceFor } from './speech'

/**
 * Plays an assistant answer aloud: ElevenLabs audio from the MoveGuard server first, and the
 * browser's own voice if that fails. One answer plays at a time. The ElevenLabs key never reaches the browser.
 */
export type VoiceState = 'idle' | 'loading' | 'playing'
export type VoiceEngine = 'elevenlabs' | 'browser'

export interface PlaybackStatus {
  /** Which answer is active (chosen by the caller). */
  id: number | null
  state: VoiceState
  engine: VoiceEngine | null
  error: string | null
}

const IDLE: PlaybackStatus = { id: null, state: 'idle', engine: null, error: null }
/** 0.1 s of silence. Played inside the tap so phones allow the real audio to start a moment later. */
const SILENCE = `data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YSADAACA${'gICA'.repeat(266)}gA==`

let audio: HTMLAudioElement | null = null
let objectUrl: string | null = null
let abort: AbortController | null = null
/** Increases on every start or stop, so a late response can never start playing after Stop. */
let run = 0
let usingBrowserVoice = false
let status: PlaybackStatus = IDLE
const listeners = new Set<() => void>()

function set(next: PlaybackStatus) {
  status = next
  listeners.forEach((l) => l())
}

export const getPlayback = () => status
export function subscribePlayback(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

/** Call synchronously from a tap or submit, before any await. */
export function unlockAudio() {
  if (typeof Audio === 'undefined') return
  if (!audio) audio = new Audio()
  if (status.state === 'playing') return
  audio.src = SILENCE
  void audio.play()?.catch(() => undefined)
}

function release() {
  abort?.abort()
  abort = null
  if (audio) {
    audio.onended = null
    audio.onerror = null
    audio.pause()
  }
  if (objectUrl) {
    URL.revokeObjectURL(objectUrl)
    objectUrl = null
  }
  if (usingBrowserVoice) {
    window.speechSynthesis.cancel()
    usingBrowserVoice = false
  }
}

export function stopVoice() {
  run += 1
  release()
  set(IDLE)
}

/** Short pieces, because some browsers cut long utterances off. Nothing is dropped. */
export function splitForSpeech(text: string, max = 200): string[] {
  const out: string[] = []
  for (const sentence of text.match(/[^.!?।\n]+[.!?।]*|[.!?।]+/g) ?? []) {
    const s = sentence.trim()
    if (!s) continue
    const last = out.length - 1
    if (last >= 0 && out[last].length + s.length < max) out[last] += ` ${s}`
    else out.push(s)
  }
  return out
}

function playWithBrowser(id: number, text: string, mine: number, lang: Language) {
  const parts = splitForSpeech(text)
  if (!canSpeak() || parts.length === 0) {
    set({ ...IDLE, id, error: 'Audio is not available right now.' })
    return
  }
  const voice = voiceFor(lang)
  if (!voice) {
    set({ ...IDLE, id, error: 'no-voice' })
    return
  }
  window.speechSynthesis.cancel()
  usingBrowserVoice = true
  const finish = (error: string | null) => {
    if (mine !== run) return
    usingBrowserVoice = false
    set(error ? { ...IDLE, id, error } : IDLE)
  }
  parts.forEach((part, i) => {
    const u = new SpeechSynthesisUtterance(part)
    u.lang = LOCALE[lang]
    u.rate = getProfile().settings.voiceRate
    if (voice !== 'unknown') u.voice = voice
    if (i === parts.length - 1) u.onend = () => finish(null)
    u.onerror = () => finish('Audio could not be played.')
    window.speechSynthesis.speak(u)
  })
  set({ id, state: 'playing', engine: 'browser', error: null })
}

/** Speaks exactly `text`. With `useServer` false it goes straight to the browser voice. */
export async function playVoice(id: number, text: string, useServer: boolean, lang: Language = 'en'): Promise<void> {
  stopVoice()
  const mine = run
  if (!useServer || typeof Audio === 'undefined') {
    playWithBrowser(id, text, mine, lang)
    return
  }
  unlockAudio()
  set({ id, state: 'loading', engine: null, error: null })
  const ctrl = new AbortController()
  abort = ctrl
  const timer = setTimeout(() => ctrl.abort(), 35000)
  try {
    const res = await fetch('/api/assistant/speak', {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({ text, language: lang }),
      signal: ctrl.signal,
    })
    if (!res.ok || !(res.headers.get('content-type') ?? '').startsWith('audio/')) throw new Error('voice unavailable')
    const blob = await res.blob()
    if (mine !== run || !audio) return
    objectUrl = URL.createObjectURL(blob)
    const fallback = () => {
      if (mine !== run) return
      release()
      playWithBrowser(id, text, mine, lang)
    }
    audio.src = objectUrl
    audio.onended = () => {
      if (mine === run) stopVoice()
    }
    audio.onerror = fallback
    await audio.play()
    if (mine === run && !usingBrowserVoice) set({ id, state: 'playing', engine: 'elevenlabs', error: null })
  } catch {
    if (mine !== run || usingBrowserVoice) return
    release()
    playWithBrowser(id, text, mine, lang)
  } finally {
    clearTimeout(timer)
  }
}
