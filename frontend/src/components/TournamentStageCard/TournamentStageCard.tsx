import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { useClockUntil } from '../../hooks/useClockUntil.ts'
import { formatCountdown } from '../../i18n/format.ts'
import type { TournamentStageStatus } from '../../types/tournament.ts'
import './TournamentStageCard.css'

type TournamentStageCardProps = {
  name: string
  status: TournamentStageStatus
  matchCount: number
  onViewMatches: () => void
} & (
  | { predictionCount: number; predictionsOpenAt?: string | null }
  | { finishedMatchCount: number }
)

function OpeningCountdown({ opensAt }: { opensAt: string }) {
  const { t, i18n } = useTranslation()
  const deadline = Date.parse(opensAt)
  const now = useClockUntil(deadline)
  if (!(deadline > now)) return null
  const seconds = Math.ceil((deadline - now) / 1000)
  return (
    <div className="stage-card__row">
      <div>
        <p>{t('stage.opensIn')}:</p>
        <strong role="timer">{formatCountdown(seconds, i18n.language)}</strong>
      </div>
    </div>
  )
}

export default function TournamentStageCard(props: TournamentStageCardProps) {
  const { name, status, matchCount, onViewMatches } = props
  const { t, i18n } = useTranslation()
  const titleId = useId()
  const progressId = useId()
  const viewing = 'finishedMatchCount' in props
  const predictionsOpenAt = viewing ? null : props.predictionsOpenAt
  const count = viewing ? props.finishedMatchCount : props.predictionCount
  const filled = matchCount === 0 ? 0 : count
  const percent = matchCount === 0 ? 0 : Math.round(filled / matchCount * 100)

  return (
    <article className={`stage-card stage-card--${status}`} aria-labelledby={titleId}>
      <h2 id={titleId}>{name}</h2>
      <p className="stage-card__matches">{t('stage.matches', { count: matchCount })}</p>
      <span className="stage-card__status">
        {viewing && status !== 'cancelled' ? t(`viewStage.${status}`) : t(`stage.${status}`)}
      </span>

      <div className="stage-card__row">
        <div>
          <p id={progressId}>{t(viewing ? 'viewStage.played' : 'stage.filled')}:</p>
          <strong>{t('stage.progress', { filled, total: matchCount })}</strong>
        </div>
        <div
          className="stage-card__ring"
          role="progressbar"
          aria-labelledby={progressId}
          aria-valuenow={percent}
        >
          <svg viewBox="0 0 60 60" aria-hidden="true">
            <circle cx="30" cy="30" r="27" />
            <circle cx="30" cy="30" r="27" pathLength="100" strokeDasharray={`${percent} 100`} />
          </svg>
          {percent.toLocaleString(i18n.language)}%
        </div>
      </div>

      {status === 'planned' && predictionsOpenAt && (
        <OpeningCountdown key={predictionsOpenAt} opensAt={predictionsOpenAt} />
      )}

      {(viewing || matchCount > 0) && (
        <button
          type="button"
          className="stage-card__action ui-button-outline"
          aria-describedby={titleId}
          onClick={onViewMatches}
        >
          {t('stage.viewMatches')}
        </button>
      )}
    </article>
  )
}
