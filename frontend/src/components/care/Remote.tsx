import type { ReactNode } from 'react'
import { useT } from '../../i18n'
import Button from '../ui/Button'

/** Loading, failed and loaded, always told apart. */
export default function Remote<T>({ state, children }: { state: { data: T | null; failed: boolean; loading: boolean; reload: () => void }; children: (data: T) => ReactNode }) {
  const t = useT()
  return (
    <>
      {state.failed && (
        <div className="note note--bad row" role="alert"><span>{t('c.notLoaded')}</span><Button variant="secondary" onClick={state.reload}>{t('c.retry')}</Button></div>
      )}
      {state.data !== null ? children(state.data) : !state.failed && <p className="note" role="status">{t('c.loading')}</p>}
    </>
  )
}
