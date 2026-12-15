import { afterEach, describe, expect, it, vi } from 'vitest'
import { hasRedFlag, SAFETY_MESSAGE } from '../safety'
import { detectIntent, ruleAnswer } from '../ruleAssistant'
import { emptyContext, type WorkoutContext } from '../context'
import { askAssistant } from '../assistantClient'

function live(over: Partial<WorkoutContext> = {}): WorkoutContext {
  return {
    ...emptyContext(12, 'any'),
    source: 'live-session',
    view: 'side',
    durationSec: 95,
    reps: 8,
    repsRemaining: 4,
    shallowAttempts: 0,
    phase: 'standing',
    trackingQuality: 'good',
    trackedSharePct: 92,
    kneeAngleDeg: { left: 95, right: null, kind: 'side-flexion' },
    hipAngleDeg: 80,
    trunkLeanDeg: 30,
    lastRep: { index: 8, depthCategory: 'above-parallel', minKneeDeg: { left: 92, right: null }, minHipDeg: 75, observations: [] },
    ...over,
  }
}

describe('safety red flags', () => {
  it('catches pain, dizziness, breathing difficulty and discomfort', () => {
    for (const q of ['My knee hurts', 'I feel dizzy', 'I have chest pain', "I can't breathe", 'sharp pain in my back', 'I feel some discomfort', 'I fell down', 'my chest feels tight', "I can't catch my breath", 'I can’t breathe', 'a sharp pinch in my knee']) {
      expect(hasRedFlag(q), q).toBe(true)
    }
  })
  it('does not flag ordinary technique questions', () => {
    for (const q of ['How many reps left?', 'Should I keep my chest up?', 'How should I breathe during squats?', 'Explain the squat', 'Suggest a warm-up', 'Should I pinch my shoulder blades together?']) {
      expect(hasRedFlag(q), q).toBe(false)
    }
  })
  it('safety message says stop and does not diagnose', () => {
    expect(SAFETY_MESSAGE).toMatch(/stop exercising/)
    expect(SAFETY_MESSAGE).toMatch(/not a doctor/)
    expect(SAFETY_MESSAGE).toMatch(/112/)
  })
})

describe('rule-based assistant uses only measured context', () => {
  it('reports progress against the target', () => {
    expect(ruleAnswer('How many reps do I have left?', live())).toContain('8 out of 12 repetitions')
    expect(ruleAnswer('How many reps do I have left?', live({ reps: 12, repsRemaining: 0 }))).toContain('reached your target')
  })
  it('compares depth with the configured target, side view only', () => {
    expect(ruleAnswer('How was my depth?', live({ targetDepth: 'parallel-or-below' }))).toMatch(/shallower than your configured target/)
    expect(ruleAnswer('How was my depth?', live({ targetDepth: 'near-parallel', lastRep: { index: 3, depthCategory: 'parallel-or-below', minKneeDeg: null, minHipDeg: null, observations: [] } }))).toMatch(/meets your configured target/)
    expect(ruleAnswer('How was my depth?', live({ view: 'front' }))).toMatch(/only measured in Side view/)
  })
  it('flags unstable tracking with the measured issue', () => {
    const a = ruleAnswer('Is my tracking OK?', live({ trackingQuality: 'partial', trackingIssues: ['Feet not visible'] }))
    expect(a).toMatch(/unstable/)
    expect(a).toContain('Feet not visible')
    expect(a).toMatch(/adjust your camera/)
  })
  it('says when nothing has been measured', () => {
    const none = emptyContext(10, 'any')
    expect(ruleAnswer('How many reps?', none)).toMatch(/You don't have an active workout right now/)
    expect(ruleAnswer('What is my knee angle?', none)).toMatch(/You don't have an active workout right now/)
  })
  it('labels front-view knee angles as 2D', () => {
    const a = ruleAnswer('What is my knee angle?', live({ view: 'front', kneeAngleDeg: { left: 150, right: 148, kind: 'front-plane-2d' } }))
    expect(a).toContain('left 150°')
    expect(a).toMatch(/2D front-plane/)
  })
  it('uses the last rep when the current knee angle is not measurable', () => {
    const a = ruleAnswer('What is my knee angle?', live({ kneeAngleDeg: { left: null, right: null, kind: 'side-flexion' } }))
    expect(a).toMatch(/not measurable at this moment/)
    expect(a).toContain('left 92°')
  })
  it('gives general advice and suggests rest when tired', () => {
    expect(detectIntent('How do I do a squat?')).toBe('how-to-squat')
    expect(ruleAnswer('Give me a warm-up', live())).toMatch(/warm-up/i)
    expect(ruleAnswer("I'm tired", live())).toMatch(/rest/)
    expect(ruleAnswer('How long should I rest between sets?', live())).toMatch(/60 to 90 seconds/)
  })
})

describe('assistant client', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('answers red flags with the safety message without calling the server', async () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    const a = await askAssistant([], 'my knee hurts', live(), { aiAvailable: true, shareWorkoutData: true })
    expect(a.source).toBe('safety')
    expect(f).not.toHaveBeenCalled()
  })

  it('uses rules when no AI is configured', async () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    const a = await askAssistant([], 'How many reps left?', live(), { aiAvailable: false, shareWorkoutData: true })
    expect(a.source).toBe('rule')
    expect(f).not.toHaveBeenCalled()
  })

  it('sends structured context to the server and labels AI answers', async () => {
    const f = vi.fn().mockResolvedValue(new Response(JSON.stringify({ source: 'ai', text: 'You have done 8 of 12.', model: 'claude-opus-5-5' }), { status: 200 }))
    vi.stubGlobal('fetch', f)
    const a = await askAssistant([], 'How can I improve my squat form?', live(), { aiAvailable: true, shareWorkoutData: true })
    expect(a).toMatchObject({ source: 'ai', model: 'claude-opus-5-5' })
    const body = JSON.parse(f.mock.calls[0][1].body as string)
    expect(body.context.reps).toBe(8)
    expect(body.context.targetReps).toBe(12)
    expect(JSON.stringify(body)).not.toMatch(/image|frame|video/i)
  })

  it('omits workout data when the user turned sharing off', async () => {
    const f = vi.fn().mockResolvedValue(new Response(JSON.stringify({ source: 'ai', text: 'ok' }), { status: 200 }))
    vi.stubGlobal('fetch', f)
    await askAssistant([], 'How can I improve my squat form?', live(), { aiAvailable: true, shareWorkoutData: false })
    expect(JSON.parse(f.mock.calls[0][1].body as string).context).toBeNull()
  })

  it('falls back to rules, and says why, when the AI call fails', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ code: 'ai_unavailable' }), { status: 502 })))
    const a = await askAssistant([], 'How can I improve my squat form?', live(), { aiAvailable: true, shareWorkoutData: true })
    expect(a.source).toBe('rule')
    expect(a.note).toMatch(/did not answer/)
    expect(a.text).toMatch(/rep 8/)
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('network')))
    const b = await askAssistant([], 'hi', live(), { aiAvailable: true, shareWorkoutData: true })
    expect(b.note).toMatch(/could not be reached/)
  })
})

describe('visible answers never show workout JSON or internal text', () => {
  const NO_WORKOUT = "You don't have an active workout right now. Start an exercise session to track your repetitions."
  const RULES = { aiAvailable: true, shareWorkoutData: true }
  afterEach(() => vi.unstubAllGlobals())

  it('no active workout: exact message, no JSON, no AI call', async () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    for (const q of ['How many reps are left?', 'How many reps do I have left?', 'How many reps have I done?']) {
      const a = await askAssistant([], q, emptyContext(10, 'any'), RULES)
      expect(a.text, q).toBe(NO_WORKOUT)
      expect(a.text, q).not.toMatch(/[{}]|json/i)
    }
    expect(f).not.toHaveBeenCalled()
  })

  it('active workout with 5 of 10 reps: exact wording from the measured values', async () => {
    const f = vi.fn()
    vi.stubGlobal('fetch', f)
    const a = await askAssistant([], 'How many reps are left?', live({ targetReps: 10, reps: 5, repsRemaining: 5 }), RULES)
    expect(a.text).toBe('You have completed 5 out of 10 repetitions. You have 5 reps left.')
    expect(a.text).not.toMatch(/[{}]|json/i)
    expect(f).not.toHaveBeenCalled()
  })

  it('missing measurements are reported as missing, never invented', async () => {
    const a = await askAssistant([], 'How many reps are left?', live({ targetReps: 10, reps: null, repsRemaining: null }), RULES)
    expect(a.text).toBe('Repetitions have not been measured yet.')
  })

  it('rule answers contain no JSON, prompt text or dataset labels', () => {
    const contexts = [emptyContext(10, 'any'), live(), live({ view: 'front', reps: null, repsRemaining: null })]
    const questions = ['How many reps left?', 'What is my knee angle?', 'How was my depth?', 'Is my tracking OK?', 'How long have I been going?', 'Give me a warm-up']
    for (const c of contexts) for (const q of questions) {
      expect(ruleAnswer(q, c), q).not.toMatch(/[{}]|json|WORKOUT_CONTEXT|REFERENCE|USER QUESTION|\\bQ:|\\bA:/)
    }
  })

  it('rep counts stay off the AI; other questions still go to it', async () => {
    const f = vi.fn().mockResolvedValue(new Response(JSON.stringify({ source: 'ai', text: 'Keep your chest up.' }), { status: 200 }))
    vi.stubGlobal('fetch', f)
    await askAssistant([], 'How many reps are left?', live(), RULES)
    expect(f).not.toHaveBeenCalled()
    const a = await askAssistant([], 'How many reps should I do?', live(), RULES)
    expect(a.source).toBe('ai')
    expect(f).toHaveBeenCalledTimes(1)
  })
})
