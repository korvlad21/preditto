import { useTranslation } from 'react-i18next'
import { formatMatchTime } from '../../i18n/format.ts'
import type { MatchTeam, MatchWithTeamsDto } from '../../types/prediction.ts'
import { CalendarIcon } from '../Icons/Icons.tsx'
import TeamLogo from '../TeamLogo/TeamLogo.tsx'
import './FinishedMatch.css'

export function FinishedMatchTime({ start }: { start: string }) {
  const { i18n } = useTranslation()
  return (
    <time dateTime={start}>
      <CalendarIcon />
      {formatMatchTime(start, i18n.language, ' · ')}
    </time>
  )
}

function Team({ team, size }: { team: MatchTeam; size: number }) {
  return (
    <div className="finished-match__team">
      <TeamLogo name={team.name} src={team.logo_url} size={size} />
      {team.name}
    </div>
  )
}

export function FinishedMatchResult({ item, logoSize = 40 }: { item: MatchWithTeamsDto; logoSize?: number }) {
  const { t } = useTranslation()
  const { match, home_team, away_team } = item
  return (
    <div className="finished-match__result" id={`match-result-${match.id}`}>
      <Team team={home_team} size={logoSize} />
      <strong>
        <span className="visually-hidden">{t('predictionStage.score')} </span>
        {match.home_score ?? '—'} <span>:</span> {match.away_score ?? '—'}
      </strong>
      <Team team={away_team} size={logoSize} />
    </div>
  )
}
