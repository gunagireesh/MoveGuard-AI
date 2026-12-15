import type { Language } from '../account/personStore'

export type Command = 'pause' | 'resume' | 'stop' | 'start' | 'repeat' | 'progress' | 'library' | 'help' | 'yes' | 'no'

/**
 * Spoken commands. The order matters: the Tamil word for "pause" contains the word for "stop".
 * English works in every language. Only short phrases count, so ordinary talking does not trigger anything.
 */
const WORDS: [Command, Partial<Record<Language, string[]>>][] = [
  ['pause', { en: ['pause'], ta: ['இடைநிறுத்து', 'இடை நிறுத்து'], hi: ['रोको', 'रोकें', 'रुको', 'पॉज'], te: ['విరామం', 'పాజ్'] }],
  ['resume', { en: ['resume', 'continue'], ta: ['தொடர்'], hi: ['जारी'], te: ['కొనసాగ'] }],
  ['stop', { en: ['stop', 'end workout', 'finish'], ta: ['நிறுத்து', 'முடி'], hi: ['समाप्त', 'खत्म', 'ख़त्म', 'बंद करो', 'स्टॉप'], te: ['ఆపు', 'ఆపండి', 'ముగించ', 'స్టాప్'] }],
  ['repeat', { en: ['repeat', 'say again'], ta: ['மீண்டும்'], hi: ['दोहरा', 'फिर से'], te: ['మళ్లీ', 'మళ్ళీ'] }],
  ['start', { en: ['start', 'begin'], ta: ['தொடங்கு', 'ஆரம்பி'], hi: ['शुरू'], te: ['ప్రారంభించ', 'మొదలు'] }],
  ['progress', { en: ['progress'], ta: ['முன்னேற்ற'], hi: ['प्रगति'], te: ['పురోగతి'] }],
  ['library', { en: ['library', 'exercise list'], ta: ['பட்டியல்'], hi: ['सूची', 'लाइब्रेरी'], te: ['జాబితా', 'లైబ్రరీ'] }],
  ['help', { en: ['help'], ta: ['உதவி'], hi: ['मदद'], te: ['సహాయం'] }],
  ['yes', { en: ['yes', 'ok', 'okay'], ta: ['ஆம்', 'ஆமாம்'], hi: ['हाँ', 'हां', 'जी'], te: ['అవును'] }],
  ['no', { en: ['no'], ta: ['இல்லை', 'வேண்டாம்'], hi: ['नहीं', 'मत'], te: ['కాదు', 'వద్దు'] }],
]
const MAX_WORDS = 5

export function matchCommand(heard: string, lang: Language): Command | null {
  const text = heard.toLowerCase().normalize('NFC').replace(/[.,!?।]/g, ' ').replace(/\s+/g, ' ').trim()
  if (!text || text.split(' ').length > MAX_WORDS) return null
  // "Do not stop" and similar must never end a workout.
  if (/\b(don'?t|do not|never)\b/.test(text)) return null
  if (text.includes(' ') && /(^| )मत( |$)|வேண்டாம்|వద్దు/.test(text)) return 'no'
  for (const [cmd, words] of WORDS) {
    if (words.en?.some((w) => new RegExp(`\\b${w}\\b`).test(text))) return cmd
    if (lang !== 'en' && words[lang]?.some((w) => text.includes(w.normalize('NFC')))) return cmd
  }
  return null
}
