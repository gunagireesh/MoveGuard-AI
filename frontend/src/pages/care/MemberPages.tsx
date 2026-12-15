import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Bell, ChevronRight } from 'lucide-react'
import Remote from '../../components/care/Remote'
import PlanCard from '../../components/plans/PlanCard'
import ProgressView from '../../components/progress/ProgressView'
import WorkoutReport from '../../components/progress/WorkoutReport'
import BackLink from '../../components/ui/BackLink'
import Button from '../../components/ui/Button'
import Choice from '../../components/ui/Choice'
import { usePerson } from '../../features/account/personStore'
import { check } from '../../features/account/collection'
import { useAuth } from '../../features/auth/authContext'
import { loadActivity, loadAlerts, loadDiscomfort, loadFeedback, loadPatients, loadSharedWorkouts, useRemote, type Connection } from '../../features/care/api'
import { useItemName } from '../../features/library/names'
import { loadPlans } from '../../features/plans/store'
import { getSupabase } from '../../lib/supabase'
import { clock, formatDateTime, useT } from '../../i18n'
import { DiscomfortLine } from '../Assist'

/** Pages for caregivers and physiotherapists. Both see only what each patient shared with them. */
const useMe = () => useAuth().user?.id ?? ''
const usePatients = () => useRemote(loadPatients, `patients:${useMe()}`)

function EnterCode({ onDone }: { onDone: () => void }) {
  const t = useT()
  const [code, setCode] = useState('')
  const [result, setResult] = useState<string | null>(null)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    void getSupabase()!.rpc('accept_invitation', { p_code: code.replace(/[\s-]/g, '') }).then(({ data, error }) => {
      setResult(error ? 'failed' : (data as string))
      if (data === 'pending_approval') {
        setCode('')
        onDone()
      }
    })
  }
  return (
    <form className="card card--light stack" onSubmit={submit}>
      <label className="field">
        <span className="field__label">{t('care.enter')}</span>
        <input className="input input--big" value={code} maxLength={20} autoCapitalize="characters" autoComplete="off" spellCheck={false} onChange={(e) => setCode(e.target.value.toUpperCase())} />
      </label>
      {result && <p className={`note ${result === 'pending_approval' ? 'note--good' : 'note--bad'}`} role="status">{t(result === 'failed' ? 'c.failed' : `care.r.${result as 'invalid_code'}`)}</p>}
      <Button type="submit" disabled={code.replace(/[\s-]/g, '').length < 6}>{t('care.connect')}</Button>
    </form>
  )
}

function PatientList({ list, to = (c) => `/patients/${c.patient_id}` }: { list: Connection[]; to?: (c: Connection) => string }) {
  const t = useT()
  if (!list.length) return <p className="note note--box">{t('care.noPatients')}</p>
  return (
    <div className="link-rows">
      {list.map((c) =>
        c.status === 'active' ? (
          <Link key={c.id} to={to(c)} className="link-row"><span>{c.other_name}<small>{t('care.open')}</small></span><ChevronRight size={20} aria-hidden="true" /></Link>
        ) : (
          <div key={c.id} className="link-row"><span>{c.other_name}<small>{t('care.waitingThem')}</small></span></div>
        ),
      )}
    </div>
  )
}

export function Overview() {
  const t = useT()
  const me = useMe()
  const { fullName } = usePerson()
  const patients = usePatients()
  const alerts = useRemote((c) => loadAlerts(c, me), `alerts:${me}`)
  const unread = alerts.data?.filter((a) => !a.read_at).length ?? 0
  return (
    <div className="page page--narrow">
      <h1 className="h1">{t('home.hello', { name: fullName.split(/\s+/)[0] })}</h1>
      <Link to="/alerts" className={`link-row ${unread ? 'link-row--alert' : ''}`}>
        <Bell size={24} aria-hidden="true" />
        <span>{t('nav.alerts')}<small>{alerts.failed ? t('c.notLoaded') : alerts.data ? unread || t('care.noAlerts') : t('c.loading')}</small></span>
        <ChevronRight size={20} aria-hidden="true" />
      </Link>
      <h2 className="h2">{t('nav.patients')}</h2>
      <Remote state={patients}>{(list) => <PatientList list={list} />}</Remote>
    </div>
  )
}

export function Patients() {
  const t = useT()
  const patients = usePatients()
  return (
    <div className="page page--narrow">
      <h1 className="h1">{t('nav.patients')}</h1>
      <Remote state={patients}>{(list) => <PatientList list={list} />}</Remote>
      <EnterCode onDone={patients.reload} />
    </div>
  )
}

export function Activity() {
  const t = useT()
  const nameOf = useItemName()
  const patients = usePatients()
  const ids = patients.data?.filter((p) => p.status === 'active' && p.share_activity).map((p) => p.patient_id) ?? []
  const feed = useRemote((c) => loadActivity(c, ids), `activity:${ids.join()}`)
  return (
    <div className="page page--narrow">
      <h1 className="h1">{t('nav.activity')}</h1>
      <Remote state={patients}>
        {(list) => ids.length === 0 ? <p className="note note--box">{t(list.some((p) => p.status === 'active') ? 'care.notShared' : 'care.noPatients')}</p> : (
          <Remote state={feed}>
            {(rows) => rows.length === 0 ? <p className="note">{t('lib.noMatch')}</p> : (
              <section className="card card--light"><ul className="rows">{rows.map((w) => <li key={w.id}><div className="rows__main"><strong>{list.find((p) => p.patient_id === w.user_id)?.other_name}: {nameOf(w.exercise)}</strong><span>{formatDateTime(w.started_at)} · {w.reps ? `${w.reps} ${t('c.reps')}` : clock(w.hold_ms ?? w.duration_ms)}{w.tracking === 'manual' && ` · ${t('p.manual')}`}</span></div></li>)}</ul></section>
            )}
          </Remote>
        )}
      </Remote>
    </div>
  )
}

export function Alerts() {
  const t = useT()
  const me = useMe()
  const patients = usePatients()
  const alerts = useRemote((c) => loadAlerts(c, me), `alerts:${me}`)
  const seen = async (id: number) => {
    await getSupabase()!.from('caregiver_alerts').update({ read_at: new Date().toISOString() }).eq('id', id)
    alerts.reload()
  }
  return (
    <div className="page page--narrow">
      <h1 className="h1">{t('nav.alerts')}</h1>
      <p className="note note--box">{t('care.alertNote')}</p>
      <Remote state={alerts}>
        {(list) => list.length === 0 ? <p>{t('care.noAlerts')}</p> : (
          <section className="card card--light">
            <ul className="rows">
              {list.map((a) => (
                <li key={a.id} className={a.read_at ? '' : 'is-new'}>
                  <div className="rows__main">
                    <strong>{patients.data?.find((p) => p.patient_id === a.patient_id)?.other_name ?? ''}</strong>
                    {a.report ? <DiscomfortLine d={a.report} /> : <span>{formatDateTime(a.created_at)}</span>}
                  </div>
                  {!a.read_at && <Button variant="secondary" onClick={() => void seen(a.id)}>{t('care.markRead')}</Button>}
                </li>
              ))}
            </ul>
          </section>
        )}
      </Remote>
    </div>
  )
}

export function PatientRecord() {
  const t = useT()
  const { id = '' } = useParams()
  const patients = usePatients()
  const c = patients.data?.find((p) => p.patient_id === id && p.status === 'active')
  return (
    <div className="page page--narrow">
      <BackLink to="/patients" />
      <Remote state={patients}>{() => (c ? <Record key={c.id} c={c} /> : <p className="note note--box">{t('care.notShared')}</p>)}</Remote>
    </div>
  )
}

type Tab = 'activity' | 'discomfort' | 'plans' | 'messages'
function Record({ c }: { c: Connection }) {
  const t = useT()
  const { role } = usePerson()
  const [tab, setTab] = useState<Tab>('activity')
  const physio = role === 'physiotherapist' && c.member_role === 'physiotherapist'
  // Opening is logged first. Without the log entry the record is not shown.
  const opened = useRemote(async (s) => check(await s.rpc('open_patient_record', { p_patient: c.patient_id })).data as string, `open:${c.id}`)
  const tabs: { value: Tab; label: string }[] = [{ value: 'activity', label: t('nav.activity') }, { value: 'discomfort', label: t('p.discomfort') }, { value: 'plans', label: t('nav.plans') }]
  if (physio) tabs.push({ value: 'messages', label: 'Messages' })
  return (
    <>
      <h1 className="h1">{c.other_name}</h1>
      <p className="note">{t('care.openNote', { name: c.other_name ?? '' })}</p>
      <Choice label={c.other_name ?? ''} value={tab} onChange={setTab} options={tabs} />
      <Remote state={opened}>
        {() =>
          tab === 'activity' ? (c.share_activity ? <SharedProgress c={c} /> : <No />)
          : tab === 'discomfort' ? (c.share_discomfort ? <SharedDiscomfort id={c.patient_id} /> : <No />)
          : tab === 'plans' ? (c.share_plans ? <SharedPlans id={c.patient_id} physio={physio} /> : <No />)
          : <Messages id={c.patient_id} />
        }
      </Remote>
    </>
  )
}
const No = () => <p className="note note--box">{useT()('care.notShared')}</p>

function SharedProgress({ c }: { c: Connection }) {
  const work = useRemote((s) => loadSharedWorkouts(s, c.patient_id, c.share_observations), `work:${c.id}:${c.share_observations}`)
  return <Remote state={work}>{(list) => <ProgressView list={list} who={{ name: c.other_name ?? '', age: null }} link={(w) => `/patients/${c.patient_id}/${w.id}`} />}</Remote>
}
function SharedDiscomfort({ id }: { id: string }) {
  const t = useT()
  const s = useRemote((c) => loadDiscomfort(c, id), `discomfort:${id}`)
  return <Remote state={s}>{(l) => (l.length ? <section className="card card--light"><ul className="rows">{l.map((d) => <li key={d.id}><DiscomfortLine d={d} /></li>)}</ul></section> : <p className="note">{t('as.none')}</p>)}</Remote>
}
function SharedPlans({ id, physio }: { id: string; physio: boolean }) {
  const t = useT()
  const s = useRemote((c) => loadPlans(c, id), `plans:${id}`)
  return (
    <>
      {physio && <Button to={`/patient-plans?patient=${id}`}>Write or review plans</Button>}
      <Remote state={s}>{(l) => (l.length ? l.map((p) => <PlanCard key={p.id} plan={p} links={false} />) : <p className="note">{t('plan.empty')}</p>)}</Remote>
    </>
  )
}
function Messages({ id }: { id: string }) {
  const me = useMe()
  const s = useRemote((c) => loadFeedback(c, id), `messages:${id}`)
  const [text, setText] = useState('')
  const [failed, setFailed] = useState(false)
  const send = (e: FormEvent) => {
    e.preventDefault()
    void getSupabase()!.from('physiotherapist_feedback').insert({ patient_id: id, physiotherapist_id: me, message: text.trim() }).then(({ error }) => {
      setFailed(!!error)
      if (!error) {
        setText('')
        s.reload()
      }
    })
  }
  return (
    <section className="card card--light stack" lang="en">
      <form className="stack" onSubmit={send}>
        <label className="field"><span className="field__label">Message to the patient (shown on their Care team page)</span><textarea className="input" rows={3} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} /></label>
        {failed && <p className="note note--bad" role="alert">The message was not sent. Please try again.</p>}
        <Button type="submit" disabled={!text.trim()}>Send</Button>
      </form>
      <Remote state={s}>{(l) => <ul className="rows">{l.map((m) => <li key={m.id}><div className="rows__main"><span>{formatDateTime(m.created_at)}</span><p>{m.message}</p></div></li>)}</ul>}</Remote>
    </section>
  )
}

export function SharedWorkout() {
  const t = useT()
  const { id = '', workout = '' } = useParams()
  const patients = usePatients()
  const c = patients.data?.find((p) => p.patient_id === id && p.status === 'active')
  const work = useRemote(async (s) => (c ? loadSharedWorkouts(s, id, c.share_observations) : []), `one:${c?.id}:${c?.share_observations}`)
  const w = work.data?.find((x) => x.id === workout)
  return (
    <div className="page page--narrow">
      <BackLink to={`/patients/${id}`} />
      <Remote state={work}>{() => (w ? <WorkoutReport w={w} who={{ name: c?.other_name ?? '', age: null }} /> : <p className="note">{patients.loading ? t('c.loading') : t('lib.noMatch')}</p>)}</Remote>
      {c && !c.share_observations && <p className="note note--box">{t('care.s.observations')}: {t('care.notShared')}</p>}
    </div>
  )
}
