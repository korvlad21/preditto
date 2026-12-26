import { memo, useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useClockUntil } from '../../hooks/useClockUntil.ts'
import { formatCountdown, formatMatchTime } from '../../i18n/format.ts'
import type { MatchWithPredictionDto, PredictionDto } from '../../types/prediction.ts'
import type { TournamentStageDto } from '../../types/tournament.ts'
import { CalendarIcon, ClockIcon, CloseIcon, LockIcon } from '../Icons/Icons.tsx'
import TeamLogo from '../TeamLogo/TeamLogo.tsx'
import { predictionWindow, secondsRemaining } from './predictionWindow.ts'
import ScoreInput from './ScoreInput.tsx'
import './PredictionMatchList.css'

type ListProps = { matches: MatchWithPredictionDto[] } & (
  | { mode: 'edit'; stage: TournamentStageDto }
  | { mode: 'readonly'; stage?: never }
)

const Teams = memo(function Teams({ item }: { item: MatchWithPredictionDto }) {
  return (
    <div className="prediction-match__teams" id={`match-teams-${item.match.id}`}>
      {[item.home_team, item.away_team].map((team) => (
        <div key={team.id}>
          <TeamLogo name={team.name} src={team.logo_url} size={34} />
          {team.name}
        </div>
      ))}
    </div>
  )
})

function MatchInfo({ item, seconds }: { item: MatchWithPredictionDto; seconds: number }) {
  const { t, i18n } = useTranslation()
  const start = item.match.scheduled_start_at
  const date = useMemo(() => formatMatchTime(start, i18n.language), [start, i18n.language])
  return (
    <div className="prediction-match__info">
      <Teams item={item} />
      <div className="prediction-match__time">
        <time dateTime={start}><CalendarIcon />{date}</time>
        {seconds > 0 && (
          <span>
            <ClockIcon />{t('predictionStage.closesIn')}:
            <span role="timer">{formatCountdown(seconds, i18n.language)}</span>
          </span>
        )}
      </div>
    </div>
  )
}

function PredictionStatus({ prediction, closed, changed }: {
  prediction: PredictionDto | null
  closed?: boolean
  changed?: boolean
}) {
  const { t } = useTranslation()
  if (closed) {
    return <span className="prediction-badge prediction-badge--closed"><LockIcon />{t('stage.finished')}</span>
  }
  if (!prediction) return <span className="prediction-badge">{t('predictionStage.none')}</span>
  return (
    <span className="prediction-badge prediction-badge--saved">
      {t('predictionStage.saved')}
      {changed && ` (${prediction.home_score}:${prediction.away_score})`}
    </span>
  )
}

const ScoreEditor = memo(function ScoreEditor({ item, closed, onSave }: {
  item: MatchWithPredictionDto
  closed: boolean
  onSave: () => void
}) {
  const { t } = useTranslation()
  const { prediction, home_team, away_team } = item
  const [home, setHome] = useState<number | ''>(prediction?.home_score ?? 0)
  const [away, setAway] = useState<number | ''>(prediction?.away_score ?? 0)
  const changed = home !== prediction?.home_score || away !== prediction?.away_score

  return (
    <>
      <div className="prediction-match__editor">
        <ScoreInput team={home_team.name} value={home} onChange={setHome} disabled={closed} />
        <span aria-hidden="true">:</span>
        <ScoreInput team={away_team.name} value={away} onChange={setAway} disabled={closed} />
      </div>
      <button
        type="button"
        className="prediction-match__save ui-button-outline"
        aria-describedby={`match-teams-${item.match.id}`}
        disabled={closed}
        onClick={onSave}
      >
        {t('common.save')}
      </button>
      <PredictionStatus prediction={prediction} closed={closed} changed={changed} />
    </>
  )
})

const MatchResult = memo(function MatchResult({ item }: { item: MatchWithPredictionDto }) {
  const { t } = useTranslation()
  const { match, prediction } = item
  const finished = match.status === 'finished'
  const result = prediction?.result_type ?? 'pending'
  return (
    <>
      <dl className="prediction-match__result">
        {finished && (
          <div>
            <dt>{t('predictionStage.score')}</dt>
            <dd>{match.home_score ?? '—'} : {match.away_score ?? '—'}</dd>
          </div>
        )}
        {prediction && (
          <div>
            <dt>{t('predictionStage.prediction')}</dt>
            <dd>{prediction.home_score} : {prediction.away_score}</dd>
          </div>
        )}
        {finished && prediction && (
          <div>
            <dt>{t('predictionStage.awarded')}</dt>
            <dd>{prediction.awarded_points == null
              ? '—'
              : t('predictionStage.points', { count: prediction.awarded_points })}</dd>
          </div>
        )}
      </dl>
      {finished && prediction ? (
        <span className={`prediction-badge prediction-badge--${result}`}>{t(`predictionStage.${result}`)}</span>
      ) : (
        <PredictionStatus prediction={prediction} />
      )}
    </>
  )
})

export default function PredictionMatchList({ matches, mode, stage }: ListProps) {
  const { t, i18n } = useTranslation()
  const [showNotice, setShowNotice] = useState(false)
  const showLocalOnly = useCallback(() => setShowNotice(true), [])
  const { rows, lastLock } = useMemo(() => {
    const rows = matches.map((item) => ({
      item,
      window: mode === 'edit' ? predictionWindow(stage, item.match) : null,
    }))
    return { rows, lastLock: rows.reduce((last, row) => Math.max(last, row.window?.locksAt ?? 0), 0) }
  }, [matches, mode, stage])
  const now = useClockUntil(lastLock)
  const hasEditors = mode === 'edit' && matches.some(({ match }) => match.status !== 'finished')
  const canSave = rows.some((row) => secondsRemaining(row.window, now) > 0)

  return (
    <div className="prediction-matches">
      <ol>
        {rows.map(({ item, window }, index) => {
          const seconds = secondsRemaining(window, now)
          return (
            <li className="prediction-match" key={item.match.id}>
              <span className="prediction-match__number" aria-hidden="true">
                {(index + 1).toLocaleString(i18n.language)}
              </span>
              <MatchInfo item={item} seconds={seconds} />
              {mode === 'edit' && item.match.status !== 'finished'
                ? <ScoreEditor item={item} closed={!seconds} onSave={showLocalOnly} />
                : <MatchResult item={item} />}
            </li>
          )
        })}
      </ol>
      {hasEditors && (
        <div className="prediction-matches__footer">
          {showNotice && (
            <div className="prediction-matches__notice" role="status">
              {t('predictionStage.localOnly')}
              <button type="button" aria-label={t('common.close')} onClick={() => setShowNotice(false)}>
                <CloseIcon />
              </button>
            </div>
          )}
          <button type="button" className="ui-button-outline" disabled={!canSave} onClick={showLocalOnly}>
            {t('predictionStage.saveAll')}
          </button>
        </div>
      )}
    </div>
  )
}
