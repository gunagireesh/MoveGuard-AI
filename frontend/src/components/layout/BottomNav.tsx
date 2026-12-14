import { NavLink } from 'react-router-dom'
import { NAV_ITEMS } from '../../config/navigation'

/** Thumb-friendly tab bar for phones. */
export default function BottomNav() {
  return (
    <nav className="bottom-nav" aria-label="Main">
      {NAV_ITEMS.filter((item) => item.mobile).map(({ shortLabel, path, icon: Icon }) => (
        <NavLink key={path} to={path} end={path === '/'} className="bottom-nav__link">
          <Icon size={20} aria-hidden="true" />
          <span>{shortLabel}</span>
        </NavLink>
      ))}
    </nav>
  )
}
