import { useTranslation } from 'react-i18next'
import type { FinishedMatchDto, MatchPredictionsDto } from '../../types/prediction.ts'

interface MatchStatisticsProps {
  fixture: FinishedMatchDto
  statistics: MatchPredictionsDto['statistics']
}

export default function MatchStatistics({ fixture, statistics }: MatchStatisticsProps) {
  const { t, i18n } = useTranslation()
  const total = statistics.count_predictions
  const scored = statistics.exact_score + statistics.outcome + statistics.missed
  const percent = new Intl.NumberFormat(i18n.language, { style: 'percent' })
  const outcomes = [
    { key: 'home_win', label: t('viewMatch.win', { team: fixture.home_team.name }) },
    { key: 'draw', label: t('viewMatch.draw') },
    { key: 'away_win', label: t('viewMatch.win', { team: fixture.away_team.name }) },
  ] as const
  const accuracy = [
    { key: 'exact_score', label: t('predictionStage.exact_score') },
    { key: 'outcome', label: t('viewMatch.outcomeOnly') },
    { key: 'missed', label: t('viewMatch.missed') },
  ] as const

  function values(count: number, base: number) {
    return (
      <>
        <strong>
          <span className="visually-hidden">{t('tournaments.participants')} </span>
          {count.toLocaleString(i18n.language)}
        </strong>
        <span className="match-stats__percent">{percent.format(base ? count / base : 0).replace(/\s+%$/, '%')}</span>
      </>
    )
  }

  return (
    <aside className="match-view__sidebar" aria-labelledby="match-stats-title">
      <section className="match-stats ui-panel">
        <h2 id="match-stats-title">{t('viewMatch.statistics')}</h2>
        <ul className="match-stats__outcomes">
          {outcomes.map(({ key, label }) => (
            <li className={`match-stats__row match-stats__row--${key}`} key={key}>
              <span>{label}</span>
              {values(statistics[key], total)}
              <progress value={statistics[key]} max={total || 1} aria-label={label} />
            </li>
          ))}
        </ul>
      </section>
      <section className="match-stats match-accuracy ui-panel" aria-labelledby="match-accuracy-title">
        <h2 id="match-accuracy-title">{t('viewMatch.accuracy')}</h2>
        <div className="match-accuracy__bar" aria-hidden="true">
          {accuracy.map(({ key }) => (
            <span key={key} data-result={key} style={{ flexGrow: statistics[key] }} />
          ))}
        </div>
        <ul className="match-accuracy__legend">
          {accuracy.map(({ key, label }) => (
            <li key={key} data-result={key}>
              <span>{label}</span>
              {values(statistics[key], scored)}
            </li>
          ))}
        </ul>
        {scored < total && <p>{t('viewMatch.scored', { scored, total })}</p>}
      </section>
    </aside>
  )
}
