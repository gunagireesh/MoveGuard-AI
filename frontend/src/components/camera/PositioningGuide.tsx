import { Lightbulb, Maximize, Ruler, Smartphone, Video } from 'lucide-react'
import type { CameraView } from '../../features/pose/landmarks'

const COMMON = [
  { icon: Ruler, title: 'Distance', detail: 'Stand about 2 to 3 metres from the camera.' },
  { icon: Maximize, title: 'Full body in frame', detail: 'Head to feet must stay visible through the whole squat, including at the bottom.' },
  { icon: Smartphone, title: 'Steady camera', detail: 'Prop the phone or laptop at roughly hip height. Do not hand-hold it.' },
  { icon: Lightbulb, title: 'Lighting', detail: 'Use even light and avoid a bright window behind you.' },
]

const VIEW_TIP: Record<CameraView, { title: string; detail: string }> = {
  front: { title: 'Front view', detail: 'Face the camera directly, feet about shoulder-width apart. Both knees and feet should be visible.' },
  side: { title: 'Side view', detail: 'Turn 90° so your side faces the camera. The side nearest the camera must be fully visible.' },
}

export default function PositioningGuide({ view }: { view: CameraView }) {
  const tips = [{ icon: Video, ...VIEW_TIP[view] }, ...COMMON]
  return (
    <ul className="tip-grid">
      {tips.map(({ icon: Icon, title, detail }) => (
        <li key={title} className="tip">
          <div className="tip__icon">
            <Icon size={18} aria-hidden="true" />
          </div>
          <div>
            <p className="tip__title">{title}</p>
            <p className="tip__detail">{detail}</p>
          </div>
        </li>
      ))}
    </ul>
  )
}
