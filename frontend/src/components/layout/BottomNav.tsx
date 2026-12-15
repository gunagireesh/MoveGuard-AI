import { useT } from '../../i18n'
import NavLinks from './NavLinks'

/** Thumb-friendly tab bar for phones. */
export default function BottomNav() {
  const t = useT()
  return (
    <nav className="bottom-nav" aria-label={t('nav.main')}>
      <NavLinks className="bottom-nav__link" size={24} />
    </nav>
  )
}
