import { useCallback, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate } from 'react-router'
import { getFinishedMatch, getMatchPredictions } from '../../api/predictions.ts'
import { FinishedMatchResult, FinishedMatchTime } from '../../components/FinishedMatch/FinishedMatch.tsx'
import { ArrowRightIcon, CheckCircleIcon } from '../../components/Icons/Icons.tsx'
import PredictionData from '../../components/PredictionData/PredictionData.tsx'
import { usePredictionId } from '../../hooks/usePredictionId.ts'
import type { FinishedMatchDto, MatchPredictionsDto } from '../../types/prediction.ts'
import MatchStatistics from './MatchStatistics.tsx'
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
  const { t } = useTranslation()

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
        <PlayerPredictions predictions={data.predictions} total={data.statistics.count_predictions} />
      </MatchPanel>
      <MatchStatistics fixture={fixture} statistics={data.statistics} />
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
