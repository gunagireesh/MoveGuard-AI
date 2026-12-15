import { useState } from 'react'
import { UserPlus } from 'lucide-react'
import Remote from '../../components/care/Remote'
import BackLink from '../../components/ui/BackLink'
import Button from '../../components/ui/Button'
import Choice from '../../components/ui/Choice'
import Switch from '../../components/ui/Switch'
import { useAuth } from '../../features/auth/authContext'
import { loadConnections, loadFeedback, permissionArgs, PERMISSIONS, permissionsOf, useRemote, type Connection, type Permissions } from '../../features/care/api'
import { getSupabase } from '../../lib/supabase'
import { formatDate, formatDateTime, useT } from '../../i18n'

/** The patient's side: who is connected, what they may see, and stopping it. */
export default function CareTeam() {
  const t = useT()
  const { user } = useAuth()
  return (
    <div className="page page--narrow">
      <BackLink to="/profile" />
      <h1 className="h1">{t('care.title')}</h1>
      <p>{t('care.intro')}</p>
      {user ? <Connected uid={user.id} /> : <p className="note note--box">{t('care.needAccount')}</p>}
    </div>
  )
}

function Connected({ uid }: { uid: string }) {
  const t = useT()
  const list = useRemote(loadConnections, `connections:${uid}`)
  const feedback = useRemote((c) => loadFeedback(c, uid), `feedback:${uid}`)
  const [failed, setFailed] = useState(false)
  const call = async (name: string, args: object) => {
    const r = await getSupabase()!.rpc(name, args)
    setFailed(!!r.error)
    list.reload()
  }
  return (
    <>
      {failed && <p className="note note--bad" role="alert">{t('c.failed')}</p>}
      <Remote state={list}>
        {(all) => {
          const mine = all.filter((c) => c.i_am_patient && ['invited', 'pending_approval', 'active'].includes(c.status))
          return mine.length ? mine.map((c) => <Member key={c.id} c={c} call={call} />) : <p className="note">{t('care.none')}</p>
        }}
      </Remote>
      <Invite onMade={list.reload} />
      <Remote state={feedback}>
        {(f) => f.length > 0 && (
          <section className="card card--light stack">
            <h2 className="h2">{t('care.feedback')}</h2>
            <ul className="rows">{f.map((m) => <li key={m.id}><div className="rows__main"><strong>{m.physiotherapist_name}</strong><span>{formatDateTime(m.created_at)}</span><p>{m.message}</p></div></li>)}</ul>
          </section>
        )}
      </Remote>
    </>
  )
}

function PermissionSwitches({ value, onChange }: { value: Permissions; onChange: (p: Permissions) => void }) {
  const t = useT()
  return PERMISSIONS.map((k) => (
    <Switch key={k} label={t(`care.s.${k}`)} disabled={k === 'notify' && !value.discomfort} checked={value[k] && (k !== 'notify' || value.discomfort)} onChange={(on) => onChange({ ...value, [k]: on, ...(k === 'discomfort' && !on ? { notify: false } : {}) })} />
  ))
}

function Member({ c, call }: { c: Connection; call: (name: string, args: object) => Promise<void> }) {
  const t = useT()
  const name = c.other_name || t(c.member_role === 'caregiver' ? 'care.caregiver' : 'care.physio')
  const [now] = useState(() => new Date())
  const old = c.status === 'invited' && c.invite_expires_at !== null && new Date(c.invite_expires_at) < now
  return (
    <section className="card card--light stack">
      <div>
        <h2 className="h2">{name}</h2>
        <p className="note">{t(c.member_role === 'caregiver' ? 'care.caregiver' : 'care.physio')} · {t(c.status === 'active' ? 'care.active' : c.status === 'invited' ? 'care.invited' : 'care.waiting')}{c.status === 'invited' && c.invite_expires_at && ` · ${old ? t('care.r.invalid_code') : t('care.expires', { date: formatDate(c.invite_expires_at) })}`}</p>
      </div>
      <PermissionSwitches value={permissionsOf(c)} onChange={(p) => void call('update_connection_permissions', { p_connection: c.id, ...permissionArgs(p) })} />
      <div className="row">
        {c.status === 'pending_approval' && (
          <>
            <Button onClick={() => void call('respond_to_connection', { p_connection: c.id, p_approve: true })}>{t('care.approve')}</Button>
            <Button variant="secondary" onClick={() => void call('respond_to_connection', { p_connection: c.id, p_approve: false })}>{t('care.reject')}</Button>
          </>
        )}
        {c.status === 'active' && <Button variant="danger" onClick={() => window.confirm(t('care.stopAsk', { name })) && void call('end_connection', { p_connection: c.id })}>{t('care.stop')}</Button>}
        {c.status === 'invited' && <Button variant="secondary" onClick={() => void call('end_connection', { p_connection: c.id })}>{t('care.cancelCode')}</Button>}
      </div>
    </section>
  )
}

function Invite({ onMade }: { onMade: () => void }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [role, setRole] = useState<'caregiver' | 'physiotherapist'>('caregiver')
  const [perms, setPerms] = useState<Permissions>({ activity: true, observations: false, discomfort: false, plans: false, notify: false })
  const [made, setMade] = useState<{ code: string; expires_at: string } | null>(null)
  const [failed, setFailed] = useState(false)
  if (made) {
    return (
      <section className="card card--light stack" role="status">
        <p>{t('care.code')}</p>
        <p className="code">{made.code.match(/.{1,4}/g)!.join(' ')}</p>
        <p className="note">{t('care.codeHint', { date: formatDate(made.expires_at) })}</p>
        <Button onClick={() => { setMade(null); setOpen(false) }}>{t('c.done')}</Button>
      </section>
    )
  }
  if (!open) return <Button icon={<UserPlus size={20} aria-hidden="true" />} onClick={() => setOpen(true)}>{t('care.invite')}</Button>
  return (
    <section className="card card--light stack">
      <h2 className="h2">{t('care.invite')}</h2>
      <Choice big label={t('care.invite')} value={role} onChange={setRole} options={[{ value: 'caregiver', label: t('care.caregiver') }, { value: 'physiotherapist', label: t('care.physio') }]} />
      <p className="field__label">{t('care.make')}</p>
      <PermissionSwitches value={perms} onChange={setPerms} />
      {failed && <p className="note note--bad" role="alert">{t('c.failed')}</p>}
      <div className="row">
        <Button
          onClick={() =>
            void getSupabase()!.rpc('create_invitation', { p_role: role, ...permissionArgs(perms) }).then(({ data, error }) => {
              setFailed(!!error)
              if (!error) {
                setMade(data as { code: string; expires_at: string })
                onMade()
              }
            })
          }
        >
          {t('care.create')}
        </Button>
        <Button variant="secondary" onClick={() => setOpen(false)}>{t('c.cancel')}</Button>
      </div>
    </section>
  )
}
