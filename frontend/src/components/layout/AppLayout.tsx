import { useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import ImportPrompt from '../account/ImportPrompt'
import BottomNav from './BottomNav'
import Sidebar from './Sidebar'
import TopBar from './TopBar'

export default function AppLayout() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return (
    <div className="app-shell">
      <Sidebar />
      <div className="app-main">
        <TopBar />
        <main className="app-content">
          <ImportPrompt />
          <Outlet />
        </main>
      </div>
      <BottomNav />
    </div>
  )
}
