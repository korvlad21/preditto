import { useTranslation } from 'react-i18next'
import { CalendarIcon, ChevronRightIcon } from '../../components/Icons/Icons.tsx'
import TeamLogo from '../../components/TeamLogo/TeamLogo.tsx'
import { useToast } from '../../components/Toast/useToast.ts'
import { formatMatchTime } from '../../i18n/format.ts'
import type { MatchTeam, MatchWithTeamsDto } from '../../types/prediction.ts'
import './FinishedMatchGrid.css'

function Team({ team }: { team: MatchTeam }) {
  return (
    <div className="finished-match__team">
      <TeamLogo name={team.name} src={team.logo_url} size={40} />
      {team.name}
    </div>
  )
}

export default function FinishedMatchGrid({ matches }: { matches: MatchWithTeamsDto[] }) {
  const { t, i18n } = useTranslation()
  const toast = useToast()

  if (!matches.length) {
    return <p className="prediction-data-status" role="status">{t('viewStage.empty')}</p>
  }

  return (
    <ol className="finished-matches">
      {matches.map(({ match, home_team, away_team }, index) => (
        <li className="finished-match" key={match.id}>
          <div className="finished-match__meta">
            <time dateTime={match.scheduled_start_at}>
              <CalendarIcon />
              {formatMatchTime(match.scheduled_start_at, i18n.language, ' · ')}
            </time>
            <span aria-hidden="true">{t('viewStage.matchNumber', { number: index + 1 })}</span>
          </div>
          <div className="finished-match__result" id={`match-result-${match.id}`}>
            <Team team={home_team} />
            <strong>
              <span className="visually-hidden">{t('predictionStage.score')} </span>
              {match.home_score ?? '—'} <span>:</span> {match.away_score ?? '—'}
            </strong>
            <Team team={away_team} />
          </div>
          <button
            type="button"
            className="ui-button-outline"
            aria-describedby={`match-result-${match.id}`}
            onClick={() => toast.info('viewStage.unavailable')}
          >
            {t('viewStage.viewPredictions')}
            <ChevronRightIcon />
          </button>
        </li>
      ))}
    </ol>
  )
}
