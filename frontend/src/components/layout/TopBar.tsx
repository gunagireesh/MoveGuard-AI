import Brand from './Brand'
import SyncBadge from './SyncBadge'

/** Phones only. On larger screens the sidebar shows the same things. */
export default function TopBar() {
  return (
    <header className="topbar">
      <Brand />
      <SyncBadge />
    </header>
  )
}
