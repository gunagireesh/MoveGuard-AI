import { useEffect, useState } from 'react'
import { declineImport, findDeviceData, hasDeviceData, importDeviceData, useImportDecision, type DeviceData } from '../../features/account/importDevice'
import { useAuth } from '../../features/auth/authContext'
import { useT } from '../../i18n'
import Button from '../ui/Button'

/** Asks once after sign-in whether data made on this device before belongs to this person. */
export default function ImportPrompt() {
  const t = useT()
  const { status, user } = useAuth()
  const decision = useImportDecision()
  const [found, setFound] = useState<{ uid: string; data: DeviceData } | null>(null)
  const [later, setLater] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; workouts: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const uid = user?.id
  useEffect(() => {
    if (status !== 'signed-in' || !uid || decision !== 'ask') return
    let off = false
    void findDeviceData().then((data) => !off && setFound({ uid, data }))
    return () => {
      off = true
    }
  }, [status, uid, decision])

  if (result) {
    return (
      <div className="banner" role="status">
        <p>{result.ok ? t('import.done', { n: result.workouts }) : t('c.failed')}</p>
        <Button variant="secondary" onClick={() => setResult(null)}>{t('c.close')}</Button>
      </div>
    )
  }
  if (status !== 'signed-in' || decision !== 'ask' || later || found?.uid !== uid || !found || !hasDeviceData(found.data)) return null
  return (
    <section className="banner" aria-label={t('import.title')}>
      <div>
        <strong>{t('import.title')}</strong>
        <p>{t('import.text', { n: found.data.workouts })} {found.data.contact && t('import.contact')}</p>
      </div>
      <div className="row">
        <Button
          disabled={busy}
          onClick={() => {
            setBusy(true)
            void importDeviceData().then((r) => {
              setBusy(false)
              setResult(r)
            })
          }}
        >
          {t('import.yes')}
        </Button>
        <Button variant="secondary" onClick={() => setLater(true)}>{t('import.later')}</Button>
        <Button variant="secondary" onClick={declineImport}>{t('import.never')}</Button>
      </div>
    </section>
  )
}
