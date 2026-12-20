import { useTranslation } from 'react-i18next'
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from 'react'
import { createPortal } from 'react-dom'
import { getAllCountries, getAllTeams } from '../../api/teams.ts'
import { COUNTRY_PRIORITY } from '../../data/countries.ts'
import type { Country, Team } from '../../types/team.ts'
import { CheckIcon, CloseIcon, SearchIcon, ShieldStarIcon } from '../Icons/Icons.tsx'
import TeamLogo from '../TeamLogo/TeamLogo.tsx'
import '../../styles/auth.css'
import './TeamPickerModal.css'

type TeamPickerModalProps = {
  open: boolean
  selectedTeamId: number | null
  onSelect: (team: Team) => void
  onClose: () => void
  // On wide screens, dock beside a card shifted left instead of centering.
  beside?: boolean
}

type LoadState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; teams: Team[]; countries: Country[] }

const ALL = 'ALL'
const FOCUSABLE =
  'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'

// Case- and diacritic-insensitive: "Atlético" matches "atletico".
function normalize(value: string) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
}

function priority(code: string) {
  const index = COUNTRY_PRIORITY.indexOf(code)
  return index === -1 ? COUNTRY_PRIORITY.length : index
}

function TeamPickerModal({ open, ...props }: TeamPickerModalProps) {
  // Mounting on open gives every opening a fresh draft, search and filter.
  return open ? createPortal(<TeamPickerDialog {...props} />, document.body) : null
}

function TeamPickerDialog({
  selectedTeamId,
  onSelect,
  onClose,
  beside = false,
}: Omit<TeamPickerModalProps, 'open'>) {
  const { t, i18n } = useTranslation()
  const [load, setLoad] = useState<LoadState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [query, setQuery] = useState('')
  const [country, setCountry] = useState(ALL)
  const [draftId, setDraftId] = useState(selectedTeamId)
  const dialogRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const pressedOnBackdrop = useRef(false)
  const titleId = useId()
  const subtitleId = useId()

  useEffect(() => {
    let cancelled = false
    Promise.all([getAllTeams(), getAllCountries().catch(() => [])]).then(
      ([teams, countries]) => {
        if (!cancelled) setLoad({ status: 'ready', teams, countries })
      },
      () => {
        if (!cancelled) setLoad({ status: 'error' })
      },
    )
    return () => {
      cancelled = true
    }
  }, [attempt])

  // Lock page scroll, focus search, and restore focus to the opener on close.
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    searchRef.current?.focus()
    return () => {
      document.body.style.overflow = overflow
      opener?.focus()
    }
  }, [])

  const teams = useMemo(() => (load.status === 'ready' ? load.teams : []), [load])
  const countryNames = useMemo(() => {
    const countries = load.status === 'ready' ? load.countries : []
    return new Map(countries.map(({ short_name, name }) => [short_name, name]))
  }, [load])

  const countryCodes = useMemo(
    () =>
      [...new Set(teams.map((team) => team.country))].sort(
        (a, b) =>
          priority(a) - priority(b) ||
          (countryNames.get(a) ?? a).localeCompare(countryNames.get(b) ?? b, i18n.language),
      ),
    [teams, countryNames, i18n.language],
  )

  const visibleTeams = useMemo(() => {
    const needle = normalize(query)
    return teams.filter(
      (team) =>
        (country === ALL || team.country === country) &&
        normalize(team.name).includes(needle),
    )
  }, [teams, query, country])

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation()
      onClose()
      return
    }
    if (event.key !== 'Tab' || !dialogRef.current) return

    const items = dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)
    if (items.length === 0) return
    const first = items[0]
    const last = items[items.length - 1]
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  // Close only when both press and release happen on the backdrop itself.
  const handleBackdropClick = (event: MouseEvent<HTMLDivElement>) => {
    if (pressedOnBackdrop.current && event.target === event.currentTarget) {
      onClose()
    }
  }

  const handleConfirm = () => {
    const team = teams.find((item) => item.id === draftId)
    if (!team) return
    onSelect(team)
    onClose()
  }

  const retry = () => {
    setLoad({ status: 'loading' })
    setAttempt((value) => value + 1)
  }

  return (
    <div
      className="team-picker-overlay auth-theme"
      onMouseDown={(event) => {
        pressedOnBackdrop.current = event.target === event.currentTarget
      }}
      onClick={handleBackdropClick}
      onKeyDown={handleKeyDown}
    >
      <div
        ref={dialogRef}
        className={beside ? 'team-picker team-picker--beside' : 'team-picker'}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={subtitleId}
      >
        <button
          type="button"
          className="team-picker__close"
          aria-label={t('common.close')}
          onClick={onClose}
        >
          <CloseIcon />
        </button>

        <header className="team-picker__header">
          <span className="team-picker__emblem" aria-hidden="true">
            <ShieldStarIcon />
          </span>
          <h2 id={titleId}>{t('teams.title')}</h2>
          <p id={subtitleId}>
            {t('teams.subtitle')}
          </p>
        </header>

        <div className="team-picker__search">
          <SearchIcon className="team-picker__search-icon" />
          <input
            ref={searchRef}
            className="auth-input"
            type="search"
            placeholder={t('teams.placeholder')}
            aria-label={t('teams.search')}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          {query && (
            <button
              type="button"
              className="team-picker__clear"
              aria-label={t('teams.clear')}
              onClick={() => {
                setQuery('')
                searchRef.current?.focus()
              }}
            >
              <CloseIcon />
            </button>
          )}
        </div>

        {countryCodes.length > 0 && (
          <div className="team-picker__chips" role="group" aria-label={t('teams.country')}>
            {[ALL, ...countryCodes].map((code) => (
              <button
                key={code}
                type="button"
                className="team-picker__chip"
                aria-pressed={country === code}
                onClick={() => setCountry(code)}
              >
                {code === ALL ? t('common.all') : countryNames.get(code) ?? code}
              </button>
            ))}
          </div>
        )}

        <div className="team-picker__body">
          {load.status === 'loading' && (
            <p className="team-picker__status">{t('teams.loading')}</p>
          )}
          {load.status === 'error' && (
            <div className="team-picker__status" role="alert">
              <p>{t('errors.teams')}</p>
              <button type="button" className="team-picker__retry" onClick={retry}>
                {t('common.retry')}
              </button>
            </div>
          )}
          {load.status === 'ready' && visibleTeams.length === 0 && (
            <p className="team-picker__status">{t('teams.empty')}</p>
          )}
          {visibleTeams.length > 0 && (
            <div className="team-picker__grid">
              {visibleTeams.map((team) => (
                <button
                  key={team.id}
                  type="button"
                  className="team-picker__team"
                  aria-pressed={draftId === team.id}
                  onClick={() => setDraftId(team.id)}
                >
                  <TeamLogo src={team.logo_url} name={team.name} size={44} />
                  <span className="team-picker__team-name">{team.name}</span>
                  {draftId === team.id && (
                    <span className="team-picker__check" aria-hidden="true">
                      <CheckIcon />
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          className="auth-submit team-picker__confirm"
          disabled={!teams.some((team) => team.id === draftId)}
          onClick={handleConfirm}
        >
          {t('common.select')}
        </button>
      </div>
    </div>
  )
}

export default TeamPickerModal
