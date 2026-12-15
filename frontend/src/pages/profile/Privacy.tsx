import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Download, Trash2 } from 'lucide-react'
import BackLink from '../../components/ui/BackLink'
import Button from '../../components/ui/Button'
import Dialog from '../../components/ui/Dialog'
import Switch from '../../components/ui/Switch'
import { exportAllData } from '../../features/account/exportData'
import { askImportAgain, useImportDecision } from '../../features/account/importDevice'
import { useAuth } from '../../features/auth/authContext'
import { removeAcoustic } from '../../features/checkin/store'
import { downloadText } from '../../features/history/history'
import { updateConsents, useProfile } from '../../features/profile/profileStore'
import { getSupabase } from '../../lib/supabase'
import { formatDateTime, label, useT } from '../../i18n'

interface AuditRow { id: number | string; actor_id: string | null; actor_name: string; action: string; detail: unknown; created_at: string }
interface SentRow { id: string; channel: string; kind: string; recipient: string; status: string; created_at: string }

export default function Privacy() {
  const t = useT()
  const { status, user, deleteAccount } = useAuth()
  const { consents } = useProfile()
  const decision = useImportDecision()
  const [msg, setMsg] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [word, setWord] = useState('')
  const [busy, setBusy] = useState(false)
  const [audit, setAudit] = useState<AuditRow[] | null>(null)
  const [sent, setSent] = useState<SentRow[]>([])
  const account = status === 'signed-in'

  useEffect(() => {
    const c = getSupabase()
    if (!c || !user) return
    let off = false
    void c.from('audit_log').select('id,actor_id,actor_name,action,detail,created_at').eq('subject_id', user.id).order('created_at', { ascending: false }).limit(50).then(({ data }) => !off && setAudit((data ?? []) as AuditRow[]))
    void c.from('notification_history').select('id,channel,kind,recipient,status,created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(20).then(({ data }) => !off && setSent((data ?? []) as SentRow[]))
    return () => {
      off = true
    }
  }, [user])

  const download = async () => {
    setBusy(true)
    setMsg(null)
    try {
      downloadText(`moveguard-my-data-${new Date().toISOString().slice(0, 10)}.json`, await exportAllData(), 'application/json')
    } catch {
      setMsg(t('pv.exportFail'))
    }
    setBusy(false)
  }
  const wipeDevice = () => {
    if (!window.confirm(t('pv.deleteDeviceAsk'))) return
    for (const k of Object.keys(localStorage)) if (k.startsWith('moveguard.') && !k.includes(':')) localStorage.removeItem(k)
    for (const k of Object.keys(sessionStorage)) if (k.startsWith('moveguard.')) sessionStorage.removeItem(k)
    window.location.assign('/')
  }
  const erase = async () => {
    setBusy(true)
    const r = await deleteAccount()
    setBusy(false)
    if (r === 'deleted') return
    setDeleting(false)
    setMsg(t(r === 'not_available' ? 'pv.deleteUnavailable' : 'c.failed'))
  }
  const opened = audit?.filter((a) => a.actor_id !== user?.id) ?? []

  return (
    <div className="page page--narrow">
      <BackLink to="/profile" />
      <h1 className="h1">{t('pr.privacy')}</h1>
      <section className="card card--light stack">
        <p>{t('pv.what')}</p>
        <p className="note">{t(account ? 'pv.onAccount' : 'sync.device')}</p>
        <Button variant="secondary" icon={<Download size={20} aria-hidden="true" />} disabled={busy} onClick={() => void download()}>{t('pv.export')}</Button>
        {account && decision !== 'ask' && <Button variant="secondary" onClick={askImportAgain}>{t('pr.importAgain')}</Button>}
        {msg && <p className="note note--bad" role="alert">{msg}</p>}
      </section>

      <section className="card card--light stack">
        <h2 className="h2">{t('pv.consents')}</h2>
        <Switch label={t('coach.share')} hint={t('coach.shareHint')} checked={consents.shareWorkoutDataWithAI} onChange={(on) => updateConsents({ shareWorkoutDataWithAI: on })} />
        <Switch
          label={t('ck.trends')} hint={t('ck.trendsHint')} checked={consents.voiceTrends}
          onChange={(on) => {
            if (!on && !window.confirm(t('ck.withdrawAsk'))) return
            if (!on) removeAcoustic()
            updateConsents({ voiceTrends: on })
          }}
        />
        <Link to="/safety" className="link">{t('sf.title')}</Link>
        <Link to="/care" className="link">{t('pr.care')}</Link>
      </section>

      {account && (
        <>
          <section className="card card--light stack">
            <h2 className="h2">{t('pv.log')}</h2>
            {audit === null ? <p className="note">{t('c.loading')}</p> : opened.length === 0 ? <p className="note">{t('care.noAccess')}</p> : (
              <ul className="rows">{opened.map((a) => <li key={a.id}><div className="rows__main"><strong>{a.action === 'record_opened' ? t('pv.l.opened', { name: a.actor_name }) : `${a.actor_name}: ${a.action.replace(/_/g, ' ')}`}</strong><span>{formatDateTime(a.created_at)}</span></div></li>)}</ul>
            )}
          </section>
          {sent.length > 0 && (
            <section className="card card--light stack">
              <h2 className="h2">{t('pr.notifications')}</h2>
              <ul className="rows">{sent.map((n) => <li key={n.id}><div className="rows__main"><strong>{n.recipient} · {label(t, 'em.st', n.status)}</strong><span>{formatDateTime(n.created_at)}</span></div></li>)}</ul>
            </section>
          )}
        </>
      )}

      <section className="card card--light stack">
        {account ? (
          <Button variant="danger" icon={<Trash2 size={20} aria-hidden="true" />} onClick={() => setDeleting(true)}>{t('pv.delete')}</Button>
        ) : (
          <Button variant="danger" icon={<Trash2 size={20} aria-hidden="true" />} onClick={wipeDevice}>{t('pv.deleteDevice')}</Button>
        )}
        {account && <Button variant="secondary" to="/auth/reset">{t('auth.setNew')}</Button>}
      </section>

      {deleting && (
        <Dialog title={t('pv.delete')} onClose={() => setDeleting(false)}>
          <p>{t('pv.deleteAsk')}</p>
          <input className="input" aria-label="DELETE" autoCapitalize="characters" value={word} onChange={(e) => setWord(e.target.value)} />
          <div className="row">
            <Button variant="danger" disabled={word !== 'DELETE' || busy} onClick={() => void erase()}>{t('pv.delete')}</Button>
            <Button variant="secondary" onClick={() => setDeleting(false)}>{t('c.cancel')}</Button>
          </div>
        </Dialog>
      )}
    </div>
  )
}
