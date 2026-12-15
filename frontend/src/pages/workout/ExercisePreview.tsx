import { useSyncExternalStore } from 'react'
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowLeft, ClipboardPen, Square, Volume2 } from 'lucide-react'
import DemoPlayer from '../../components/exercise/DemoPlayer'
import { DEMOS, sessionPath } from '../../features/exercises/demoCatalog'
import { getExercise } from '../../features/exercises/registry'
import { useT } from '../../i18n'
import { getPlayback, playVoice, stopVoice, subscribePlayback } from '../../features/voice/voicePlayer'

/** Playback id for the instructions, so it never clashes with an assistant answer. */
const VOICE_ID = 9001

/**
 * Shown before a workout starts. Start Workout opens the existing session for the same exercise.
 * Nothing starts on its own: the person has to tap Start.
 */
export default function ExercisePreview() {
  const { exercise = '' } = useParams()
  const t = useT()
  const [params] = useSearchParams()
  const playback = useSyncExternalStore(subscribePlayback, getPlayback)
  const def = getExercise(exercise)
  if (!def) return <Navigate to="/workout" replace />

  const demo = DEMOS[def.id]
  const name = t(`ex.${def.id}`)
  const startHref = sessionPath(def.id, params.get('pose'))
  const speaking = playback.id === VOICE_ID && playback.state !== 'idle'
  // Instructions are written in English for now (see demoCatalog.ts), so they are read in English.
  const script = [name, ...demo.steps, `${t('demo.safety')}. ${demo.safety}`].join(' ')

  const listen = () => {
    if (speaking) stopVoice()
    else void playVoice(VOICE_ID, script, true, 'en')
  }

  return (
    <div className="page demo-page">
      <Link to="/workout" className="demo-back">
        <ArrowLeft size={20} aria-hidden="true" />
        <span>{t('demo.back')}</span>
      </Link>
      <h1 className="h1">{name}</h1>
      <p className="demo-meta">{t('demo.difficulty')}: {t(`demo.diff.${demo.difficulty}`)}</p>

      <DemoPlayer demo={demo} name={name} />

      <p className={`demo-track demo-track--${demo.tracking}`}>
        {demo.tracking === 'live' ? t('demo.track.live') : t('demo.track.exp')}
      </p>

      <button type="button" className="btn btn--secondary demo-listen" onClick={listen}>
        {speaking ? <Square size={20} aria-hidden="true" /> : <Volume2 size={20} aria-hidden="true" />}
        <span>{speaking ? t('demo.stopVoice') : t('demo.listen')}</span>
      </button>

      <dl className="demo-facts">
        <dt>{t('demo.target')}</dt>
        <dd>{demo.target}</dd>
        <dt>{t('demo.equipment')}</dt>
        <dd>{demo.equipment}</dd>
      </dl>

      <h2 className="h2">{t('demo.steps')}</h2>
      <ol className="demo-list">
        {demo.steps.map((s) => <li key={s}>{s}</li>)}
      </ol>

      <h2 className="h2">{t('demo.mistakes')}</h2>
      <ul className="demo-list">
        {demo.mistakes.map((m) => <li key={m}>{m}</li>)}
      </ul>

      <h2 className="h2">{t('demo.safety')}</h2>
      <p className="demo-safety">{demo.safety}</p>

      <div className="demo-actions">
        <Link to={startHref} className="btn btn--primary">{t('demo.start')}</Link>
        <Link to={`/workout/log?exercise=${def.id}`} className="btn btn--ghost">
          <ClipboardPen size={20} aria-hidden="true" />
          <span>{t('demo.manual')}</span>
        </Link>
      </div>
    </div>
  )
}
