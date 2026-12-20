import type { ParseKeys } from 'i18next'
import { useTranslation } from 'react-i18next'
import type { ReactNode } from 'react'
import { Link, NavLink } from 'react-router'
import BrandLogo from '../BrandLogo/BrandLogo.tsx'
import { HomeIcon, TrophyIcon, UserIcon } from '../Icons/Icons.tsx'
import UserMenu from '../UserMenu/UserMenu.tsx'
import LanguageSwitcher from '../LanguageSwitcher/LanguageSwitcher.tsx'
import './AppHeader.css'

type NavItem = { to: string; label: ParseKeys; icon: ReactNode; end?: boolean }

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'nav.home', icon: <HomeIcon />, end: true },
  { to: '/profile', label: 'nav.profile', icon: <UserIcon /> },
  { to: '/tournaments', label: 'nav.tournaments', icon: <TrophyIcon /> },
]

// Shared header of the signed-in area. At ≤ 640px the navigation becomes a bottom tab bar.
function AppHeader() {
  const { t } = useTranslation()
  return (
    <header className="app-header ui-panel">
      <Link to="/" className="app-header__brand">
        <BrandLogo size="sm" />
      </Link>

      <nav className="app-nav" aria-label={t('nav.main')}>
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className="app-nav__link"
            aria-label={t(item.label)}
            title={t(item.label)}
          >
            {item.icon}
            <span className="app-nav__label">{t(item.label)}</span>
          </NavLink>
        ))}
      </nav>

      <div className="app-header__user">
        <LanguageSwitcher />
        <UserMenu />
      </div>
    </header>
  )
}

export default AppHeader
