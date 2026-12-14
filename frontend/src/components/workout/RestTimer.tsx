import { useEffect, useState } from 'react'
import { Pause, Play, RotateCcw } from 'lucide-react'
import { speak } from '../../features/voice/speech'

const PRESETS = [30, 60, 90, 120]

/** Simple rest timer between sets. */
export default function RestTimer({ defaultSeconds, voice, onChangeDefault }: { defaultSeconds: number; voice: boolean; onChangeDefault: (s: number) => void }) {
  const [total, setTotal] = useState(defaultSeconds)
  const [endAt, setEndAt] = useState<number | null>(null)
  const [left, setLeft] = useState(defaultSeconds)

  useEffect(() => {
    if (endAt === null) return
    const id = window.setInterval(() => {
      const l = Math.max(0, Math.ceil((endAt - Date.now()) / 1000))
      setLeft(l)
      if (l === 0) {
        setEndAt(null)
        if (voice) speak('Rest is over. Get ready for your next set.')
        try {
          navigator.vibrate?.([200, 100, 200])
        } catch {
          // ignore
        }
      }
    }, 250)
    return () => window.clearInterval(id)
  }, [endAt, voice])

  const choose = (s: number) => {
    setTotal(s)
    setLeft(s)
    setEndAt(null)
    onChangeDefault(s)
  }

  const m = Math.floor(left / 60)
  const s = left % 60
  return (
    <div className="rest-timer">
      <p className="rest-timer__time" aria-live="polite">
        {m}:{String(s).padStart(2, '0')}
      </p>
      <div className="rest-timer__controls">
        {endAt === null ? (
          <button type="button" className="btn btn--primary" onClick={() => setEndAt(Date.now() + (left > 0 ? left : total) * 1000)}>
            <Play size={16} aria-hidden="true" />
            <span>{left > 0 && left < total ? 'Resume' : 'Start rest'}</span>
          </button>
        ) : (
          <button type="button" className="btn btn--secondary" onClick={() => setEndAt(null)}>
            <Pause size={16} aria-hidden="true" />
            <span>Pause</span>
          </button>
        )}
        <button type="button" className="btn btn--ghost" onClick={() => choose(total)} aria-label="Reset rest timer">
          <RotateCcw size={16} aria-hidden="true" />
          <span>Reset</span>
        </button>
      </div>
      <div className="chip-row" role="group" aria-label="Rest length">
        {PRESETS.map((p) => (
          <button key={p} type="button" className={`chip ${p === total ? 'chip--on' : ''}`} onClick={() => choose(p)}>
            {p < 60 ? `${p} s` : `${p / 60} min`}
          </button>
        ))}
      </div>
    </div>
  )
}
