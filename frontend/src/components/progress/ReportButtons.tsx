import { useState } from 'react'
import { Download, FileText, Printer } from 'lucide-react'
import { usePerson } from '../../features/account/personStore'
import { downloadText } from '../../features/history/history'
import { useT } from '../../i18n'
import type { WorkoutRecord } from '../../features/workouts/types'
import Button from '../ui/Button'

const stamp = () => new Date().toISOString().slice(0, 10)

/** PDF, CSV and print for one or many workouts. `who` is another person in the professional area. */
export default function ReportButtons({ list, csv, period, who, file = 'workouts' }: { list: WorkoutRecord[]; csv: () => string; period: string; who?: { name: string; age: number | null }; file?: string }) {
  const t = useT()
  const me = usePerson()
  const [state, setState] = useState<'busy' | 'failed' | null>(null)
  const pdf = async () => {
    setState('busy')
    try {
      const { buildReport } = await import('../../features/reports/pdf')
      const doc = await buildReport(list, who ?? { name: me.fullName, age: me.age }, period)
      doc.save(`moveguard-${file}-${stamp()}.pdf`)
      setState(null)
    } catch {
      setState('failed')
    }
  }
  return (
    <div className="stack stack--tight no-print">
      <div className="row">
        <Button variant="secondary" disabled={state === 'busy'} icon={<FileText size={18} aria-hidden="true" />} onClick={() => void pdf()}>{t('p.pdf')}</Button>
        <Button variant="secondary" icon={<Download size={18} aria-hidden="true" />} onClick={() => downloadText(`moveguard-${file}-${stamp()}.csv`, csv())}>{t('p.csv')}</Button>
        <Button variant="secondary" icon={<Printer size={18} aria-hidden="true" />} onClick={() => window.print()}>{t('p.print')}</Button>
      </div>
      {state === 'failed' && <p className="note note--bad" role="alert">{t('p.pdfFail')}</p>}
      {me.language !== 'en' && <small className="note">{t('p.pdfEnglish')}</small>}
    </div>
  )
}
