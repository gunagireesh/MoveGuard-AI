import { describe, expect, it } from 'vitest'
import type { Snapshot } from '../../exercises/types'
import { matchCommand } from '../commands'
import { VoiceGuide } from '../guide'

describe('spoken commands', () => {
  it.each([
    ['Pause.', 'en', 'pause'], ['continue', 'en', 'resume'], ['stop', 'en', 'stop'], ['start workout', 'en', 'start'], ['repeat', 'en', 'repeat'], ['show my progress', 'en', 'progress'], ['I need help', 'en', 'help'],
    ['இடைநிறுத்து', 'ta', 'pause'], ['நிறுத்து', 'ta', 'stop'], ['தொடர்', 'ta', 'resume'], ['தொடங்கு', 'ta', 'start'], ['உதவி', 'ta', 'help'],
    ['रोको', 'hi', 'pause'], ['जारी रखो', 'hi', 'resume'], ['खत्म करो', 'hi', 'stop'], ['शुरू करो', 'hi', 'start'], ['मदद', 'hi', 'help'],
    ['విరామం', 'te', 'pause'], ['కొనసాగించు', 'te', 'resume'], ['ఆపు', 'te', 'stop'], ['ప్రారంభించు', 'te', 'start'], ['సహాయం', 'te', 'help'],
    ['stop', 'ta', 'stop'],
  ] as const)('%s (%s) is %s', (text, lang, cmd) => expect(matchCommand(text, lang)).toBe(cmd))

  it('ignores ordinary talking and never ends a workout on a "do not"', () => {
    expect(matchCommand('yesterday I had to stop at the shop for milk', 'en')).toBeNull()
    expect(matchCommand("don't stop", 'en')).toBeNull()
    expect(matchCommand('खत्म मत करो', 'hi')).toBe('no')
    expect(matchCommand('நிறுத்து வேண்டாம்', 'ta')).toBe('no')
    expect(matchCommand('', 'en')).toBeNull()
    expect(matchCommand('nonstop', 'en')).toBeNull()
  })
})

const snap = (s: Partial<Snapshot>): Snapshot => ({ reps: 0, holdMs: null, miss: null, issue: null, cues: [], phase: 'ready', ...s }) as Snapshot
describe('what is said during a workout', () => {
  it('says each rep once and the target once', () => {
    const g = new VoiceGuide(2)
    expect(g.next(snap({ reps: 1 }), 'reps', 0, 0, false)).toEqual({ text: '1' })
    expect(g.next(snap({ reps: 1 }), 'reps', 0, 100, false)).toBeNull()
    expect(g.next(snap({ reps: 2 }), 'reps', 0, 200, false)).toEqual({ key: 'w.targetReached' })
  })
  it('says hold time every ten seconds', () => {
    const g = new VoiceGuide(0)
    expect(g.next(snap({ holdMs: 9900 }), 'hold', 0, 0, false)).toBeNull()
    expect(g.next(snap({ holdMs: 10000 }), 'hold', 0, 1, false)).toEqual({ text: '10' })
    expect(g.next(snap({ holdMs: 10500 }), 'hold', 0, 2, false)).toBeNull()
  })
  it('corrections stay silent when off, and do not pile up when on', () => {
    const cue = snap({ cues: ['hips_low' as never] })
    expect(new VoiceGuide(0).next(cue, 'reps', 0, 0, false)).toBeNull()
    const g = new VoiceGuide(0)
    expect(g.next(cue, 'reps', 0, 0, true)).toEqual({ key: 'cue.hips_low' })
    expect(g.next(cue, 'reps', 0, 6000, true)).toBeNull()
    expect(g.next(cue, 'reps', 0, 12100, true)).toEqual({ key: 'cue.hips_low' })
  })
})
