import { useCallback } from 'react'
import AssistantChat from '../components/assistant/AssistantChat'
import { contextFromSummary, emptyContext } from '../features/assistant/context'
import { contextFromWorkout } from '../features/assistant/otherExercises'
import { useEmergency } from '../features/emergency/emergencyContext'
import { getProfile } from '../features/profile/profileStore'
import { workouts } from '../features/workouts/store'
import { useT } from '../i18n'

export default function Coach() {
  const t = useT()
  const { openHelp } = useEmergency()
  const getContext = useCallback(() => {
    const { targetReps, targetDepth } = getProfile().settings
    const last = workouts.all()[0]
    if (!last) return emptyContext(targetReps, targetDepth)
    return last.squat ? contextFromSummary(last.squat, last.targetReps ?? targetReps, targetDepth) : contextFromWorkout(last, [])
  }, [])
  return (
    <div className="page page--narrow">
      <div>
        <h1 className="h1">{t('coach.title')}</h1>
        <p className="lead">{t('coach.hint')}</p>
      </div>
      <section className="card card--light">
        <AssistantChat getContext={getContext} onEmergency={() => openHelp('manual_sos')} />
      </section>
    </div>
  )
}
