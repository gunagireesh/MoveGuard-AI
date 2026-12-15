import { getPerson, usePerson, type Language } from '../features/account/personStore'
import { en, type Key } from './en'
import { hi } from './hi'
import { ta } from './ta'
import { te } from './te'

export type { Key }
export const TEXTS: Record<Language, Record<Key, string>> = { en, ta, hi, te }
export type Vars = Record<string, string | number>

export function translate(lang: Language, key: Key, vars?: Vars): string {
  const text = TEXTS[lang][key] ?? en[key] ?? key
  return vars ? text.replace(/\{(\w+)\}/g, (all, name: string) => (name in vars ? String(vars[name]) : all)) : text
}
/** In the user's language, outside React. */
export const t = (key: Key, vars?: Vars) => translate(getPerson().language, key, vars)
export type T = typeof t
/** For components: draws again when the language changes. */
export function useT(): T {
  const { language } = usePerson()
  return (key, vars) => translate(language, key, vars)
}
/** For codes that come from stored data: shows the code itself when there is no text for it. */
export function label(tt: T, prefix: string, code: string): string {
  const key = `${prefix}.${code}`
  return key in en ? tt(key as Key) : code.replace(/[_-]/g, ' ')
}

export const LOCALE: Record<Language, string> = { en: 'en-IN', ta: 'ta-IN', hi: 'hi-IN', te: 'te-IN' }
export const locale = () => LOCALE[getPerson().language]
export const formatDate = (iso: string | Date) => new Date(iso).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' })
export const formatDateTime = (iso: string | Date) => new Date(iso).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
/** 75 s becomes "1:15". */
export const clock = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
/** For speech: "1 min 15 s". */
export const spokenTime = (tt: T, ms: number) => {
  const s = Math.round(ms / 1000)
  return s < 60 ? `${s} ${tt('c.sec')}` : `${Math.floor(s / 60)} ${tt('c.min')}${s % 60 ? ` ${s % 60} ${tt('c.sec')}` : ''}`
}
