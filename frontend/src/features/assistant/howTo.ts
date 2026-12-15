import { CATALOGUE } from '../library/catalogue'

/** "How do I do a push-up?" answered from the exercise library. Squats keep their own, longer answer. */
export function howTo(question: string, current: string): string | null {
  const q = question.toLowerCase().replace(/[-\s]+/g, ' ')
  if (!/\bhow (do|to|should)\b|explain|teach|technique|what is/.test(q)) return null
  const plain = (s: string) => s.toLowerCase().replace(/\(.*\)/, '').replace(/[-\s]+/g, ' ').trim()
  const named = CATALOGUE.filter((c) => c.id !== 'squat' && (q.includes(plain(c.name)) || q.includes(c.id.replace(/-/g, ' ')))).sort((a, b) => b.name.length - a.name.length)[0]
  const item = named ?? (/this|it\b/.test(q) ? CATALOGUE.find((c) => c.id !== 'squat' && (plain(c.name) === plain(current) || c.tracker?.exercise === current.toLowerCase())) : undefined)
  return item ? `${item.name}: ${item.instructions.join(' ')} Safety: ${item.safety.join(' ')}` : null
}
