import type { Language } from '../account/personStore'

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

/** Tamil, Hindi and Telugu word stems, matched anywhere because endings change. Kept in step with the backend. Not reviewed by native clinicians. */
export const RED_FLAG_STEMS = ['வலி', 'மயக்க', 'தலைசுற்ற', 'தலை சுற்ற', 'மூச்சு', 'காயம்', 'வீக்க', 'மரத்து', 'குமட்ட', 'வாந்தி', 'நெஞ்சு', 'விழுந்து', 'दर्द', 'चक्कर', 'बेहोश', 'सांस', 'साँस', 'चोट', 'सूजन', 'सुन्न', 'उल्टी', 'मतली', 'सीने', 'छाती', 'गिर गय', 'तकलीफ', 'నొప్పి', 'తలతిరు', 'తల తిరు', 'స్పృహ', 'ఊపిరి', 'శ్వాస', 'గాయం', 'వాపు', 'తిమ్మిరి', 'వాంతి', 'వికారం', 'ఛాతీ', 'పడిపోయ']

export function hasRedFlag(text: string): boolean {
  const t = text.toLowerCase().replace(/\u2019/g, "'")
  return RED_FLAG_PATTERNS.some((re) => re.test(t)) || RED_FLAG_STEMS.some((w) => t.includes(w))
}

export const SAFETY_MESSAGE =
  "Please stop exercising now and rest somewhere safe. I'm a fitness-information assistant, not a doctor, " +
  "so I can't assess symptoms like pain, dizziness, breathing difficulty or discomfort. " +
  'If symptoms are severe, sudden or getting worse (for example chest pain, trouble breathing or fainting), ' +
  'call emergency services (112 in India) or use the SOS button. Otherwise, please speak to a doctor or ' +
  "physiotherapist before exercising again. Don't push through pain."

/** Fixed translations, never produced by an AI. Kept in step with the backend. */
export const SAFETY_MESSAGES: Record<Language, string> = {
  en: SAFETY_MESSAGE,
  ta: 'உடனே உடற்பயிற்சியை நிறுத்தி, பாதுகாப்பான இடத்தில் ஓய்வெடுங்கள். நான் மருத்துவர் அல்ல; வலி, தலைசுற்றல், மூச்சுத் திணறல் போன்ற அறிகுறிகளை என்னால் மதிப்பிட முடியாது. அறிகுறிகள் கடுமையாகவோ, திடீரெனவோ இருந்தால் அல்லது மோசமானால் 112-ஐ அழையுங்கள் அல்லது SOS பொத்தானை அழுத்துங்கள். இல்லையெனில், மீண்டும் உடற்பயிற்சி செய்யும் முன் மருத்துவரிடம் பேசுங்கள்.',
  hi: 'अभी व्यायाम रोकें और सुरक्षित जगह पर आराम करें। मैं डॉक्टर नहीं हूँ, इसलिए दर्द, चक्कर या सांस की तकलीफ जैसे लक्षणों का आकलन नहीं कर सकता। लक्षण गंभीर हों, अचानक हों या बढ़ रहे हों तो 112 पर कॉल करें या SOS बटन दबाएँ। नहीं तो दोबारा व्यायाम करने से पहले डॉक्टर या फिजियोथेरेपिस्ट से बात करें।',
  te: 'వెంటనే వ్యాయామం ఆపి, సురక్షితమైన చోట విశ్రాంతి తీసుకోండి. నేను డాక్టర్‌ని కాదు, కాబట్టి నొప్పి, తలతిరగడం, ఊపిరి ఇబ్బంది వంటి లక్షణాలను అంచనా వేయలేను. లక్షణాలు తీవ్రంగా లేదా అకస్మాత్తుగా ఉంటే, లేదా పెరుగుతుంటే 112కు కాల్ చేయండి లేదా SOS బటన్ నొక్కండి. లేకపోతే, మళ్లీ వ్యాయామం చేసే ముందు డాక్టర్‌తో మాట్లాడండి.',
}
