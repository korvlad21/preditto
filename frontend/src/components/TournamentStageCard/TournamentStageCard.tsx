import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { useClockUntil } from '../../hooks/useClockUntil.ts'
import { formatCountdown } from '../../i18n/format.ts'
import type { TournamentStageStatus } from '../../types/tournament.ts'
import './TournamentStageCard.css'

interface TournamentStageCardProps {
  name: string
  status: TournamentStageStatus
  matchCount: number
  predictionCount: number
  predictionsOpenAt?: string | null
  onViewMatches: () => void
}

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

export default function TournamentStageCard({
  name, status, matchCount, predictionCount, predictionsOpenAt, onViewMatches,
}: TournamentStageCardProps) {
  const { t, i18n } = useTranslation()
  const titleId = useId()
  const progressId = useId()
  const filled = matchCount === 0 ? 0 : predictionCount
  const percent = matchCount === 0 ? 0 : Math.round(filled / matchCount * 100)

  return (
    <article className={`stage-card stage-card--${status}`} aria-labelledby={titleId}>
      <h2 id={titleId}>{name}</h2>
      <p className="stage-card__matches">{t('stage.matches', { count: matchCount })}</p>
      <span className="stage-card__status">{t(`stage.${status}`)}</span>

      <div className="stage-card__row">
        <div>
          <p id={progressId}>{t('stage.filled')}:</p>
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

      {matchCount > 0 && (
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
