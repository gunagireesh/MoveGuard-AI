import { useLocation } from 'react-router-dom'
import { NAV_ITEMS } from '../../config/navigation'
import Brand from './Brand'

export default function TopBar() {
  const { pathname } = useLocation()
  const current = NAV_ITEMS.find((item) => item.path === pathname)

  return (
    <header className="topbar">
      <div className="topbar__brand-mobile">
        <Brand />
      </div>
      <div className="topbar__context">
        <p className="topbar__title">{current?.label ?? 'MoveGuard AI'}</p>
        {current && <p className="topbar__subtitle">{current.description}</p>}
      </div>
      <span className="topbar__pill">Squat · single camera view</span>
    </header>
  )
}
