import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { Bot, Mic, MicOff, Send, ShieldAlert, Square, Volume2 } from 'lucide-react'
import { LANGUAGE_NAMES, usePerson } from '../../features/account/personStore'
import { askAssistant, type ChatTurn } from '../../features/assistant/assistantClient'
import type { WorkoutContext } from '../../features/assistant/context'
import { updateConsents, updateSettings, useProfile } from '../../features/profile/profileStore'
import { canListen, canSpeak, listenOnce } from '../../features/voice/speech'
import { getPlayback, playVoice, stopVoice, subscribePlayback, unlockAudio } from '../../features/voice/voicePlayer'
import { useT } from '../../i18n'
import { useBackendStatus } from '../../lib/useBackendStatus'
import Switch from '../ui/Switch'

const PROVIDER_NAME: Record<string, string> = { gemini: 'Google Gemini', anthropic: 'Claude (Anthropic)' }

interface Props {
  getContext: () => WorkoutContext
  /** Shown with safety messages, e.g. to open the emergency screen. */
  onEmergency?: () => void
  compact?: boolean
}

export default function AssistantChat({ getContext, onEmergency, compact = false }: Props) {
  const t = useT()
  const { language } = usePerson()
  const profile = useProfile()
  const { status } = useBackendStatus()
  const [turns, setTurns] = useState<ChatTurn[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [listening, setListening] = useState(false)
  const [voiceNote, setVoiceNote] = useState(false)
  const stopListen = useRef<(() => void) | null>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const readAloud = profile.settings.readAnswersAloud
  const aiOn = status.ai.available
  const aiVoice = status.voice?.available ?? false
  const playback = useSyncExternalStore(subscribePlayback, getPlayback)

  useEffect(() => {
    if (turns.length || busy) endRef.current?.scrollIntoView({ block: 'nearest' })
  }, [turns, busy])

  useEffect(
    () => () => {
      stopListen.current?.()
      stopVoice()
    },
    [],
  )
  // Built-in answers are always in English, so they are read with an English voice.
  const voiceLanguage = (turn: ChatTurn) => (turn.source === 'rule' ? 'en' : language)

  const ask = async (q: string) => {
    const question = q.trim()
    if (!question || busy) return
    stopVoice()
    if (readAloud && aiVoice) unlockAudio() // must happen inside the tap, before any await
    setInput('')
    const history = turns
    setTurns((x) => [...x, { role: 'user', content: question }])
    setBusy(true)
    const ans = await askAssistant(history, question, getContext(), { aiAvailable: aiOn, shareWorkoutData: profile.consents.shareWorkoutDataWithAI, language })
    const turn: ChatTurn = { role: 'assistant', content: ans.text, source: ans.source, note: ans.note }
    setTurns((x) => [...x, turn])
    setBusy(false)
    // The question is at history.length, so this answer is the next one.
    if (readAloud) void playVoice(history.length + 1, ans.text, aiVoice, voiceLanguage(turn))
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    void ask(input)
  }

  const toggleListen = () => {
    if (listening) return stopListen.current?.()
    setVoiceNote(false)
    const stop = listenOnce(
      (text) => void ask(text),
      (err) => {
        setListening(false)
        stopListen.current = null
        if (err && err !== 'no-speech' && err !== 'aborted') setVoiceNote(true)
      },
    )
    stopListen.current = stop
    setListening(stop !== null)
  }

  return (
    <div className={`chat ${compact ? 'chat--compact' : ''}`}>
      <div className="chat__log" aria-live="polite">
        {turns.length === 0 && (
          <div className="chat__empty">
            <Bot size={28} aria-hidden="true" />
            <p>{t('coach.empty')}</p>
          </div>
        )}
        {turns.map((m, i) => (
          <div key={i} className={`chat__msg chat__msg--${m.role} ${m.source === 'safety' ? 'chat__msg--safety' : ''}`}>
            {m.role === 'assistant' && (
              <span className={`chat__source chat__source--${m.source}`}>
                {m.source === 'safety' && <ShieldAlert size={12} aria-hidden="true" />} {t(`coach.${m.source ?? 'rule'}`)}
              </span>
            )}
            <p lang={m.source === 'rule' ? 'en' : undefined}>{m.content}</p>
            {m.note && <p className="chat__note">{t('coach.ruleNote')}</p>}
            {m.role === 'assistant' && (aiVoice || canSpeak()) && (
              <div className="chat__voice">
                {playback.id === i && playback.state !== 'idle' ? (
                  <button type="button" className="btn btn--secondary chat__speak" onClick={stopVoice}>
                    <Square size={14} aria-hidden="true" /> {t('coach.stopListen')}
                  </button>
                ) : (
                  <button type="button" className="btn btn--secondary chat__speak" onClick={() => void playVoice(i, m.content, aiVoice, voiceLanguage(m))}>
                    <Volume2 size={14} aria-hidden="true" /> {t('coach.listen')}
                  </button>
                )}
                {playback.id === i && (
                  <span className="chat__note" role="status">
                    {playback.state === 'loading' && t('c.loading')}
                    {playback.state === 'playing' && playback.engine === 'browser' && aiVoice && t('v.fallback')}
                    {playback.error && (playback.error === 'no-voice' ? t('v.noVoice', { language: LANGUAGE_NAMES[voiceLanguage(m)] }) : t('c.failed'))}
                  </span>
                )}
              </div>
            )}
            {m.source === 'safety' && onEmergency && (
              <button type="button" className="btn btn--danger chat__sos" onClick={onEmergency}>
                SOS
              </button>
            )}
          </div>
        ))}
        {busy && <div className="chat__msg chat__msg--assistant chat__typing">{t('coach.thinking')}</div>}
        <div ref={endRef} />
      </div>

      <div className="chat__chips">
        {(['coach.q1', 'coach.q2', 'coach.q3'] as const).map((k) => (
          <button key={k} type="button" className="chip" onClick={() => void ask(t(k))} disabled={busy}>
            {t(k)}
          </button>
        ))}
      </div>

      <form className="chat__form" onSubmit={submit}>
        <input className="input" value={input} onChange={(e) => setInput(e.target.value)} placeholder={t('coach.ask')} maxLength={500} aria-label={t('coach.ask')} />
        {canListen() && (
          <button type="button" className={`icon-btn ${listening ? 'icon-btn--active' : ''}`} onClick={toggleListen} aria-pressed={listening} aria-label={t('coach.speak')}>
            {listening ? <MicOff size={20} /> : <Mic size={20} />}
          </button>
        )}
        <button type="submit" className="icon-btn icon-btn--primary" disabled={busy || !input.trim()} aria-label={t('coach.send')}>
          <Send size={20} />
        </button>
      </form>
      {voiceNote && <p className="note note--warn" role="alert">{t('ck.noVoice')}</p>}

      <details className="fold fold--plain">
        <summary>{t('pr.settings')}</summary>
        {(aiVoice || canSpeak()) && (
          <Switch label={t('v.readAnswers')} checked={readAloud} onChange={(on) => { if (!on) stopVoice(); updateSettings({ readAnswersAloud: on }) }} />
        )}
        {aiOn && <Switch label={t('coach.share')} hint={t('coach.shareHint')} checked={profile.consents.shareWorkoutDataWithAI} onChange={(on) => updateConsents({ shareWorkoutDataWithAI: on })} />}
        {aiOn && <p className="note">{t('coach.privacy', { ai: PROVIDER_NAME[status.ai.provider ?? ''] ?? 'AI' })}</p>}
        {canListen() && <p className="note">{t('ck.browserNote')}</p>}
      </details>
      <p className="note">{t('coach.aiNote')}</p>
    </div>
  )
}
