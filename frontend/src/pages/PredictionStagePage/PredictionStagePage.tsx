import { useCallback, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useParams } from 'react-router'
import { getFinishedMatches, getPredictionStage, getUserPredictions, getViewStage } from '../../api/predictions.ts'
import { ArrowRightIcon, CheckCircleIcon, InfoIcon, LayersIcon, ShieldStarIcon } from '../../components/Icons/Icons.tsx'
import PredictionData from '../../components/PredictionData/PredictionData.tsx'
import PredictionMatchList from '../../components/PredictionMatchList/PredictionMatchList.tsx'
import type { TournamentStageDto, ViewTournamentStageDto } from '../../types/tournament.ts'
import FinishedMatchGrid from './FinishedMatchGrid.tsx'
import PredictionErrors from './PredictionErrors.tsx'
import { usePredictionEditor, type StageData } from './usePredictionEditor.ts'
import './PredictionStagePage.css'

type Stage = TournamentStageDto | ViewTournamentStageDto
const viewStagesPath = '/predictions/view'

function useStageId() {
  const { stageId = '' } = useParams()
  const id = Number(stageId)
  return /^\d+$/.test(stageId) && Number.isSafeInteger(id) && id > 0 ? id : 0
}

function StagePanel({ children, viewing = false }: { children: ReactNode; viewing?: boolean }) {
  const { t } = useTranslation()
  return (
    <section className="prediction-stage__panel ui-panel" aria-labelledby="prediction-stage-title">
      <div className="prediction-stage__heading ui-section-head">
        <Link className="ui-button-outline" to={viewing ? viewStagesPath : '/predictions'} aria-label={t('predictionStage.back')}>
          <ArrowRightIcon />
        </Link>
        <h1 id="prediction-stage-title">{t(viewing ? 'predictions.viewTitle' : 'predictions.title')}</h1>
      </div>
      {children}
    </section>
  )
}

function StageSummary({ stage }: { stage: Stage }) {
  const { t } = useTranslation()
  const viewing = 'count_finished_matches' in stage
  const total = stage.count_matches
  const filled = viewing ? stage.count_finished_matches : stage.count_predictions
  const progressId = `stage-progress-${stage.id}`
  return (
    <div className="prediction-stage__summary">
      <div>
        <LayersIcon />
        <div>
          <p>{t('predictionStage.stage')}</p>
          <h2>{stage.name}</h2>
        </div>
      </div>
      <div>
        <CheckCircleIcon />
        <div>
          <p id={progressId}>{viewing ? t('viewStage.played') : `${t('predictionStage.savedCount')}:`}</p>
          <strong>{t('stage.progress', { filled, total })}</strong>
        </div>
      </div>
      <progress aria-labelledby={progressId} value={filled} max={total || 1} />
    </div>
  )
}

function Scoring({ stage }: { stage: Stage }) {
  const { t, i18n } = useTranslation()
  const viewing = 'count_finished_matches' in stage
  return (
    <aside className="prediction-stage__rules" aria-labelledby="scoring-title">
      <div className="ui-panel">
        <h2 id="scoring-title"><ShieldStarIcon />{t('predictionStage.scoring')}</h2>
        {viewing ? (
          <div className="prediction-stage__points">
            <span>{t('viewStage.outcome')} <strong>+{stage.outcome_points.toLocaleString(i18n.language)}</strong></span>
            <span>{t('predictionStage.exact_score')} <strong>+{stage.exact_score_points.toLocaleString(i18n.language)}</strong></span>
          </div>
        ) : (
          <>
            <strong>{t(`predictionStage.${stage.stage_kind}`)}</strong>
            <p>{t('predictionStage.outcome')}: {t('predictionStage.points', { count: stage.outcome_points })}</p>
            <p>{t('predictionStage.exact_score')}: {t('predictionStage.points', { count: stage.exact_score_points })}</p>
          </>
        )}
      </div>
      {!viewing && <p className="ui-panel"><InfoIcon />{t('predictionStage.editing')}</p>}
    </aside>
  )
}

function StageEditor({ initial }: { initial: StageData }) {
  const { t } = useTranslation()
  const { stage, matches, editor, report, closeReport, refresh, refreshFailed } = usePredictionEditor(initial)

  return (
    <>
      <StagePanel>
        <StageSummary stage={stage} />
        {refresh && (
          <div className="ui-alert" role="alert">
            {t(refreshFailed ? 'predictionStage.stale' : 'stage.planned')}
            <button type="button" className="ui-button-outline" disabled={editor.busy !== null} onClick={refresh}>
              {t('predictionStage.refresh')}
            </button>
          </div>
        )}
        {matches.length
          ? <PredictionMatchList mode="edit" stage={stage} matches={matches} editor={editor} />
          : <p className="prediction-data-status" role="status">{t('predictionStage.empty')}</p>}
      </StagePanel>
      <Scoring stage={stage} />
      {report && <PredictionErrors report={report} onClose={closeReport} onRefresh={refresh} />}
    </>
  )
}

export default function PredictionStagePage() {
  const { t } = useTranslation()
  const id = useStageId()
  const load = useCallback(async () => {
    const stage = await getPredictionStage(id)
    const matches = await getUserPredictions(id)
    return { stage, matches }
  }, [id])

  return (
    <div className="prediction-stage">
      {!id ? (
        <Navigate to="/predictions" replace />
      ) : (
        <PredictionData
          key={id}
          stageListPath="/predictions"
          load={load}
          loading={t('predictionStage.loading')}
          loadError={t('errors.stageMatches')}
          StatusLayout={StagePanel}
        >
          {(data) => <StageEditor initial={data} />}
        </PredictionData>
      )}
    </div>
  )
}

export function ViewPredictionStagePage() {
  const { t } = useTranslation()
  const id = useStageId()
  const load = useCallback(() => Promise.all([getViewStage(id), getFinishedMatches(id)]), [id])

  if (!id) return <Navigate to={viewStagesPath} replace />

  return (
    <div className="prediction-stage prediction-stage--view">
      <StagePanel viewing>
        <PredictionData
          key={id}
          stageListPath={viewStagesPath}
          load={load}
          loading={t('viewStage.loading')}
          loadError={t('errors.finishedMatches')}
        >
          {([stage, matches]) => stage.count_finished_matches < 1 ? (
            <Navigate to={viewStagesPath} replace />
          ) : (
            <>
              <div className="prediction-stage__overview">
                <StageSummary stage={stage} />
                <Scoring stage={stage} />
              </div>
              <FinishedMatchGrid matches={matches} />
            </>
          )}
        </PredictionData>
      </StagePanel>
    </div>
  )
}
