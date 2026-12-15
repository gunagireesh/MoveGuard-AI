import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { Bot, Mic, MicOff, Send, ShieldAlert, Square, Volume2, VolumeX } from 'lucide-react'
import { askAssistant, type ChatTurn } from '../../features/assistant/assistantClient'
import { describeContext, type WorkoutContext } from '../../features/assistant/context'
import { updateConsents, updateSettings, useProfile } from '../../features/profile/profileStore'
import { canListen, canSpeak, listenOnce } from '../../features/voice/speech'
import { getPlayback, playVoice, stopVoice, subscribePlayback, unlockAudio } from '../../features/voice/voicePlayer'
import { useBackendStatus } from '../../lib/useBackendStatus'

const SUGGESTIONS_LIVE = ['How many reps do I have left?', 'Is my tracking OK?', 'How was my depth?', 'Any form feedback?']
const SUGGESTIONS_GENERAL = ['How do I do a squat?', 'How do I do a push-up?', 'Suggest a warm-up', 'How long should I rest?', 'Beginner routine?']

const PROVIDER_NAME: Record<string, string> = { gemini: 'Google Gemini', anthropic: 'Claude (Anthropic)' }

const SOURCE_LABEL = { ai: 'AI-generated', rule: 'Rule-based answer', safety: 'Safety message' } as const

interface Props {
  getContext: () => WorkoutContext
  /** Shown with safety messages, e.g. to open the emergency screen. */
  onEmergency?: () => void
  compact?: boolean
}

export default function AssistantChat({ getContext, onEmergency, compact = false }: Props) {
  const profile = useProfile()
  const { status, checked } = useBackendStatus()
  const [turns, setTurns] = useState<ChatTurn[]>([])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [listening, setListening] = useState(false)
  const [voiceNote, setVoiceNote] = useState<string | null>(null)
  const [contextLine, setContextLine] = useState(() => describeContext(getContext()))
  const stopListen = useRef<(() => void) | null>(null)
  const endRef = useRef<HTMLDivElement>(null)
  const readAloud = profile.settings.readAnswersAloud
  const aiOn = status.ai.available
  const aiName = PROVIDER_NAME[status.ai.provider ?? ''] ?? 'the AI service'
  const aiVoice = status.voice?.available ?? false
  const playback = useSyncExternalStore(subscribePlayback, getPlayback)

  useEffect(() => {
    const id = window.setInterval(() => setContextLine(describeContext(getContext())), 1000)
    return () => window.clearInterval(id)
  }, [getContext])

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' })
  }, [turns, busy])

  useEffect(
    () => () => {
      stopListen.current?.()
      stopVoice()
    },
    [],
  )

  const ask = async (q: string) => {
    const question = q.trim()
    if (!question || busy) return
    stopVoice()
    if (readAloud && aiVoice) unlockAudio() // must happen inside the tap, before any await
    setInput('')
    const history = turns
    setTurns((t) => [...t, { role: 'user', content: question }])
    setBusy(true)
    const ctx = getContext()
    const ans = await askAssistant(history, question, ctx, { aiAvailable: aiOn, shareWorkoutData: profile.consents.shareWorkoutDataWithAI })
    setTurns((t) => [...t, { role: 'assistant', content: ans.text, source: ans.source, model: ans.model, note: ans.note, examplesUsed: ans.examplesUsed }])
    setBusy(false)
    // The question is at history.length, so this answer is the next one.
    if (readAloud) void playVoice(history.length + 1, ans.text, aiVoice)
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    void ask(input)
  }

  const toggleListen = () => {
    if (listening) {
      stopListen.current?.()
      return
    }
    setVoiceNote(null)
    const stop = listenOnce(
      (text) => void ask(text),
      (err) => {
        setListening(false)
        stopListen.current = null
        if (err && err !== 'no-speech' && err !== 'aborted') setVoiceNote(err === 'not-allowed' ? 'Microphone permission was denied.' : `Voice input stopped (${err}).`)
      },
    )
    if (stop) {
      stopListen.current = stop
      setListening(true)
    } else setVoiceNote('Voice input is not supported in this browser.')
  }

  const suggestions = getContext().source === 'live-session' ? SUGGESTIONS_LIVE : SUGGESTIONS_GENERAL

  return (
    <div className={`chat ${compact ? 'chat--compact' : ''}`}>
      <div className="chat__status">
        <span className={`chat__mode chat__mode--${aiOn ? 'ai' : 'rule'}`}>
          {!checked ? 'Checking AI service…' : aiOn ? `AI on (${aiName})` : 'Rule-based mode (no AI service configured)'}
        </span>
        <span className="chat__context">{contextLine}</span>
      </div>

      <div className="chat__log" aria-live="polite">
        {turns.length === 0 && (
          <div className="chat__empty">
            <Bot size={28} aria-hidden="true" />
            <p>Ask about your reps, depth, joint angles, tracking, warm-ups, rest or exercise technique. I give fitness information, not medical advice.</p>
          </div>
        )}
        {turns.map((t, i) => (
          <div key={i} className={`chat__msg chat__msg--${t.role} ${t.source === 'safety' ? 'chat__msg--safety' : ''}`}>
            {t.role === 'assistant' && (
              <span className={`chat__source chat__source--${t.source}`}>
                {t.source === 'safety' && <ShieldAlert size={12} aria-hidden="true" />} {SOURCE_LABEL[t.source ?? 'rule']}
                {t.source === 'ai' && t.model ? ` · ${t.model}` : ''}
              </span>
            )}
            <p>{t.content}</p>
            {t.note && <p className="chat__note">{t.note}</p>}
            {!!t.examplesUsed && (
              <p className="chat__note">
                {t.examplesUsed} matching example{t.examplesUsed > 1 ? 's' : ''} from the Adaption dataset given to the AI as reference
              </p>
            )}
            {t.role === 'assistant' && (aiVoice || canSpeak()) && (
              <div className="chat__voice">
                {playback.id === i && playback.state !== 'idle' ? (
                  <button type="button" className="btn btn--secondary chat__speak" onClick={stopVoice} aria-label="Stop playback">
                    <Square size={14} aria-hidden="true" /> Stop
                  </button>
                ) : (
                  <button type="button" className="btn btn--secondary chat__speak" onClick={() => void playVoice(i, t.content, aiVoice)} aria-label="Speak this answer">
                    <Volume2 size={14} aria-hidden="true" /> Speak
                  </button>
                )}
                {playback.id === i && (
                  <span className="chat__note" role="status">
                    {playback.state === 'loading' && 'Preparing audio…'}
                    {playback.state === 'playing' && (playback.engine === 'elevenlabs' ? 'AI voice (ElevenLabs)' : aiVoice ? 'AI voice unavailable, using the browser voice' : 'Browser voice')}
                    {playback.error}
                  </span>
                )}
              </div>
            )}
            {t.source === 'safety' && onEmergency && (
              <button type="button" className="btn btn--secondary chat__sos" onClick={onEmergency}>
                Open emergency options
              </button>
            )}
          </div>
        ))}
        {busy && <div className="chat__msg chat__msg--assistant chat__typing">Thinking…</div>}
        <div ref={endRef} />
      </div>

      <div className="chat__chips">
        {suggestions.map((s) => (
          <button key={s} type="button" className="chip" onClick={() => void ask(s)} disabled={busy}>
            {s}
          </button>
        ))}
      </div>

      <form className="chat__form" onSubmit={submit}>
        <input
          className="input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask the exercise assistant…"
          maxLength={500}
          aria-label="Question for the exercise assistant"
        />
        {canListen() && (
          <button type="button" className={`icon-btn ${listening ? 'icon-btn--active' : ''}`} onClick={toggleListen} aria-label={listening ? 'Stop voice input' : 'Ask by voice'} title="Ask by voice">
            {listening ? <MicOff size={18} /> : <Mic size={18} />}
          </button>
        )}
        <button type="submit" className="icon-btn icon-btn--primary" disabled={busy || !input.trim()} aria-label="Send">
          <Send size={18} />
        </button>
      </form>

      <div className="chat__options">
        {(aiVoice || canSpeak()) && (
          <label className="toggle">
            <input
              type="checkbox"
              checked={readAloud}
              onChange={(e) => {
                if (!e.target.checked) stopVoice()
                updateSettings({ readAnswersAloud: e.target.checked })
              }}
            />
            {readAloud ? <Volume2 size={14} aria-hidden="true" /> : <VolumeX size={14} aria-hidden="true" />} Read answers aloud
          </label>
        )}
        {aiOn && (
          <label className="toggle">
            <input type="checkbox" checked={profile.consents.shareWorkoutDataWithAI} onChange={(e) => updateConsents({ shareWorkoutDataWithAI: e.target.checked })} />
            Share workout numbers with the AI service
          </label>
        )}
      </div>
      <p className="chat__privacy">
        {aiOn
          ? `AI answers come from ${aiName} through the MoveGuard server. Your chat messages and, if allowed, your workout numbers (reps, angles, tracking) are sent, never camera images.`
          : 'Answers are produced on this device by fixed rules from your measured workout data.'}
        {aiVoice && ' When you press Speak, the answer text is sent to ElevenLabs to create the audio.'}
        {canListen() && ' Voice input uses your browser’s speech service; in Chrome the audio is sent to Google for recognition.'}
        {voiceNote && <strong> {voiceNote}</strong>}
      </p>
    </div>
  )
}
