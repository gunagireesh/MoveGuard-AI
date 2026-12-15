import type { WorkoutContext } from './context'
import { howTo } from './howTo'
import { otherExerciseAnswer } from './otherExercises'
import type { DepthCategory } from '../squat/observations'
import type { TargetDepth } from '../profile/profileStore'

/**
 * Built-in rule-based assistant. Works with no AI service. Every statement about the user's
 * movement is computed from WorkoutContext; general advice is fixed, conservative text.
 */

export type Intent =
  | 'progress'
  | 'depth'
  | 'tracking'
  | 'knee'
  | 'hip'
  | 'duration'
  | 'form'
  | 'how-to-squat'
  | 'warm-up'
  | 'cool-down'
  | 'rest'
  | 'tired'
  | 'motivation'
  | 'routine'
  | 'breathing'
  | 'greeting'
  | 'unknown'

const INTENTS: [Intent, RegExp][] = [
  ['warm-up', /\bwarm[- ]?up|before (i|my) (start|workout|exercise)/],
  ['cool-down', /\bcool[- ]?down|stretch|after (my|the) workout/],
  ['tired', /\btired|exhausted|fatigue|worn out|no energy/],
  ['rest', /\brest\b|break between|how long.*(between|break)|recover/],
  ['tracking', /\btrack|camera|see me|visible|detect|landmark|skeleton|lighting|position (the|my) (phone|camera)/],
  ['depth', /\bdepth|deep|deeper|how low|parallel|shallow|low enough/],
  ['knee', /\bknee/],
  ['hip', /\bhip/],
  ['duration', /\bhow long|duration|time (have i|so far|elapsed)|minutes/],
  ['progress', /\brep(s|etitions?)?\b|how many|left|remaining|target|count|progress|how am i doing|so far/],
  ['form', /\bform\b|feedback|observation|wrong|mistake|improve|check (my|me)|how did i do|technique feedback/],
  ['how-to-squat', /\bhow (do|to|should) (i )?(do|perform)? ?(a )?squat|explain (the )?squat|what is a squat|squat technique|proper squat|teach me/],
  ['routine', /\broutine|plan|program|sets?\b|how often|beginner|start(ing)? out|workout for/],
  ['breathing', /\bbreath(e|ing)\b/],
  ['motivation', /\bmotivat|encourage|can'?t do (it|this)|give up|hard\b|keep going/],
  ['greeting', /^(hi|hello|hey|namaste|good (morning|evening|afternoon))\b/],
]

export function detectIntent(question: string): Intent {
  const q = question.toLowerCase().trim()
  if (/\bhow (do|to|should) i\b.*\bsquat\b|explain (the )?squat|what is a squat|teach me/.test(q)) return 'how-to-squat'
  for (const [intent, re] of INTENTS) if (re.test(q)) return intent
  return 'unknown'
}

const DEPTH_RANK: Record<DepthCategory, number> = { 'above-parallel': 0, 'near-parallel': 1, 'parallel-or-below': 2 }
const DEPTH_TEXT: Record<DepthCategory, string> = {
  'above-parallel': 'above parallel',
  'near-parallel': 'near parallel',
  'parallel-or-below': 'hips at or below knee height',
}
const TARGET_TEXT: Record<Exclude<TargetDepth, 'any'>, string> = {
  'near-parallel': 'near parallel',
  'parallel-or-below': 'hips at or below knee height',
}

function noData(c: WorkoutContext): string | null {
  if (c.source === 'none') return "You don't have an active workout right now. Start an exercise session to track your repetitions."
  return null
}

/** Rep counts from measured values only. A missing value is reported as missing, never estimated. */
function progress(c: WorkoutContext): string {
  const nd = noData(c)
  if (nd || c.reps === null) return nd ?? 'Repetitions have not been measured yet.'
  const done = `${c.reps} out of ${c.targetReps} repetitions`
  let out = c.source === 'live-session' ? `You have completed ${done}.` : `In your last session you completed ${done}.`
  if (c.repsRemaining === 0) out += ' You reached your target. Nice work! Take a short rest before another set.'
  else if (c.repsRemaining !== null) {
    const left = `${c.repsRemaining} ${c.repsRemaining === 1 ? 'rep' : 'reps'}`
    out += c.source === 'live-session' ? ` You have ${left} left.` : ` You were ${left} short of your target.`
  }
  if (c.shallowAttempts) out += ` ${c.shallowAttempts} movement${c.shallowAttempts === 1 ? ' was' : 's were'} too shallow to count.`
  return out
}

function depth(c: WorkoutContext): string {
  const nd = noData(c)
  if (nd) return nd
  if (c.view !== 'side') return 'Depth is only measured in Side view. Switch to Side view and stand side-on to the camera if you want depth feedback.'
  const d = c.lastRep?.depthCategory ?? null
  if (!c.lastRep || d === null) return 'I could not measure depth for a counted rep yet. Make sure your hip, knee and ankle on the near side are clearly visible.'
  let out = `Your last counted rep (rep ${c.lastRep.index}) was ${DEPTH_TEXT[d]}.`
  if (c.targetDepth !== 'any') {
    const target = c.targetDepth
    if (DEPTH_RANK[d] < DEPTH_RANK[target]) out += ` That appears shallower than your configured target (${TARGET_TEXT[target]}). Only go deeper if it feels comfortable and you can keep control; depth is a goal, not a requirement.`
    else out += ` That meets your configured target (${TARGET_TEXT[target]}).`
  } else {
    out += ' You have not set a depth target. You can set one in Safety & settings.'
  }
  return out
}

function tracking(c: WorkoutContext): string {
  const tips = 'Tips: place the camera about hip height, 2 to 3 metres away, so your whole body from head to feet is in the frame, with even light in front of you.'
  if (c.source === 'none') return `Start the camera on the Camera page and MoveGuard will check whether it can see your whole body. ${tips}`
  if (c.trackingQuality === 'good') return `Body tracking is currently good${c.trackedSharePct !== null ? ` (${c.trackedSharePct}% of the session tracked so far)` : ''}. Keep the camera still.`
  if (c.trackingQuality) {
    const issues = c.trackingIssues.length ? ` Current issue: ${c.trackingIssues.join('; ')}.` : ''
    return `Your body tracking is unstable right now (${c.trackingQuality}).${issues} Please adjust your camera. ${tips}`
  }
  if (c.trackedSharePct !== null) return `Your full body was tracked in ${c.trackedSharePct}% of the last session.${c.trackedSharePct < 80 ? ' Some movement may have been missed. ' + tips : ''}`
  return tips
}

function knee(c: WorkoutContext): string {
  const nd = noData(c)
  if (nd) return nd
  const { left, right, kind } = c.kneeAngleDeg
  const fmt = (v: number | null) => (v === null ? 'not measured' : `${v}°`)
  const label = c.source === 'live-session' ? 'Current knee angle' : 'Average smallest knee angle per rep'
  let out = `${label}: left ${fmt(left)}, right ${fmt(right)}.`
  const lk = c.lastRep?.minKneeDeg
  if (c.source === 'live-session' && left === null && right === null && lk && (lk.left !== null || lk.right !== null)) {
    out = `The knee angle is not measurable at this moment. In your last counted rep (rep ${c.lastRep!.index}) the smallest knee angle was left ${fmt(lk.left)}, right ${fmt(lk.right)}.`
  }
  if (kind === 'front-plane-2d') out += ' In Front view these are 2D front-plane angles, not true knee bend, so use them to compare left and right rather than to judge depth.'
  else out += ' In Side view only the side nearest the camera is measured. A smaller angle means more knee bend.'
  const kneeObs = [...(c.lastRep?.observations ?? []), ...c.sessionObservations.map((o) => o.text)].filter((t) => /knee/i.test(t))
  if (kneeObs.length) out += ` Rule-based observation: ${[...new Set(kneeObs)].join('; ')}. A common cue is to keep your knees tracking over your toes.`
  return out
}

function hip(c: WorkoutContext): string {
  const nd = noData(c)
  if (nd) return nd
  if (c.view !== 'side' || c.hipAngleDeg === null) return 'Hip angle is only measured in Side view, for the side nearest the camera.' + (c.view === 'side' ? ' It has not been measured yet in this session.' : '')
  let out = `${c.source === 'live-session' ? 'Current hip angle' : 'Average smallest hip angle per rep'}: ${c.hipAngleDeg}°. A smaller angle means more hip bend.`
  if (c.trunkLeanDeg !== null) out += ` Trunk lean: ${c.trunkLeanDeg}° from vertical.`
  return out
}

function duration(c: WorkoutContext): string {
  if (c.durationSec === null) return noData(c) ?? 'Workout duration was not measured.'
  const m = Math.floor(c.durationSec / 60)
  const s = c.durationSec % 60
  return `${c.source === 'live-session' ? 'This session has been running for' : 'Your last session lasted'} ${m} min ${s} s.`
}

function form(c: WorkoutContext): string {
  const nd = noData(c)
  if (nd) return nd
  const lines: string[] = []
  if (c.source === 'live-session') {
    if (!c.lastRep) return 'Observations appear after your first counted rep. Keep going at a steady pace.'
    lines.push(c.lastRep.observations.length ? `Rule-based observations from rep ${c.lastRep.index}: ${c.lastRep.observations.join('; ')}.` : `Nothing stood out in rep ${c.lastRep.index} from what this camera view can measure.`)
  } else {
    if (c.sessionObservations.length) lines.push('Rule-based observations from your last session: ' + c.sessionObservations.map((o) => `${o.text} (${o.reps} rep${o.reps === 1 ? '' : 's'})`).join('; ') + '.')
    else lines.push('No rule-based observations stood out in your last session from what the camera view could measure.')
  }
  lines.push('These are movement observations from a single 2D camera, not a diagnosis. The Results page explains each one and the measurement behind it.')
  return lines.join(' ')
}

/** A question about how many reps are done or left. These are answered from the measurements, not by the AI. */
const REP_PROGRESS = /\b(reps?|repetitions?)\b.*\b(left|remain(ing|s)?|to go|done|completed|so far)\b|\b(left|remain(ing|s)?|to go|done|completed|so far)\b.*\b(reps?|repetitions?)\b/i

export function isRepProgressQuestion(question: string): boolean {
  return REP_PROGRESS.test(question)
}

export function repProgressAnswer(c: WorkoutContext): string {
  return progress(c)
}

const GENERAL: Record<'how-to-squat' | 'warm-up' | 'cool-down' | 'rest' | 'tired' | 'motivation' | 'routine' | 'breathing' | 'greeting' | 'unknown', string> = {
  'how-to-squat':
    'Bodyweight squat: 1) Stand with feet about shoulder-width apart, toes turned slightly out. 2) Brace your core and keep your chest up. 3) Push your hips back and bend your knees, keeping your knees in line with your toes. 4) Lower as far as is comfortable while your heels stay on the floor. 5) Push through your whole foot to stand up. Move slowly and with control.',
  'warm-up':
    'A simple 5-minute warm-up: 1 minute of marching or light jogging on the spot, 10 arm circles each way, 10 hip circles each way, 10 leg swings per leg, and 5 to 8 slow, shallow practice squats. Increase the range gradually.',
  'cool-down':
    'Cool-down: walk slowly for 2 to 3 minutes, then hold gentle stretches for about 20 to 30 seconds each: standing quad stretch, hamstring stretch, calf stretch and a hip-flexor lunge stretch. Stretch only to mild tension, never pain.',
  rest: 'For bodyweight squats, resting 60 to 90 seconds between sets suits most people; take longer if you need it. Use the rest timer on the Camera page. Drink some water and only start the next set when your breathing has settled.',
  tired:
    "If you're feeling tired, take a short rest. Your form usually slips before you notice fatigue, so it's fine to stop the set early, rest for 1 to 2 minutes, or finish for today. If you feel dizzy, unwell or in pain, stop now and seek help.",
  motivation: "You're doing great by showing up. Focus on smooth, controlled reps rather than speed, and celebrate each set you finish. Small, steady sessions add up.",
  routine:
    'A beginner routine: 2 to 3 sets of 8 to 12 bodyweight squats, with 60 to 90 seconds rest between sets, 2 to 3 times a week on non-consecutive days. Add reps or a set only when every rep feels controlled. Always warm up first and cool down after.',
  breathing: 'A common pattern: breathe in as you lower into the squat, and breathe out as you stand up. Don\'t hold your breath for long.',
  greeting: "Hi! I'm your MoveGuard exercise assistant. Ask me about your reps, depth, knee or hip angles, tracking, warm-ups, rest or squat technique.",
  unknown:
    'I can help with squat technique, your reps and target, depth, knee and hip angles, camera tracking, warm-ups, cool-downs, rest periods and beginner routines. Try "How many reps do I have left?" or "How do I do a squat?".',
}

export function ruleAnswer(question: string, c: WorkoutContext): string {
  const steps = howTo(question, c.exercise)
  if (steps) return steps
  if (c.exercise !== 'bodyweight squat') {
    const other = otherExerciseAnswer(question, c)
    if (other) return other
  }
  const intent = detectIntent(question)
  switch (intent) {
    case 'progress':
      return progress(c)
    case 'depth':
      return depth(c)
    case 'tracking':
      return tracking(c)
    case 'knee':
      return knee(c)
    case 'hip':
      return hip(c)
    case 'duration':
      return duration(c)
    case 'form':
      return form(c)
    case 'tired':
      return GENERAL.tired + (c.source === 'live-session' && c.reps !== null ? ` (You've done ${c.reps} of ${c.targetReps} reps so far.)` : '')
    default:
      return GENERAL[intent]
  }
}
