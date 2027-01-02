import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useCurrentUser } from '../../auth/currentUser.ts'
import { ChevronDownIcon, CloseIcon, SearchIcon } from '../../components/Icons/Icons.tsx'
import UserAvatar from '../../components/UserAvatar/UserAvatar.tsx'
import type { ParticipantPredictionDto } from '../../types/prediction.ts'
import { nextSort, playerRows, type PlayerSort } from './playerRows.ts'
import './PlayerPredictions.css'

const columns = [
  { key: 'player', label: 'viewMatch.player' },
  { key: 'prediction', label: 'predictionStage.prediction' },
  { key: 'points', label: 'predictionStage.awarded' },
] as const

interface PlayerPredictionsProps {
  predictions: ParticipantPredictionDto[]
  total: number
}

export default function PlayerPredictions({ predictions, total }: PlayerPredictionsProps) {
  const { t, i18n } = useTranslation()
  const { state } = useCurrentUser()
  const search = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<PlayerSort>({ column: 'points', direction: 'descending' })
  const rows = playerRows(predictions, query, sort, i18n.language)

  return (
    <div className="player-predictions">
      <div className="player-predictions__tools">
        <div className="player-predictions__counts" role="status">
          <span>{t('viewMatch.total')}: <strong>{total.toLocaleString(i18n.language)}</strong></span>
          <span>{t('viewMatch.found')}: <strong>{rows.length.toLocaleString(i18n.language)}</strong></span>
        </div>
        {predictions.length > 0 && (
          <div className="player-predictions__search">
            <SearchIcon />
            <input
              ref={search}
              type="search"
              aria-label={t('viewMatch.search')}
              placeholder={t('viewMatch.search')}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            {query && (
              <button
                type="button"
                aria-label={t('teams.clear')}
                onClick={() => {
                  setQuery('')
                  search.current?.focus()
                }}
              >
                <CloseIcon />
              </button>
            )}
          </div>
        )}
      </div>
      {rows.length === 0 ? (
        <p className="prediction-data-status" role="status">{t(predictions.length ? 'viewMatch.noResults' : 'viewMatch.empty')}</p>
      ) : (
        <table aria-label={t('viewMatch.title')}>
          <thead>
            <tr>
              <th scope="col" aria-label={t('viewMatch.number')}>#</th>
              {columns.map(({ key, label }) => {
                const next = nextSort(sort, key)
                return (
                  <th key={key} scope="col" aria-sort={sort.column === key ? sort.direction : undefined}>
                    <button type="button" onClick={() => setSort(next)} title={t(`viewMatch.${next.direction}`)}>
                      <span>{t(label)}</span>
                      {key === 'points' && <span className="player-predictions__short">{t('viewMatch.points')}</span>}
                      <span className="player-predictions__sort">
                        {sort.column !== key && <ChevronDownIcon />}
                        <ChevronDownIcon />
                      </span>
                    </button>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((player, index) => (
              <tr key={player.participant_id} className={player.is_current_user ? 'player-predictions__current' : undefined}>
                <td>{(index + 1).toLocaleString(i18n.language)}</td>
                <th scope="row">
                  <div className="player-predictions__name">
                    <UserAvatar
                      src={player.is_current_user && state.status === 'ready' ? state.user.avatarUrl : null}
                      initial={player.username.charAt(0).toUpperCase()}
                      className={`player-predictions__avatar--${player.participant_id % 5}`}
                      alt=""
                      size={30}
                    />
                    <span>{player.username}</span>
                    {player.is_current_user && <small>{t('viewMatch.you')}</small>}
                  </div>
                </th>
                <td>{player.home_score}:<wbr />{player.away_score}</td>
                <td data-result={player.result_type}>
                  {player.awarded_points == null ? (
                    <span title={t('predictionStage.pending')}>
                      —<span className="visually-hidden">{t('predictionStage.pending')}</span>
                    </span>
                  ) : player.awarded_points.toLocaleString(i18n.language)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
