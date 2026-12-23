import type { ParseKeys } from 'i18next'
import { useTranslation } from 'react-i18next'
import { formatDate, formatMoney } from '../../i18n/format.ts'
import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { ApiError } from '../../api/client.ts'
import { API_STATUS, getAllTournaments, selectTournament } from '../../api/tournaments.ts'
import { useCurrentUser } from '../../auth/currentUser.ts'
import {
  CalendarIcon,
  CheckCircleIcon,
  CheckIcon,
  TrophyIcon,
  UserIcon,
} from '../../components/Icons/Icons.tsx'
import type {
  GetAllTournamentsRequest,
  Tournament,
  TournamentStatus,
} from '../../types/tournament.ts'
import './TournamentsPage.css'

type StatusFilter = TournamentStatus | 'all'
// mine / not-mine go to the API (is_participate); current is filtered on the client.
type ParticipationFilter = 'all' | 'mine' | 'not-mine' | 'current'

const STATUS_FILTERS: { value: StatusFilter; label: ParseKeys }[] = [
  { value: 'all', label: 'common.all' },
  { value: 'active', label: 'tournaments.activeFilter' },
  { value: 'upcoming', label: 'tournaments.upcoming' },
  { value: 'finished', label: 'tournaments.finishedFilter' },
]

const PARTICIPATION_FILTERS: { value: ParticipationFilter; label: ParseKeys }[] = [
  { value: 'all', label: 'tournaments.all' },
  { value: 'mine', label: 'tournaments.mine' },
  { value: 'not-mine', label: 'tournaments.notMine' },
  { value: 'current', label: 'tournaments.current' },
]

const STATUS_LABELS: Record<TournamentStatus, ParseKeys> = {
  active: 'tournaments.active',
  upcoming: 'tournaments.upcoming',
  finished: 'tournaments.finished',
}

// select_tournament error codes (backend/docs/tournaments.md#select-a-tournament).
const SELECT_ERRORS: Partial<Record<string, ParseKeys>> = {
  TOURNAMENT_PARTICIPANT_NOT_FOUND: 'errors.participant',
  TOURNAMENT_NOT_FOUND: 'errors.tournamentMissing',
  USER_INFO_NOT_FOUND: 'errors.userProfile',
  USER_NOT_FOUND: 'errors.user',
  INVALID_TOURNAMENT_ID: 'errors.tournamentInvalid',
  TOURNAMENT_ID_REQUIRED: 'errors.tournamentInvalid',
  TOURNAMENT_UPDATE_FAILED: 'errors.tournamentSave',
}

function parseFilter<T extends string>(value: string | null, allowed: readonly { value: T }[]): T {
  return allowed.find((item) => item.value === value)?.value ?? allowed[0].value
}

function withCurrent(list: Tournament[], currentId: number | null): Tournament[] {
  return list.map((t) => ({ ...t, isCurrent: t.id === currentId }))
}

type CardNotice = { kind: 'error'; text: ParseKeys }

type CardProps = {
  tournament: Tournament
  notice?: CardNotice
  isBusy: boolean
  disabled: boolean
  onSelect: (id: number) => void
}

function TournamentCard({ tournament, notice, isBusy, disabled, onSelect }: CardProps) {
  const { t, i18n } = useTranslation()
  const titleId = `tournament-${tournament.id}-title`
  const from = formatDate(tournament.startDate, i18n.language)
  const to = formatDate(tournament.endDate, i18n.language)
  const period = from && to ? `${from} — ${to}`
    : from ? t('tournaments.from', { date: from })
    : to ? t('tournaments.until', { date: to }) : ''
  const count = tournament.participantsCount.toLocaleString(i18n.language)
  const limit = tournament.participantsLimit?.toLocaleString(i18n.language)
  const participants = limit ? `${count} / ${limit}` : count

  return (
    <li
      className={tournament.isCurrent ? 'tournament-card tournament-card--current' : 'tournament-card'}
      aria-labelledby={titleId}
    >
      <div className="tournament-card__top">
        <span className={`tournament-status tournament-status--${tournament.status}`}>
          {t(STATUS_LABELS[tournament.status])}
        </span>
        {tournament.isCurrent ? (
          // Receives focus after a successful selection.
          <span id={`tournament-${tournament.id}-current`} className="tournament-card__current" tabIndex={-1}>
            <CheckIcon />
            {t('tournaments.currentBadge')}
          </span>
        ) : tournament.isParticipating && (
          <span className="tournament-card__participating">
            <CheckCircleIcon />
            {t('tournaments.participating')}
          </span>
        )}
      </div>

      <h2 id={titleId} className="tournament-card__name">
        {tournament.name}
      </h2>
      {tournament.type && <p className="tournament-card__type">{tournament.type}</p>}

      {notice && (
        <div className="ui-alert tournament-card__alert" role="alert">
          {t(notice.text)}
        </div>
      )}

      <dl className="tournament-card__facts">
        {period && (
          <div>
            <dt>
              <CalendarIcon />
              <span className="visually-hidden">{t('tournaments.dates')}</span>
            </dt>
            <dd>{period}</dd>
          </div>
        )}
        <div>
          <dt>
            <UserIcon />
            <span className="visually-hidden">{t('tournaments.participants')}</span>
          </dt>
          <dd>{t('tournaments.count', { value: participants })}</dd>
        </div>
        {tournament.entryFee !== undefined && (
          <div>
            <dt>
              <TrophyIcon />
              <span className="visually-hidden">{t('tournaments.fee')}</span>
            </dt>
            <dd>
              {t('tournaments.fee')}: {tournament.entryFee === 0
                ? t('tournaments.free')
                : formatMoney(tournament.entryFee, tournament.currency, i18n.language)}
            </dd>
          </div>
        )}
        {tournament.prizePool !== undefined && (
          <div>
            <dt>
              <TrophyIcon />
              <span className="visually-hidden">{t('tournaments.pool')}</span>
            </dt>
            <dd>
              {t('tournaments.pool')}: {tournament.prizePool === 0
                ? t('tournaments.free')
                : formatMoney(tournament.prizePool, tournament.currency, i18n.language)}
            </dd>
          </div>
        )}
      </dl>

      {tournament.prizes && (
        <div className="tournament-prizes">
          <span className="tournament-prizes__label">{t('tournaments.prizes')}</span>
          <ol className="tournament-prizes__list">
            {tournament.prizes.map((prize) => (
              <li key={prize.place} className={`tournament-prize tournament-prize--${prize.place}`}>
                <span className="tournament-prize__place">{t('tournaments.place', { place: prize.place })}</span>
                <span className="tournament-prize__value">
                  {prize.percent.toLocaleString(i18n.language)}%
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {tournament.isParticipating && !tournament.isCurrent && (
        <button
          type="button"
          className="tournament-card__action ui-button-outline"
          disabled={disabled}
          aria-busy={isBusy || undefined}
          aria-describedby={titleId}
          onClick={() => onSelect(tournament.id)}
        >
          {isBusy && <span className="ui-spinner" aria-hidden="true" />}
          {isBusy ? t('tournaments.selecting') : t('tournaments.select')}
        </button>
      )}
    </li>
  )
}

function TournamentsSkeleton() {
  return (
    <ul className="tournaments-grid" aria-hidden="true">
      {[0, 1, 2].map((key) => (
        <li key={key} className="tournament-card tournament-card--skeleton">
          <span className="tournament-skeleton__bar tournament-skeleton__bar--badge" />
          <span className="tournament-skeleton__bar tournament-skeleton__bar--title" />
          <span className="tournament-skeleton__bar" />
          <span className="tournament-skeleton__bar" />
          <span className="tournament-skeleton__bar tournament-skeleton__bar--button" />
        </li>
      ))}
    </ul>
  )
}

function SegmentGroup<T extends string>({
  label,
  items,
  value,
  onChange,
}: {
  label: string
  items: { value: T; label: ParseKeys }[]
  value: T
  onChange: (value: T) => void
}) {
  const { t } = useTranslation()
  return (
    <div className="tournaments-segments" role="group" aria-label={label}>
      {items.map((item) => (
        <button
          key={item.value}
          type="button"
          className="tournaments-segments__item"
          aria-pressed={value === item.value}
          onClick={() => onChange(item.value)}
        >
          {t(item.label)}
        </button>
      ))}
    </div>
  )
}

type LoadResult =
  | { key: string; status: 'ok'; tournaments: Tournament[] }
  | { key: string; status: 'error' }

function TournamentsPage() {
  const { t } = useTranslation()
  const { state, reload: reloadUser, setSelectedTournamentId } = useCurrentUser()
  const [searchParams, setSearchParams] = useSearchParams()
  const status = parseFilter(searchParams.get('status'), STATUS_FILTERS)
  const participation = parseFilter(searchParams.get('participation'), PARTICIPATION_FILTERS)

  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<LoadResult | null>(null)
  // Card whose select request is in flight; all action buttons are disabled meanwhile.
  const [busyId, setBusyId] = useState<number | null>(null)
  const [cardNotices, setCardNotices] = useState<Record<number, CardNotice>>({})
  const [toast, setToast] = useState<ParseKeys | ''>('')
  // Element id to focus once it is rendered (the current badge after select).
  const pendingFocus = useRef<string | null>(null)
  const latestKey = useRef('')

  // The API request for the URL filters; "current" is applied on the client.
  const request: GetAllTournamentsRequest = {
    ...(status !== 'all' && { status: API_STATUS[status] }),
    ...(participation === 'mine' && { is_participate: true }),
    ...(participation === 'not-mine' && { is_participate: false }),
  }
  const requestJson = JSON.stringify(request)
  // A result belongs to one request (and retry attempt); a newer key means loading.
  const requestKey = `${requestJson}|${attempt}`
  const isLoading = result?.key !== requestKey

  useEffect(() => {
    latestKey.current = requestKey
    let cancelled = false
    getAllTournaments(JSON.parse(requestJson) as GetAllTournamentsRequest)
      .then((tournaments) => {
        if (!cancelled) setResult({ key: requestKey, status: 'ok', tournaments })
      })
      .catch((error: unknown) => {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 401) reloadUser()
        setResult({ key: requestKey, status: 'error' })
      })
    return () => {
      cancelled = true
    }
  }, [requestKey, requestJson, reloadUser])

  useEffect(() => {
    if (pendingFocus.current === null) return
    const target = document.getElementById(pendingFocus.current)
    if (target) {
      target.focus()
      pendingFocus.current = null
    }
  }, [result, toast])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 3000)
    return () => window.clearTimeout(timer)
  }, [toast])

  const setFilter = (name: 'status' | 'participation', value: string) => {
    setSearchParams(
      (previous) => {
        const next = new URLSearchParams(previous)
        if (value === 'all') next.delete(name)
        else next.set(name, value)
        return next
      },
      { replace: true },
    )
  }

  const updateList = (update: (list: Tournament[]) => Tournament[]) => {
    setResult((current) =>
      current?.status === 'ok' ? { ...current, tournaments: update(current.tournaments) } : current,
    )
  }

  const setNotice = (id: number, notice: CardNotice | null) => {
    setCardNotices((notices) => {
      const next = { ...notices }
      if (notice) next[id] = notice
      else delete next[id]
      return next
    })
  }

  // Re-read the list so counters and flags match the server; keep the local state if the
  // refresh fails or the filters changed meanwhile.
  const refreshList = (key: string) => {
    getAllTournaments(JSON.parse(requestJson) as GetAllTournamentsRequest)
      .then((tournaments) => {
        if (latestKey.current === key) setResult({ key, status: 'ok', tournaments })
      })
      .catch(() => {})
  }

  // Session ended: reloading the user lets RequireAuth send the guest to /login.
  const handleUnauthorized = (error: unknown) => {
    if (!(error instanceof ApiError && error.status === 401)) return false
    reloadUser()
    return true
  }

  const handleSelect = async (id: number) => {
    if (result?.status !== 'ok') return
    const previousId = result.tournaments.find((t) => t.isCurrent)?.id ?? null
    const key = requestKey

    setBusyId(id)
    setNotice(id, null)
    updateList((list) => withCurrent(list, id))

    try {
      await selectTournament(id)
    } catch (error) {
      updateList((list) => withCurrent(list, previousId))
      setBusyId(null)
      if (handleUnauthorized(error)) return
      const code = error instanceof ApiError ? error.code : ''
      setNotice(id, { kind: 'error', text: SELECT_ERRORS[code] ?? 'errors.tournamentSelect' })
      return
    }

    if (state.status === 'error') reloadUser()
    else setSelectedTournamentId(id)
    setBusyId(null)
    pendingFocus.current = `tournament-${id}-current`
    setToast('tournaments.selected')
    refreshList(key)
  }

  const loaded = !isLoading && result?.status === 'ok' ? result.tournaments : null
  const tournaments =
    loaded && participation === 'current' ? loaded.filter((t) => t.isCurrent) : loaded

  return (
    <>
    <section className="tournaments-page ui-panel" aria-labelledby="tournaments-title">
      <div className="ui-section-head">
        <div>
          <h1 id="tournaments-title">{t('nav.tournaments')}</h1>
          <p className="tournaments-page__subtitle">
            {t('tournaments.subtitle')}
          </p>
        </div>
      </div>

      <div className="tournaments-filters">
        <SegmentGroup
          label={t('tournaments.status')}
          items={STATUS_FILTERS}
          value={status}
          onChange={(value) => setFilter('status', value)}
        />
        <SegmentGroup
          label={t('tournaments.participation')}
          items={PARTICIPATION_FILTERS}
          value={participation}
          onChange={(value) => setFilter('participation', value)}
        />
      </div>

      <p className="visually-hidden" role="status">
        {isLoading ? t('tournaments.loading') : tournaments && t('tournaments.found', { value: tournaments.length })}
      </p>

      {isLoading && <TournamentsSkeleton />}

      {!isLoading && result?.status === 'error' && (
        <div className="ui-alert" role="alert">
          {t('errors.tournaments')}
          <button type="button" className="ui-button-outline" onClick={() => setAttempt((n) => n + 1)}>
            {t('common.retry')}
          </button>
        </div>
      )}

      {tournaments && tournaments.length === 0 && (
        <p className="tournaments-empty">
          {participation === 'current' && status === 'all'
            ? t('tournaments.noCurrent')
            : t('tournaments.empty')}
        </p>
      )}

      {tournaments && tournaments.length > 0 && (
        <ul className="tournaments-grid">
          {tournaments.map((tournament) => (
            <TournamentCard
              key={tournament.id}
              tournament={tournament}
              notice={cardNotices[tournament.id]}
              isBusy={busyId === tournament.id}
              disabled={busyId !== null || state.status === 'loading'}
              onSelect={handleSelect}
            />
          ))}
        </ul>
      )}

    </section>
    {/* Outside the panel: its backdrop-filter would contain a fixed-position child. */}
    {toast && (
      <div className="ui-toast" role="status">
        <CheckIcon />
        {t(toast)}
      </div>
    )}
    </>
  )
}

export default TournamentsPage
