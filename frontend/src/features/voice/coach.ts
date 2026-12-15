import { translate, type Key, type Vars } from '../../i18n'
import { getPerson, type Language } from '../account/personStore'
import { getProfile, updateSettings } from '../profile/profileStore'
import { getPlayback, playVoice, stopVoice, subscribePlayback, unlockAudio } from './voicePlayer'

/**
 * Voice coach for the camera workout. One engine decides what is spoken, when, and what waits.
 * Lower number = more important. Only an emergency prompt interrupts anything else.
 */
export const PRIORITY = { emergency: 1, camera: 2, correction: 3, milestone: 4, encouragement: 5 } as const
export type Priority = (typeof PRIORITY)[keyof typeof PRIORITY]

export type CoachMessage = { key: Key; vars?: Vars } | { text: string }

export interface AnnounceOptions {
  /** The same line is not repeated within this time. Default 6 s. */
  cooldownMs?: number
  /** A button press or an emergency prompt: skips the cooldown and the voice ON/OFF switch. Mute still applies. */
  force?: boolean
}

/** What the engine needs from the speech layer. Kept separate so the engine can be tested without audio. */
export interface CoachPlayer {
  play(text: string, lang: Language): void
  stop(): void
  /** Fires when speech ends on its own or is stopped from outside. */
  onIdle(listener: () => void): () => void
  enabled(): boolean
  setEnabled(on: boolean): void
  unlock(): void
  language(): Language
  now(): number
}

const QUEUE_MAX = 3
const STALE_MS = 8000
const DEFAULT_COOLDOWN_MS = 6000
const SAME_LINE_MS = 3000

interface Item {
  text: string
  priority: Priority
  at: number
}

const resolve = (m: CoachMessage, lang: Language) => ('text' in m ? m.text : translate(lang, m.key, m.vars))

export class VoiceCoach {
  private readonly player: CoachPlayer
  private busy = false
  private current: Item | null = null
  private queue: Item[] = []
  private muted = false
  private switching = false
  private readonly lastSpoken = new Map<string, number>()
  private line: string | null = null
  private readonly listeners = new Set<() => void>()

  constructor(player: CoachPlayer) {
    this.player = player
    player.onIdle(() => this.handleIdle())
  }

  /** For React: the last line spoken (the visible coaching message). */
  getLine = (): string | null => this.line
  isMuted = (): boolean => this.muted
  isSpeaking = (): boolean => this.busy
  subscribeLine = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  announce(msg: CoachMessage, priority: Priority, opts: AnnounceOptions = {}): 'spoken' | 'queued' | 'dropped' {
    if (this.muted) return 'dropped'
    if (!opts.force && !this.player.enabled()) return 'dropped'
    const lang = this.player.language()
    const text = resolve(msg, lang).trim()
    if (!text) return 'dropped'
    const now = this.player.now()
    if (!opts.force) {
      const last = this.lastSpoken.get(text)
      if (last !== undefined && now - last < (opts.cooldownMs ?? DEFAULT_COOLDOWN_MS)) return 'dropped'
      if (this.current?.text === text && now - this.current.at < SAME_LINE_MS) return 'dropped'
      if (this.queue.some((q) => q.text === text)) return 'dropped'
    }
    const item: Item = { text, priority, at: now }
    if (!this.busy) {
      this.start(item, lang)
      return 'spoken'
    }
    const cur = this.current
    if (cur && priority < cur.priority) {
      // More important than what is playing: interrupt it. The interrupted line is dropped, not replayed.
      this.switching = true
      this.player.stop()
      this.switching = false
      this.start(item, lang)
      return 'spoken'
    }
    this.queue.push(item)
    this.queue.sort((a, b) => a.priority - b.priority || a.at - b.at)
    if (this.queue.length > QUEUE_MAX) this.queue.length = QUEUE_MAX
    return this.queue.includes(item) ? 'queued' : 'dropped'
  }

  /** Stops speech and clears the queue. */
  stop() {
    this.queue = []
    this.current = null
    this.busy = false
    this.player.stop()
    this.emit()
  }

  setMuted(on: boolean) {
    this.muted = on
    if (on) this.stop()
    this.emit()
  }

  enableVoice() {
    this.player.unlock()
    this.player.setEnabled(true)
    this.emit()
  }

  disableVoice() {
    this.stop()
    this.player.setEnabled(false)
    this.emit()
  }

  speakCameraGuidance(key: Key) {
    return this.announce({ key }, PRIORITY.camera, { cooldownMs: 8000 })
  }
  speakMovementCorrection(msg: CoachMessage) {
    return this.announce(msg, PRIORITY.correction, { cooldownMs: 10000 })
  }
  /** Praise after completed repetitions. */
  speakPositiveFeedback(key: Key) {
    return this.announce({ key }, PRIORITY.milestone, { cooldownMs: 4000 })
  }
  speakMotivation(key: Key) {
    return this.announce({ key }, PRIORITY.milestone)
  }
  speakCompletion(key: Key) {
    return this.announce({ key }, PRIORITY.milestone)
  }
  stopSpeaking() {
    this.stop()
  }

  private start(item: Item, lang: Language) {
    this.busy = true
    this.current = item
    this.lastSpoken.set(item.text, item.at)
    this.line = item.text
    this.emit()
    this.player.play(item.text, lang)
  }

  private handleIdle() {
    if (this.switching || !this.busy) return
    this.busy = false
    this.current = null
    const now = this.player.now()
    while (this.queue.length > 0) {
      const next = this.queue.shift()!
      if (now - next.at > STALE_MS) continue
      this.start(next, this.player.language())
      return
    }
    this.emit()
  }

  private emit() {
    for (const l of this.listeners) l()
  }
}

/** Which priority a guidance key from the existing voice guide gets. */
export function priorityForKey(key: string): Priority {
  if (key.startsWith('issue.')) return PRIORITY.camera
  if (key.startsWith('miss.') || key.startsWith('cue.') || key.startsWith('how.')) return PRIORITY.correction
  return PRIORITY.encouragement
}

const VOICE_ID = 9002

/** The real player: ElevenLabs through the server, with the browser voice as the fallback (see voicePlayer.ts). */
export function browserCoachPlayer(): CoachPlayer {
  const listeners = new Set<() => void>()
  let inPlay = false
  let prev = getPlayback().state
  subscribePlayback(() => {
    const s = getPlayback().state
    const ended = s === 'idle' && prev !== 'idle'
    prev = s
    // playVoice stops any earlier audio first; that internal stop is not a real end of speech.
    if (ended && !inPlay) for (const l of listeners) l()
  })
  return {
    play(text, lang) {
      inPlay = true
      try {
        void playVoice(VOICE_ID, text, true, lang)
      } finally {
        inPlay = false
      }
    },
    stop() {
      stopVoice()
    },
    onIdle(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    enabled: () => getProfile().settings.voiceCoaching,
    setEnabled: (on) => updateSettings({ voiceCoaching: on }),
    unlock: () => unlockAudio(),
    language: () => getPerson().language,
    now: () => performance.now(),
  }
}

/** One coach for the page. Its speech stops when the workout screen is left. */
export const coach = new VoiceCoach(browserCoachPlayer())
