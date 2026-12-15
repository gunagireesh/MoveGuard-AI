import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus } from 'lucide-react'
import Remote from '../../components/care/Remote'
import PlanCard from '../../components/plans/PlanCard'
import PlanEditor from '../../components/plans/PlanEditor'
import ReportButtons from '../../components/progress/ReportButtons'
import BackLink from '../../components/ui/BackLink'
import Button from '../../components/ui/Button'
import { check } from '../../features/account/collection'
import { syncNow } from '../../features/account/sync'
import { useAuth } from '../../features/auth/authContext'
import { loadPatients, loadSharedWorkouts, useRemote, type Connection } from '../../features/care/api'
import { workoutsCsv } from '../../features/reports/csv'
import { loadPlans, newPlan, savePlan, type Plan } from '../../features/plans/store'
import { lastWeek, totals } from '../../features/workouts/stats'
import { getSupabase } from '../../lib/supabase'
import { formatDate } from '../../i18n'

/** Professional pages. English only, documented in docs/VOICE_AND_ACCESSIBILITY.md. */
const useMe = () => useAuth().user?.id ?? ''

// ---------------------------------------------------------------- plans for patients

export function PatientPlans() {
  const me = useMe()
  const [params, setParams] = useSearchParams()
  const patients = useRemote(loadPatients, `patients:${me}`)
  return (
    <div className="page page--narrow" lang="en">
      <h1 className="h1">Exercise plans</h1>
      <Remote state={patients}>
        {(all) => {
          const list = all.filter((p) => p.status === 'active' && p.share_plans && p.member_role === 'physiotherapist')
          if (!list.length) return <p className="note note--box">No connected patient shares exercise plans with you.</p>
          const c = list.find((p) => p.patient_id === params.get('patient')) ?? list[0]
          return (
            <>
              <label className="field">
                <span className="field__label">Patient</span>
                <select className="input" value={c.patient_id} onChange={(e) => setParams({ patient: e.target.value }, { replace: true })}>
                  {list.map((p) => <option key={p.id} value={p.patient_id}>{p.other_name}</option>)}
                </select>
              </label>
              <PlansOf key={c.patient_id} c={c} me={me} />
            </>
          )
        }}
      </Remote>
    </div>
  )
}

function PlansOf({ c, me }: { c: Connection; me: string }) {
  const s = useRemote((x) => loadPlans(x, c.patient_id), `plans:${c.patient_id}`)
  const [editing, setEditing] = useState<Plan | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const sb = getSupabase()!
  const save = async (p: Plan) => {
    try {
      await savePlan(sb, me, c.patient_id, p)
      setEditing(null)
      setProblem(null)
      s.reload()
    } catch {
      setProblem('The plan was not saved. Please try again.')
    }
  }
  const approve = async (p: Plan) => {
    const note = window.prompt(`Approve "${p.title}" for ${c.other_name}? Your name and today's date will be shown to the patient. Optional note:`, '')
    if (note === null) return
    const { error } = await sb.rpc('approve_plan', { p_plan: p.id, p_note: note.trim() || null })
    setProblem(error ? 'The plan was not approved.' : null)
    s.reload()
  }
  if (editing) return <>{problem && <p className="note note--bad" role="alert">{problem}</p>}<PlanEditor plan={editing} onSave={save} onCancel={() => setEditing(null)} /></>
  return (
    <>
      {problem && <p className="note note--bad" role="alert">{problem}</p>}
      <Button icon={<Plus size={20} aria-hidden="true" />} onClick={() => setEditing(newPlan({ source: 'clinician', status: 'draft', patientId: c.patient_id }))}>New plan for {c.other_name}</Button>
      <Remote state={s}>
        {(list) => list.map((p) => (
          <PlanCard key={p.id} plan={p} links={false}>
            {p.status === 'draft' && <p className="note note--warn">Draft. The patient cannot see it until you approve it.</p>}
            <div className="row">
              {!p.approval && <Button onClick={() => void approve(p)}>Approve</Button>}
              {p.source === 'clinician' && <Button variant="secondary" onClick={() => setEditing(p)}>Edit</Button>}
            </div>
            {p.approval && p.source === 'clinician' && <p className="note">Changing an approved plan removes the approval until you approve it again.</p>}
          </PlanCard>
        ))}
      </Remote>
    </>
  )
}

// ---------------------------------------------------------------- reports

export function Reports() {
  const patients = useRemote(loadPatients, `patients:${useMe()}`)
  return (
    <div className="page page--narrow" lang="en">
      <h1 className="h1">Reports</h1>
      <p className="note">Workouts your patients share with you. Camera measurements are observations, not a diagnosis.</p>
      <Remote state={patients}>
        {(all) => {
          const list = all.filter((p) => p.status === 'active' && p.share_activity)
          return list.length ? list.map((c) => <PatientReport key={c.id} c={c} />) : <p className="note note--box">No connected patient shares workouts with you.</p>
        }}
      </Remote>
    </div>
  )
}
function PatientReport({ c }: { c: Connection }) {
  const s = useRemote(async (x) => {
    check(await x.rpc('open_patient_record', { p_patient: c.patient_id }))
    return loadSharedWorkouts(x, c.patient_id, c.share_observations)
  }, `report:${c.id}:${c.share_observations}`)
  return (
    <section className="card card--light stack">
      <h2 className="h2">{c.other_name}</h2>
      <Remote state={s}>
        {(list) => {
          const w = totals(lastWeek(list))
          return (
            <>
              <p>Last 7 days: {w.workouts} workouts, {w.minutes} active minutes, {w.reps} reps. {list.length} saved in all.</p>
              {list.length > 0 && <ReportButtons list={list} csv={() => workoutsCsv(list)} period="All shared workouts" who={{ name: c.other_name ?? '', age: null }} file="patient" />}
            </>
          )
        }}
      </Remote>
    </section>
  )
}

// ---------------------------------------------------------------- verification

interface Request { id: string; user_id: string; legal_name: string; registration_body: string; registration_number: string; status: 'pending' | 'approved' | 'rejected'; review_note: string | null; created_at: string }
const COLUMNS = 'id,user_id,legal_name,registration_body,registration_number,status,review_note,created_at'

export function Verification() {
  const me = useMe()
  const s = useRemote(async (c) => (check(await c.from('professional_verifications').select(COLUMNS).eq('user_id', me).order('created_at', { ascending: false }).limit(5)).data ?? []) as Request[], `verification:${me}`)
  const [f, setF] = useState({ name: '', body: '', number: '' })
  const [problem, setProblem] = useState(false)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    void getSupabase()!.rpc('request_professional_verification', { p_legal_name: f.name.trim(), p_registration_body: f.body.trim(), p_registration_number: f.number.trim() }).then(({ error }) => {
      setProblem(!!error)
      s.reload()
    })
  }
  const field = (k: keyof typeof f, label: string) => (
    <label className="field"><span className="field__label">{label}</span><input className="input" required minLength={2} maxLength={k === 'number' ? 60 : 120} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>
  )
  return (
    <div className="page page--narrow" lang="en">
      <BackLink to="/profile" />
      <h1 className="h1">Physiotherapist verification</h1>
      <p>An administrator checks your registration by hand before you can connect to patients as a physiotherapist.</p>
      <Remote state={s}>
        {(list) => {
          const last = list[0]
          if (last?.status === 'pending') return <p className="note note--box">Sent on {formatDate(last.created_at)}. Waiting for an administrator.</p>
          if (last?.status === 'approved') return <div className="note note--good stack"><p>You are verified.</p><Button variant="secondary" onClick={() => void syncNow()}>Refresh my account</Button></div>
          return (
            <form className="card card--light stack" onSubmit={submit}>
              {last?.status === 'rejected' && <p className="note note--bad">Your last request was not approved. {last.review_note}</p>}
              {field('name', 'Full name on your registration')}
              {field('body', 'Registration body (for example a state council)')}
              {field('number', 'Registration number')}
              {problem && <p className="note note--bad" role="alert">The request was not sent. Please try again.</p>}
              <Button type="submit">Send request</Button>
            </form>
          )
        }}
      </Remote>
    </div>
  )
}

export function Admin() {
  const s = useRemote(async (c) => (check(await c.from('professional_verifications').select(COLUMNS).order('created_at', { ascending: false }).limit(100)).data ?? []) as Request[], 'admin:verifications')
  const [problem, setProblem] = useState(false)
  const call = async (name: string, args: object) => {
    const { error } = await getSupabase()!.rpc(name, args)
    setProblem(!!error)
    s.reload()
  }
  const review = (r: Request, approve: boolean) => {
    const note = window.prompt(approve ? `Approve ${r.legal_name}? Do this only after checking number ${r.registration_number} with ${r.registration_body}. Note:` : `Reject ${r.legal_name}? Reason shown to them:`, '')
    if (note !== null) void call('review_professional_verification', { p_request: r.id, p_approve: approve, p_note: note.trim() || null })
  }
  return (
    <div className="page page--narrow" lang="en">
      <h1 className="h1">Physiotherapist requests</h1>
      <p className="note">Check each registration with the registration body yourself. The app cannot check it. Administrators cannot see patient records.</p>
      {problem && <p className="note note--bad" role="alert">That did not work. Please try again.</p>}
      <Remote state={s}>
        {(list) => (list.length === 0 ? <p>No requests.</p> : list.map((r) => (
          <section key={r.id} className="card card--light stack">
            <h2 className="h2">{r.legal_name}</h2>
            <p>{r.registration_body}, number {r.registration_number}<br /><small>{formatDate(r.created_at)} · {r.status}</small></p>
            <div className="row">
              {r.status === 'pending' && <><Button onClick={() => review(r, true)}>Approve</Button><Button variant="secondary" onClick={() => review(r, false)}>Reject</Button></>}
              {r.status === 'approved' && <Button variant="danger" onClick={() => window.confirm(`Remove the physiotherapist role of ${r.legal_name}? Their patient connections stop working at once.`) && void call('revoke_professional_role', { p_user: r.user_id })}>Remove role</Button>}
            </div>
          </section>
        )))}
      </Remote>
    </div>
  )
}
