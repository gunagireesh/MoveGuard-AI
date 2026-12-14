import { useCallback } from 'react'
import Card from '../components/ui/Card'
import PageHeader from '../components/ui/PageHeader'
import Disclaimer from '../components/ui/Disclaimer'
import AssistantChat from '../components/assistant/AssistantChat'
import { contextFromSummary, emptyContext } from '../features/assistant/context'
import { getProfile } from '../features/profile/profileStore'
import { loadLastSession } from '../features/session/lastSession'
import { useEmergency } from '../features/emergency/emergencyContext'

export default function Assistant() {
  const emergency = useEmergency()
  const getContext = useCallback(() => {
    const { targetReps, targetDepth } = getProfile().settings
    const last = loadLastSession()
    return last ? contextFromSummary(last.summary, targetReps, targetDepth) : emptyContext(targetReps, targetDepth)
  }, [])

  return (
    <div className="page">
      <PageHeader
        eyebrow="Exercise assistant"
        title="Ask about your squats"
        description="Questions about technique, reps, warm-ups and rest. During a workout, open the assistant from the Camera page to use your live measurements."
      />
      <Card title="Chat" subtitle="Each answer is labelled as AI-generated, rule-based or a safety message">
        <AssistantChat getContext={getContext} onEmergency={() => emergency.openHelp('manual_sos')} />
      </Card>
      <Disclaimer compact />
    </div>
  )
}
