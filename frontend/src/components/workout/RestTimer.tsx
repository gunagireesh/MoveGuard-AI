import { useEffect, useState } from 'react'
import { Pause, Play, RotateCcw } from 'lucide-react'
import { say } from '../../features/voice/speech'
import { clock, useT } from '../../i18n'

const PRESETS = [30, 60, 90, 120]

/** Simple rest timer between sets. */
export default function RestTimer({ defaultSeconds, voice, onChangeDefault }: { defaultSeconds: number; voice: boolean; onChangeDefault: (s: number) => void }) {
  const t = useT()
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
        if (voice) say('w.restOver')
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

  return (
    <div className="rest-timer">
      <p className="rest-timer__time" role="timer">
        {clock(left * 1000)}
      </p>
      <div className="rest-timer__controls">
        {endAt === null ? (
          <button type="button" className="btn btn--primary" onClick={() => setEndAt(Date.now() + (left > 0 ? left : total) * 1000)}>
            <Play size={16} aria-hidden="true" />
            <span>{left > 0 && left < total ? t('w.resume') : t('w.start')}</span>
          </button>
        ) : (
          <button type="button" className="btn btn--secondary" onClick={() => setEndAt(null)}>
            <Pause size={16} aria-hidden="true" />
            <span>{t('w.pause')}</span>
          </button>
        )}
        <button type="button" className="btn btn--secondary" onClick={() => choose(total)} aria-label={t('w.again')}>
          <RotateCcw size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="chip-row" role="group" aria-label={t('w.rest')}>
        {PRESETS.map((p) => (
          <button key={p} type="button" aria-pressed={p === total} className={`chip ${p === total ? 'chip--on' : ''}`} onClick={() => choose(p)}>
            {p} {t('c.sec')}
          </button>
        ))}
      </div>
    </div>
  )
}
