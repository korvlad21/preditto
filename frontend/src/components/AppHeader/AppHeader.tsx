import type { ParseKeys } from 'i18next'
import { useTranslation } from 'react-i18next'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, useMatch } from 'react-router'
import { useCurrentUser } from '../../auth/currentUser.ts'
import BrandLogo from '../BrandLogo/BrandLogo.tsx'
import { ChevronDownIcon, HomeIcon, PencilIcon, TrophyIcon, UserIcon } from '../Icons/Icons.tsx'
import UserMenu from '../UserMenu/UserMenu.tsx'
import LanguageSwitcher from '../LanguageSwitcher/LanguageSwitcher.tsx'
import './AppHeader.css'

type NavItem = { to: string; label: ParseKeys; icon: ReactNode; end?: boolean }

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'nav.home', icon: <HomeIcon />, end: true },
  { to: '/profile', label: 'nav.profile', icon: <UserIcon /> },
  { to: '/tournaments', label: 'nav.tournaments', icon: <TrophyIcon /> },
]

function PredictionsMenu() {
  const { t } = useTranslation()
  const predictions = useMatch('/predictions/*')
  const stage = useMatch('/prediction/stage/:stageId')
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const menuId = useId()

  useEffect(() => {
    if (!open) return
    const closeOutside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => document.removeEventListener('pointerdown', closeOutside)
  }, [open])

  return (
    <div
      className="app-nav__dropdown"
      ref={root}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
      onKeyDown={(event) => {
        if (open && event.key === 'Escape') {
          setOpen(false)
          button.current?.focus()
        }
      }}
    >
      <button
        ref={button}
        type="button"
        className="app-nav__link"
        title={t('nav.predictions')}
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-current={predictions || stage ? 'true' : undefined}
        onClick={() => setOpen((value) => !value)}
      >
        <PencilIcon />
        <span className="app-nav__label">{t('nav.predictions')}</span>
        <ChevronDownIcon className="app-nav__chevron" />
      </button>
      {open && (
        <div id={menuId} className="app-nav__popup ui-panel">
          <NavLink to="/predictions" end onClick={() => setOpen(false)}>
            {t('nav.createPrediction')}
          </NavLink>
          <NavLink to="/predictions/view" onClick={() => setOpen(false)}>
            {t('predictions.viewTitle')}
          </NavLink>
        </div>
      )}
    </div>
  )
}

// Shared header of the signed-in area. At ≤ 640px the navigation becomes a bottom tab bar.
function AppHeader() {
  const { t } = useTranslation()
  const { state } = useCurrentUser()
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
        {state.status === 'ready' && state.user.selectedTournamentId != null && <PredictionsMenu />}
      </nav>

      <div className="app-header__user">
        <LanguageSwitcher />
        <UserMenu />
      </div>
    </header>
  )
}

export default AppHeader
