import { useCallback, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate } from 'react-router'
import { getFinishedMatch, getMatchPredictions } from '../../api/predictions.ts'
import { FinishedMatchResult, FinishedMatchTime } from '../../components/FinishedMatch/FinishedMatch.tsx'
import { ArrowRightIcon, CheckCircleIcon } from '../../components/Icons/Icons.tsx'
import PredictionData from '../../components/PredictionData/PredictionData.tsx'
import { usePredictionId } from '../../hooks/usePredictionId.ts'
import type { FinishedMatchDto, MatchPredictionsDto } from '../../types/prediction.ts'
import PlayerPredictions from './PlayerPredictions.tsx'
import './PredictionMatchPage.css'

const stagesPath = '/predictions/view'

function MatchPanel({ stage, children }: { stage?: FinishedMatchDto['stage']; children: ReactNode }) {
  const { t } = useTranslation()
  return (
    <section className="match-view__main ui-panel" aria-labelledby="match-title">
      <header className="match-view__heading ui-section-head">
        <h1 id="match-title">{t('viewMatch.title')}</h1>
        <Link
          to={stage ? `/prediction/view/stage/${stage.id}` : stagesPath}
          aria-label={stage ? t('viewMatch.back', { stage: stage.name }) : undefined}
        >
          <ArrowRightIcon />{stage?.name ?? t('predictionStage.back')}
        </Link>
      </header>
      {children}
    </section>
  )
}

export function MatchOverview({ fixture, data }: { fixture: FinishedMatchDto; data: MatchPredictionsDto }) {
  const { t, i18n } = useTranslation()
  const { statistics, predictions } = data
  const total = statistics.count_predictions
  const outcomes = [
    { key: 'home_win', label: t('viewMatch.win', { team: fixture.home_team.name }) },
    { key: 'draw', label: t('viewMatch.draw') },
    { key: 'away_win', label: t('viewMatch.win', { team: fixture.away_team.name }) },
  ] as const

  return (
    <>
      <MatchPanel stage={fixture.stage}>
        <div className="match-view__scoreboard">
          <FinishedMatchResult item={fixture} logoSize={60} />
          <div className="match-view__meta">
            <FinishedMatchTime start={fixture.match.scheduled_start_at} />
            <span><CheckCircleIcon />{t('viewMatch.finished')}</span>
          </div>
        </div>
        <PlayerPredictions predictions={predictions} total={total} />
      </MatchPanel>
      <aside className="match-stats ui-panel" aria-labelledby="match-stats-title">
        <h2 id="match-stats-title">{t('viewMatch.statistics')}</h2>
        {outcomes.map(({ key, label }) => (
          <div className={`match-stats__row match-stats__row--${key}`} key={key}>
            <span>{label}</span>
            <strong>{(total ? statistics[key] / total : 0).toLocaleString(i18n.language, { style: 'percent' })}</strong>
            <progress value={statistics[key]} max={total || 1} aria-label={label} />
          </div>
        ))}
      </aside>
    </>
  )
}

export default function PredictionMatchPage() {
  const { t } = useTranslation()
  const id = usePredictionId('matchId')
  const load = useCallback(() => Promise.all([getFinishedMatch(id), getMatchPredictions(id)]), [id])

  if (!id) return <Navigate to={stagesPath} replace />

  return (
    <div className="match-view">
      <PredictionData
        key={id}
        stageListPath={stagesPath}
        load={load}
        loading={t('viewMatch.loading')}
        loadError={t('errors.matchPredictions')}
        StatusLayout={MatchPanel}
      >
        {([fixture, data]) => <MatchOverview fixture={fixture} data={data} />}
      </PredictionData>
    </div>
  )
}
