import { useState } from 'react'
import { HandHelping, Siren, Trash2 } from 'lucide-react'
import AssistDialog from '../components/assist/AssistDialog'
import Button from '../components/ui/Button'
import { discomfort, type DiscomfortReport } from '../features/assist/discomfort'
import { useEmergency } from '../features/emergency/emergencyContext'
import { formatDateTime, useT } from '../i18n'

export function DiscomfortLine({ d }: { d: DiscomfortReport }) {
  const t = useT()
  return (
    <div className="rows__main">
      <strong>{t(`as.${d.kind}`)}{d.bodyArea && ` (${d.bodyArea})`} · {t(`as.${d.severity}`)}</strong>
      <span>{formatDateTime(d.at)} · {t('as.started')} {t(`as.s.${d.started}`)}</span>
      {d.notes && <span>{d.notes}</span>}
    </div>
  )
}

export default function Assist() {
  const t = useT()
  const { openHelp } = useEmergency()
  const [open, setOpen] = useState(false)
  const list = discomfort.useItems().map((i) => i.data)
  return (
    <div className="page page--narrow">
      <h1 className="h1">{t('as.report')}</h1>
      <button type="button" className="start-btn" onClick={() => setOpen(true)}><HandHelping size={28} aria-hidden="true" /> {t('as.report')}</button>
      <Button variant="danger" icon={<Siren size={22} aria-hidden="true" />} onClick={() => openHelp('manual_sos')}>SOS</Button>
      <p className="note">{t('c.disclaimer')}</p>
      <section className="card card--light stack">
        <h2 className="h2">{t('as.history')}</h2>
        {list.length === 0 ? <p className="note">{t('as.none')}</p> : (
          <ul className="rows">
            {list.map((d) => (
              <li key={d.id}>
                <DiscomfortLine d={d} />
                <button type="button" className="icon-btn" aria-label={`${t('c.delete')}: ${t(`as.${d.kind}`)}, ${formatDateTime(d.at)}`} onClick={() => window.confirm(t('as.deleteAsk')) && discomfort.remove(d.id)}>
                  <Trash2 size={20} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      {open && <AssistDialog via="button" onClose={() => setOpen(false)} />}
    </div>
  )
}
