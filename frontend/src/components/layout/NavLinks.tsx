import { NavLink } from 'react-router-dom'
import { NAV } from '../../config/navigation'
import { usePerson } from '../../features/account/personStore'
import { useT } from '../../i18n'

export default function NavLinks({ className, size }: { className: string; size: number }) {
  const t = useT()
  const { role } = usePerson()
  return NAV[role].map(({ label, path, icon: Icon, end }) => (
    <NavLink key={path} to={path} end={end} className={className}>
      <Icon size={size} aria-hidden="true" />
      <span>{typeof label === 'string' ? t(label) : label.en}</span>
    </NavLink>
  ))
}
