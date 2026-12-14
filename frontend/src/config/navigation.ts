import { Activity, Camera, ClipboardList, Info, LayoutDashboard, MessageCircle, ShieldCheck, type LucideIcon } from 'lucide-react'

export interface NavItem {
  label: string
  shortLabel: string
  path: string
  icon: LucideIcon
  description: string
  /** Shown in the phone tab bar (max 5). The sidebar shows every item. */
  mobile: boolean
}

export const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', shortLabel: 'Home', path: '/', icon: LayoutDashboard, description: 'Overview and system readiness', mobile: true },
  { label: 'Movement Analysis', shortLabel: 'Analysis', path: '/analysis', icon: Activity, description: 'What the squat screen looks at', mobile: false },
  { label: 'Camera Assessment', shortLabel: 'Camera', path: '/camera', icon: Camera, description: 'Set up your phone or laptop camera', mobile: true },
  { label: 'Exercise Assistant', shortLabel: 'Coach', path: '/assistant', icon: MessageCircle, description: 'Ask about technique, reps and rest', mobile: true },
  { label: 'Results & History', shortLabel: 'Results', path: '/results', icon: ClipboardList, description: 'Your movement observations and past sessions', mobile: true },
  { label: 'Safety & Settings', shortLabel: 'Safety', path: '/safety', icon: ShieldCheck, description: 'Emergency contact, consent and workout settings', mobile: true },
  { label: 'About MoveGuard', shortLabel: 'About', path: '/about', icon: Info, description: 'Purpose, privacy and limits', mobile: false },
]
