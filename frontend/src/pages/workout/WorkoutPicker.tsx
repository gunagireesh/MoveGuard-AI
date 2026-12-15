import { Link } from 'react-router-dom'
import { BookOpen, ClipboardPen } from 'lucide-react'
import ExerciseIcon from '../../components/workout/ExerciseIcon'
import { usePerson } from '../../features/account/personStore'
import { EXERCISE_IDS } from '../../features/exercises/types'
import { useT } from '../../i18n'

/** Exercises the camera can follow. The ones the user chose in their profile come first. */
export function ExerciseGrid({ limit }: { limit?: number }) {
  const t = useT()
  const { exerciseTypes } = usePerson()
  const ids = [...EXERCISE_IDS].sort((a, b) => Number(exerciseTypes.includes(b)) - Number(exerciseTypes.includes(a))).slice(0, limit)
  return (
    <div className="ex-grid">
      {ids.map((id) => (
        <Link key={id} to={`/workout/${id}/preview`} className="ex-card">
          <ExerciseIcon id={id} />
          <span>{t(`ex.${id}`)}</span>
        </Link>
      ))}
    </div>
  )
}

export default function WorkoutPicker() {
  const t = useT()
  return (
    <div className="page">
      <h1 className="h1">{t('w.title')}</h1>
      <ExerciseGrid />
      <div className="link-rows">
        <Link to="/workout/log" className="link-row">
          <ClipboardPen size={22} aria-hidden="true" />
          <span>{t('w.manual')}<small>{t('w.manual.hint')}</small></span>
        </Link>
        <Link to="/library" className="link-row">
          <BookOpen size={22} aria-hidden="true" />
          <span>{t('w.library')}</span>
        </Link>
      </div>
      <p className="note">{t('c.disclaimer')}</p>
    </div>
  )
}
