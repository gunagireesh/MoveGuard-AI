import { apiPost } from '../../lib/api'
import type { Language } from '../account/personStore'
import type { WorkoutContext } from './context'
import { isRepProgressQuestion, repProgressAnswer, ruleAnswer } from './ruleAssistant'
import { hasRedFlag, SAFETY_MESSAGES } from './safety'

export type AnswerSource = 'ai' | 'rule' | 'safety'

export interface ChatTurn {
  role: 'user' | 'assistant'
  content: string
  source?: AnswerSource
  model?: string | null
  note?: string
  /** Adaption dataset examples given to the AI for this answer (retrieval, not fine-tuning). */
  examplesUsed?: number
}

export interface Answer {
  source: AnswerSource
  text: string
  model?: string | null
  /** Why the rule-based fallback was used, when AI was expected. */
  note?: string
  examplesUsed?: number
}

interface ServerAnswer {
  source?: 'ai' | 'safety'
  text?: string
  model?: string | null
  code?: string
  examples_used?: number
}

/**
 * Answers a question:
 * 1. Red flags (pain, dizziness, breathing difficulty...) always get the fixed safety message.
 * 2. If the server reports an AI provider, ask it, with structured workout numbers if the user allows.
 * 3. Otherwise, or on any failure, answer with the built-in rules (and say so).
 */
export async function askAssistant(history: ChatTurn[], question: string, context: WorkoutContext, opts: { aiAvailable: boolean; shareWorkoutData: boolean; language?: Language }): Promise<Answer> {
  const language = opts.language ?? 'en'
  if (hasRedFlag(question)) return { source: 'safety', text: SAFETY_MESSAGES[language] }
  // Rep counts are plain arithmetic on measured values, so they come from the measurements, never from the AI.
  if (isRepProgressQuestion(question)) return { source: 'rule', text: repProgressAnswer(context) }
  if (!opts.aiAvailable) return { source: 'rule', text: ruleAnswer(question, context) }

  const messages = [...history.filter((t) => t.source !== 'safety').map((t) => ({ role: t.role, content: t.content })), { role: 'user' as const, content: question }].slice(-12)
  while (messages.length && messages[0].role !== 'user') messages.shift()
  const res = await apiPost<ServerAnswer>('/api/assistant/chat', { messages, context: opts.shareWorkoutData ? context : null, language }, 45000)
  if (res.ok && res.data?.text && (res.data.source === 'ai' || res.data.source === 'safety')) {
    return { source: res.data.source, text: res.data.text, model: res.data.model ?? null, examplesUsed: res.data.examples_used ?? 0 }
  }
  const why = res.status === 0 ? 'the AI service could not be reached' : res.data?.code === 'ai_not_configured' ? 'no AI service is configured' : 'the AI service did not answer'
  return { source: 'rule', text: ruleAnswer(question, context), note: `Answered by built-in rules because ${why}.` }
}
