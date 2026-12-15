import { describe, expect, it } from 'vitest'
import { TEXTS, translate } from '..'
import { hasRedFlag, SAFETY_MESSAGES } from '../../features/assistant/safety'
import { EXERCISES } from '../../features/exercises/registry'
import { en, type Key } from '../en'

const keys = Object.keys(en) as Key[]
const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort()
const SCRIPT = { ta: /[\u0b80-\u0bff]/, hi: /[\u0900-\u097f]/, te: /[\u0c00-\u0c7f]/ }

describe('texts in four languages', () => {
  for (const lang of ['ta', 'hi', 'te'] as const) {
    it(`${lang}: every text is there, with the same placeholders and in its own script`, () => {
      expect(Object.keys(TEXTS[lang]).sort()).toEqual([...keys].sort())
      for (const k of keys) {
        expect(TEXTS[lang][k].trim(), k).not.toBe('')
        expect(holes(TEXTS[lang][k]), k).toEqual(holes(en[k]))
      }
      const translated = keys.filter((k) => SCRIPT[lang].test(TEXTS[lang][k]))
      expect(translated.length / keys.length).toBeGreaterThan(0.95)
      for (const other of ['ta', 'hi', 'te'] as const) if (other !== lang) for (const k of keys.filter((x) => !x.startsWith('lang.'))) expect(SCRIPT[other].test(TEXTS[lang][k]), `${k} in ${lang}`).toBe(false)
    })
  }
  it('fills placeholders and keeps unknown ones visible', () => {
    expect(translate('en', 'sync.waiting', { n: 2 })).toContain('2')
    expect(translate('en', 'sync.waiting')).toContain('{n}')
  })
  it('the fixed safety message exists in every language and names 112', () => {
    for (const m of Object.values(SAFETY_MESSAGES)) expect(m).toContain('112')
  })
  it('every spoken cue of every exercise has a text', () => {
    for (const id of Object.keys(EXERCISES)) expect(`ex.${id}` in en, id).toBe(true)
  })
})

describe('danger words', () => {
  it.each(['My chest hurts', 'I feel dizzy', 'எனக்கு வலிக்கிறது', 'मुझे चक्कर आ रहा है', 'నాకు నొప్పిగా ఉంది', 'मेरे घुटने में दर्द है', 'மூச்சு விட முடியவில்லை'])('%s gets the fixed message', (q) => expect(hasRedFlag(q)).toBe(true))
  it.each(['How many reps are left?', 'எத்தனை முறை உள்ளது?', 'कितने रेप बाकी हैं?', 'ఎన్ని రెప్స్ మిగిలాయి?'])('%s does not', (q) => expect(hasRedFlag(q)).toBe(false))
})
