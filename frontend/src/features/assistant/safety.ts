/**
 * Red-flag check run BEFORE any answer is produced (AI or rules).
 * Kept in step with backend/app/assistant.py RED_FLAG_PATTERNS.
 */
const RED_FLAG_PATTERNS = [
  /\bpain(ful)?\b/, /\bhurts?\b/, /\bhurting\b/, /\bach(e|es|ing)\b/, /\bsore\b/,
  /\bdizz(y|iness)\b/, /\blight[- ]?headed\b/, /\bfaint(ed|ing)?\b/, /\bpass(ed)? out\b/, /\bblack(ed)? out\b/,
  /\bchest (pain|hurts?|tight(ness)?|pressure)\b/, /\btight chest\b/, /\bshort of breath\b/, /\bbreathless\b/, /\bcan'?t breathe\b/,
  /\b(trouble|difficulty|hard to|struggling to) breath(e|ing)\b/, /\bbreathing (is )?(hard|difficult|heavy|painful)\b/,
  /\bpalpitations?\b/, /\bheart (is )?(racing|pounding)\b/, /\bnause(a|ous)\b/, /\bvomit/,
  /\bnumb(ness)?\b/, /\btingl(e|ing)\b/, /\binjur(y|ed|ies)\b/, /\bi (fell|fall)\b/, /\bfell down\b/,
  /\bswollen\b/, /\bswelling\b/, /\bpopp?ed\b/, /\bunwell\b/, /\bdiscomfort\b/,
  /\bchest (feels?|is|gets?) (very |really |so |a bit )?(tight|heavy|painful)\b/, /\b(can'?t|cannot|can not|couldn'?t) (breathe|catch my breath|get (enough )?air)\b/,
  /\b(sharp|painful) pinch/, /\bpinch(es|ing)? (feeling )?(in|on|inside) (my|the)\b/,
]

export function hasRedFlag(text: string): boolean {
  const t = text.toLowerCase().replace(/\u2019/g, "'")
  return RED_FLAG_PATTERNS.some((re) => re.test(t))
}

export const SAFETY_MESSAGE =
  "Please stop exercising now and rest somewhere safe. I'm a fitness-information assistant, not a doctor, " +
  "so I can't assess symptoms like pain, dizziness, breathing difficulty or discomfort. " +
  'If symptoms are severe, sudden or getting worse (for example chest pain, trouble breathing or fainting), ' +
  'call emergency services (112 in India) or use the SOS button. Otherwise, please speak to a doctor or ' +
  "physiotherapist before exercising again. Don't push through pain."
