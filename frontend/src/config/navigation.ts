import { Activity, Bell, ClipboardList, Dumbbell, FileText, House, LineChart, MessageCircle, ShieldCheck, User, Users, type LucideIcon } from 'lucide-react'
import type { Role } from '../features/account/personStore'
import type { Key } from '../i18n'

export interface NavItem {
  /** A translated text, or plain English for the professional areas (documented as English only). */
  label: Key | { en: string }
  path: string
  icon: LucideIcon
  end?: boolean
}

const PROFILE: NavItem = { label: 'nav.profile', path: '/profile', icon: User }

/** Five items per role, the same on phones and computers. What a role cannot open is not listed. */
export const NAV: Record<Role, NavItem[]> = {
  patient: [
    { label: 'nav.home', path: '/', icon: House, end: true },
    { label: 'nav.workout', path: '/workout', icon: Dumbbell },
    { label: 'nav.coach', path: '/coach', icon: MessageCircle },
    { label: 'nav.progress', path: '/progress', icon: LineChart },
    PROFILE,
  ],
  caregiver: [
    { label: 'nav.overview', path: '/', icon: House, end: true },
    { label: 'nav.patients', path: '/patients', icon: Users },
    { label: 'nav.activity', path: '/activity', icon: Activity },
    { label: 'nav.alerts', path: '/alerts', icon: Bell },
    PROFILE,
  ],
  physiotherapist: [
    { label: { en: 'Overview' }, path: '/', icon: House, end: true },
    { label: { en: 'Patients' }, path: '/patients', icon: Users },
    { label: { en: 'Reports' }, path: '/reports', icon: FileText },
    { label: { en: 'Exercise plans' }, path: '/patient-plans', icon: ClipboardList },
    PROFILE,
  ],
  admin: [
    { label: { en: 'Verifications' }, path: '/', icon: ShieldCheck, end: true },
    PROFILE,
  ],
}
