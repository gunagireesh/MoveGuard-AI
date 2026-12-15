import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, HandHelping, HeartPulse, ListChecks, Play } from 'lucide-react'
import { Tile } from '../components/workout/WorkoutSummary'
import { usePerson } from '../features/account/personStore'
import { useSyncStatus } from '../features/account/sync'
import { useAuth } from '../features/auth/authContext'
import { useItemName } from '../features/library/names'
import { plans } from '../features/plans/store'

import { checkins } from '../features/checkin/store'
import { lastWeek, startOf, totals } from '../features/workouts/stats'
import { workouts } from '../features/workouts/store'
import { clock, formatDateTime, useT } from '../i18n'
import { ExerciseGrid } from './workout/WorkoutPicker'

export default function Home() {
  const t = useT()
  const nameOf = useItemName()
  const { fullName } = usePerson()
  const { status } = useAuth()
  const { loaded } = useSyncStatus()
  const list = workouts.useItems().map((i) => i.data)
  const week = totals(lastWeek(list))
  const last = list[0]
  const plan = plans.useItems().map((i) => i.data).find((p) => p.status === 'active')
  const [today] = useState(() => startOf('day', new Date()))
  const checked = checkins.useItems().some((k) => new Date(k.data.at) >= today)
  const first = fullName.trim().split(/\s+/)[0]
  return (
    <div className="page page--narrow">
      <h1 className="h1">{first ? t('home.hello', { name: first }) : t('home.helloNoName')}</h1>
      <Link to="/workout" className="start-btn">
        <Play size={30} aria-hidden="true" /> {t('home.start')}
      </Link>
      <section className="card card--light">
        <h2 className="h2">{t('home.week')}</h2>
        <div className="tiles">
          <Tile label={t('home.workouts')} value={week.workouts} />
          <Tile label={t('home.minutes')} value={week.minutes} />
          <Tile label={t('home.reps')} value={week.reps} />
        </div>
      </section>
      <div className="link-rows">
        {!checked && (
          <Link to="/checkin" className="link-row"><HeartPulse size={24} aria-hidden="true" /><span>{t('home.checkin')}</span><ChevronRight size={20} aria-hidden="true" /></Link>
        )}
        {plan && (
          <Link to="/plans" className="link-row"><ListChecks size={24} aria-hidden="true" /><span>{t('home.plan')}<small>{plan.title}</small></span><ChevronRight size={20} aria-hidden="true" /></Link>
        )}
        {last ? (
          <Link to={`/progress/${last.id}`} className="link-row">
            <span>{t('home.last')}<small>{nameOf(last.exercise)} · {last.reps ? `${last.reps} ${t('c.reps')}` : clock(last.holdMs ?? last.durationMs)} · {formatDateTime(last.startedAt)}</small></span>
            <ChevronRight size={20} aria-hidden="true" />
          </Link>
        ) : (
          (status === 'disabled' || loaded) && <p className="note">{t('home.none')}</p>
        )}
        <Link to="/assist" className="link-row"><HandHelping size={24} aria-hidden="true" /><span>{t('as.report')}</span><ChevronRight size={20} aria-hidden="true" /></Link>
      </div>
      <h2 className="h2">{t('home.quick')}</h2>
      <ExerciseGrid limit={4} />
    </div>
  )
}
