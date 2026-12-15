import { describe, expect, it } from 'vitest'
import type { Language } from '../../account/personStore'
import { PRIORITY, priorityForKey, VoiceCoach, type CoachPlayer } from '../coach'

/** A fake speech layer: `finish()` plays the end of the current line, as the real player does. */
class FakePlayer implements CoachPlayer {
  plays: string[] = []
  stops = 0
  clock = 0
  on = true
  private listeners = new Set<() => void>()
  play(text: string, _lang: Language) {
    this.plays.push(text)
  }
  stop() {
    this.stops++
  }
  onIdle(listener: () => void) {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }
  enabled() {
    return this.on
  }
  setEnabled(on: boolean) {
    this.on = on
  }
  unlock() {}
  language(): Language {
    return 'en'
  }
  now() {
    return this.clock
  }
  finish() {
    for (const l of this.listeners) l()
  }
}

const make = () => {
  const p = new FakePlayer()
  return { p, c: new VoiceCoach(p) }
}

describe('voice coach engine', () => {
  it('speaks at once when nothing is playing', () => {
    const { p, c } = make()
    expect(c.announce({ text: 'one' }, PRIORITY.encouragement)).toBe('spoken')
    expect(p.plays).toEqual(['one'])
    expect(c.getLine()).toBe('one')
  })

  it('queues a line while another plays, and plays it when the first ends', () => {
    const { p, c } = make()
    c.announce({ text: 'first' }, PRIORITY.milestone)
    expect(c.announce({ text: 'second' }, PRIORITY.milestone)).toBe('queued')
    expect(p.plays).toEqual(['first'])
    p.finish()
    expect(p.plays).toEqual(['first', 'second'])
  })

  it('lets a more important line interrupt, and does not replay the interrupted one', () => {
    const { p, c } = make()
    c.announce({ text: 'routine' }, PRIORITY.encouragement)
    expect(c.announce({ text: 'stop now' }, PRIORITY.emergency)).toBe('spoken')
    expect(p.stops).toBe(1)
    expect(p.plays).toEqual(['routine', 'stop now'])
    p.finish()
    expect(p.plays).toEqual(['routine', 'stop now'])
  })

  it('plays queued lines in priority order', () => {
    const { p, c } = make()
    c.announce({ text: 'busy' }, PRIORITY.camera)
    c.announce({ text: 'low' }, PRIORITY.encouragement)
    c.announce({ text: 'correction' }, PRIORITY.correction)
    p.finish()
    expect(p.plays).toEqual(['busy', 'correction'])
    p.finish()
    expect(p.plays).toEqual(['busy', 'correction', 'low'])
  })

  it('does not repeat the same line inside its cooldown', () => {
    const { p, c } = make()
    c.announce({ text: 'Keep going' }, PRIORITY.milestone, { cooldownMs: 6000 })
    p.finish()
    p.clock = 3000
    expect(c.announce({ text: 'Keep going' }, PRIORITY.milestone, { cooldownMs: 6000 })).toBe('dropped')
    p.clock = 7000
    expect(c.announce({ text: 'Keep going' }, PRIORITY.milestone, { cooldownMs: 6000 })).toBe('spoken')
  })

  it('does not queue a line that is already queued or just started', () => {
    const { c } = make()
    c.announce({ text: 'same' }, PRIORITY.milestone)
    expect(c.announce({ text: 'same' }, PRIORITY.milestone)).toBe('dropped')
    c.announce({ text: 'x' }, PRIORITY.milestone)
    expect(c.announce({ text: 'x' }, PRIORITY.milestone)).toBe('dropped')
  })

  it('speaks nothing while voice coaching is off, except forced requests', () => {
    const { p, c } = make()
    p.on = false
    expect(c.announce({ text: 'quiet' }, PRIORITY.milestone)).toBe('dropped')
    expect(c.announce({ text: 'asked for' }, PRIORITY.correction, { force: true })).toBe('spoken')
    expect(p.plays).toEqual(['asked for'])
  })

  it('mute drops speech and clears the queue; unmute speaks again', () => {
    const { p, c } = make()
    c.announce({ text: 'a' }, PRIORITY.milestone)
    c.announce({ text: 'b' }, PRIORITY.milestone)
    c.setMuted(true)
    expect(c.isMuted()).toBe(true)
    expect(p.stops).toBeGreaterThan(0)
    expect(c.announce({ text: 'c' }, PRIORITY.emergency)).toBe('dropped')
    p.finish()
    expect(p.plays).toEqual(['a'])
    c.setMuted(false)
    expect(c.announce({ text: 'd' }, PRIORITY.milestone)).toBe('spoken')
  })

  it('drops lines that waited too long', () => {
    const { p, c } = make()
    c.announce({ text: 'now' }, PRIORITY.milestone)
    p.clock = 0
    c.announce({ text: 'old' }, PRIORITY.encouragement)
    p.clock = 9000
    p.finish()
    expect(p.plays).toEqual(['now'])
  })

  it('keeps at most three waiting lines, dropping the least important', () => {
    const { p, c } = make()
    c.announce({ text: 'busy' }, PRIORITY.camera)
    for (const t of ['e1', 'e2', 'e3', 'e4']) c.announce({ text: t }, PRIORITY.encouragement)
    c.announce({ text: 'urgent' }, PRIORITY.camera)
    p.finish()
    p.finish()
    p.finish()
    expect(p.plays).toEqual(['busy', 'urgent', 'e1', 'e2'])
  })

  it('stop clears the queue, so nothing plays afterwards', () => {
    const { p, c } = make()
    c.announce({ text: 'a' }, PRIORITY.milestone)
    c.announce({ text: 'b' }, PRIORITY.milestone)
    c.stop()
    p.finish()
    expect(p.plays).toEqual(['a'])
  })

  it('voice ON and OFF switch the speech on and off', () => {
    const { p, c } = make()
    c.disableVoice()
    expect(p.on).toBe(false)
    c.enableVoice()
    expect(p.on).toBe(true)
    expect(c.announce({ text: 'back' }, PRIORITY.milestone)).toBe('spoken')
  })

  it('maps guide keys to the right priority', () => {
    expect(priorityForKey('issue.body_hidden')).toBe(PRIORITY.camera)
    expect(priorityForKey('miss.too_shallow')).toBe(PRIORITY.correction)
    expect(priorityForKey('cue.go_lower')).toBe(PRIORITY.correction)
    expect(priorityForKey('w.summaryReps')).toBe(PRIORITY.encouragement)
  })
})
