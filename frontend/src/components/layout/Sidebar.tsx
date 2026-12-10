import { NavLink } from 'react-router-dom'
import { NAV_ITEMS } from '../../config/navigation'
import { APP } from '../../config/app'
import Brand from './Brand'

/** Desktop and tablet navigation (hidden on small screens, see BottomNav). */
export default function Sidebar() {
  return (
    <aside className="sidebar">
      <Brand />
      <nav className="sidebar__nav" aria-label="Main">
        {NAV_ITEMS.map(({ label, path, icon: Icon }) => (
          <NavLink key={path} to={path} end={path === '/'} className="sidebar__link">
            <Icon size={18} aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="sidebar__footer">
        <p className="sidebar__event">{APP.event}</p>
        <p className="sidebar__phase">{APP.phase}</p>
      </div>
    </aside>
  )
}
