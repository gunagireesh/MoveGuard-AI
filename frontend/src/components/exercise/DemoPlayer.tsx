import { useRef, useState } from 'react'
import { Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react'
import { videoUrl, type ExerciseDemo } from '../../features/exercises/demoCatalog'
import { useT } from '../../i18n'

type Status = 'loading' | 'playing' | 'paused' | 'failed'

const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true

/**
 * Short looping demonstration. Starts muted, and not at all when the person prefers reduced motion.
 * With no clip supplied, it shows a notice and never requests a file.
 */
export default function DemoPlayer({ demo, name }: { demo: ExerciseDemo; name: string }) {
  const t = useT()
  const src = videoUrl(demo)
  const ref = useRef<HTMLVideoElement>(null)
  const [status, setStatus] = useState<Status>('loading')
  const [muted, setMuted] = useState(true)
  const [autoStart] = useState(() => !prefersReducedMotion())

  if (!src) {
    return (
      <div className="demo-player demo-player--missing" role="img" aria-label={`${name}. ${t('demo.missing')}`}>
        <p>{t('demo.missing')}</p>
      </div>
    )
  }

  const toggle = () => {
    const v = ref.current
    if (!v) return
    if (v.paused) void v.play().catch(() => setStatus('failed'))
    else v.pause()
  }
  const replay = () => {
    const v = ref.current
    if (!v) return
    v.currentTime = 0
    void v.play().catch(() => setStatus('failed'))
  }
  const toggleSound = () => {
    const next = !muted
    setMuted(next)
    if (ref.current) ref.current.muted = next
  }

  return (
    <div className="demo-player">
      {status === 'failed' ? (
        <p className="demo-player__note" role="alert">{t('demo.failed')}</p>
      ) : (
        <video
          ref={ref}
          className="demo-player__video"
          src={src}
          aria-label={name}
          muted={muted}
          loop
          playsInline
          preload="metadata"
          autoPlay={autoStart}
          onPlaying={() => setStatus('playing')}
          onPause={() => setStatus((s) => (s === 'failed' ? s : 'paused'))}
          onWaiting={() => setStatus('loading')}
          onCanPlay={() => setStatus((s) => (s === 'loading' ? 'paused' : s))}
          onError={() => setStatus('failed')}
        />
      )}
      {status === 'loading' && <p className="demo-player__note" role="status">{t('demo.loading')}</p>}
      {status !== 'failed' && (
        <div className="demo-player__controls">
          <button type="button" className="demo-btn" onClick={toggle} aria-label={status === 'playing' ? t('demo.pause') : t('demo.play')}>
            {status === 'playing' ? <Pause size={20} aria-hidden="true" /> : <Play size={20} aria-hidden="true" />}
          </button>
          <button type="button" className="demo-btn" onClick={replay} aria-label={t('demo.replay')}>
            <RotateCcw size={20} aria-hidden="true" />
          </button>
          <button type="button" className="demo-btn" onClick={toggleSound} aria-label={muted ? t('demo.soundOn') : t('demo.soundOff')}>
            {muted ? <VolumeX size={20} aria-hidden="true" /> : <Volume2 size={20} aria-hidden="true" />}
          </button>
        </div>
      )}
    </div>
  )
}
