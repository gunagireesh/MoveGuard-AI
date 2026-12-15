import { useT } from '../../i18n'
import Brand from './Brand'
import NavLinks from './NavLinks'
import SyncBadge from './SyncBadge'

/** Desktop and tablet navigation (hidden on small screens, see BottomNav). */
export default function Sidebar() {
  const t = useT()
  return (
    <aside className="sidebar">
      <Brand />
      <nav className="sidebar__nav" aria-label={t('nav.main')}>
        <NavLinks className="sidebar__link" size={22} />
      </nav>
      <div className="sidebar__foot">
        <SyncBadge text />
      </div>
    </aside>
  )
}
