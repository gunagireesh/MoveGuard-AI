import type { ReactNode } from 'react'
import { useT } from '../../i18n'

/** Simple stick-figure drawings made for this app. They show the idea of a movement, not exact form. */
const FIGURES: Record<string, ReactNode> = {
  squat: <path d="M30 14v0M28 20 20 32M20 32l14 4M34 36l-4 14M28 22l14 4" />,
  'push-up': <path d="M48 26v0M44 30 12 42M42 31l2 13" />,
  lunge: <path d="M30 12v0M30 17v17M30 34l12 4v12M30 34l-8 10-10 6M30 21l6 9" />,
  plank: <path d="M50 28v0M46 32 12 40M44 33v9h8" />,
  deadlift: <path d="M44 20v0M40 23 22 28M22 28l4 11-2 12M38 24v16M32 40h12" />,
  yoga: <path d="M32 16v0M32 21v16M32 37v14M32 37l8 4-7 4M32 24 25 12M32 24l7-12" />,
  running: <path d="M36 12v0M34 17l-5 15M29 32l10 5-3 10M29 32l-5 9-10 1M33 20l9 6M33 20l-9 4" />,
  stretch: <path d="M40 18v0M37 22 24 32M24 32l0 18M24 32l20 8M36 23l8 13" />,
  core: <path d="M50 38v0M46 40H28M28 40l-6-12-8 10M42 40l4-12" />,
  arms: <path d="M32 14v0M32 19v18M32 37l-6 14M32 37l6 14M32 22l-12-8M32 22l12-8" />,
}
const BY_CATEGORY: Record<string, string> = { upper_body: 'arms', lower_body: 'squat', core: 'core', full_body: 'stretch', cardio: 'running', flexibility: 'stretch', yoga: 'yoga', rehab_guidance: 'stretch' }

export default function ExerciseIcon({ id, category, size = 64 }: { id: string; category?: string; size?: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className="ex-icon" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
      {FIGURES[id] ?? FIGURES[BY_CATEGORY[category ?? ''] ?? 'stretch']}
      <path d="M6 56h52" strokeWidth="2" opacity="0.35" />
    </svg>
  )
}

/** Says plainly that the library has no photos or videos yet. */
export function PicturePlaceholder({ id, category }: { id: string; category: string }) {
  const t = useT()
  return (
    <div className="ex-media">
      <ExerciseIcon id={id} category={category} size={120} />
      <small>{t('lib.noPicture')}</small>
    </div>
  )
}
