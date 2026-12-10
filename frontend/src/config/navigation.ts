import { Activity, Camera, ClipboardList, Info, LayoutDashboard, type LucideIcon } from 'lucide-react'

export interface NavItem {
  label: string
  shortLabel: string
  path: string
  icon: LucideIcon
  description: string
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', shortLabel: 'Home', path: '/', icon: LayoutDashboard, description: 'Overview and system readiness' },
  { label: 'Movement Analysis', shortLabel: 'Analysis', path: '/analysis', icon: Activity, description: 'What the squat screen looks at' },
  { label: 'Camera Assessment', shortLabel: 'Camera', path: '/camera', icon: Camera, description: 'Set up your phone or laptop camera' },
  { label: 'Results', shortLabel: 'Results', path: '/results', icon: ClipboardList, description: 'Your movement observations' },
  { label: 'About MoveGuard', shortLabel: 'About', path: '/about', icon: Info, description: 'Purpose, privacy and limits' },
]
