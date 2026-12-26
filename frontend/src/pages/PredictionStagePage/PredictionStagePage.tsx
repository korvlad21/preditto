import { useCallback, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useParams } from 'react-router'
import { getPredictionStage, getUserPredictions } from '../../api/predictions.ts'
import { ArrowRightIcon, CheckCircleIcon, CheckIcon, InfoIcon, LayersIcon, ShieldStarIcon } from '../../components/Icons/Icons.tsx'
import PredictionData from '../../components/PredictionData/PredictionData.tsx'
import PredictionMatchList from '../../components/PredictionMatchList/PredictionMatchList.tsx'
import type { TournamentStageDto } from '../../types/tournament.ts'
import PredictionErrors from './PredictionErrors.tsx'
import { usePredictionEditor, type StageData } from './usePredictionEditor.ts'
import './PredictionStagePage.css'

function StagePanel({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  return (
    <section className="prediction-stage__panel ui-panel" aria-labelledby="prediction-stage-title">
      <div className="prediction-stage__heading ui-section-head">
        <Link className="ui-button-outline" to="/predictions" aria-label={t('predictionStage.back')}>
          <ArrowRightIcon />
        </Link>
        <h1 id="prediction-stage-title">{t('predictions.title')}</h1>
      </div>
      {children}
    </section>
  )
}

function StageSummary({ stage }: { stage: TournamentStageDto }) {
  const { t } = useTranslation()
  const { count_matches: total, count_predictions: filled } = stage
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
          <p id="stage-progress">{t('predictionStage.savedCount')}:</p>
          <strong>{t('stage.progress', { filled, total })}</strong>
        </div>
      </div>
      <progress aria-labelledby="stage-progress" value={filled} max={total || 1} />
    </div>
  )
}

function Scoring({ stage }: { stage: TournamentStageDto }) {
  const { t } = useTranslation()
  return (
    <aside className="prediction-stage__rules" aria-labelledby="scoring-title">
      <div className="ui-panel">
        <h2 id="scoring-title"><ShieldStarIcon />{t('predictionStage.scoring')}</h2>
        <strong>{t(`predictionStage.${stage.stage_kind}`)}</strong>
        <p>{t('predictionStage.outcome')}: {t('predictionStage.points', { count: stage.outcome_points })}</p>
        <p>{t('predictionStage.exact_score')}: {t('predictionStage.points', { count: stage.exact_score_points })}</p>
      </div>
      <p className="ui-panel"><InfoIcon />{t('predictionStage.editing')}</p>
    </aside>
  )
}

function StageEditor({ initial }: { initial: StageData }) {
  const { t } = useTranslation()
  const { stage, matches, editor, success, report, closeReport, refresh, refreshFailed } = usePredictionEditor(initial)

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
      {success && (
        <div className="ui-toast" role="status">
          <CheckIcon />
          {t(success === 'all' ? 'predictionStage.savedAll' : 'predictionStage.saved')}
        </div>
      )}
      {report && <PredictionErrors report={report} onClose={closeReport} onRefresh={refresh} />}
    </>
  )
}

export default function PredictionStagePage() {
  const { t } = useTranslation()
  const { stageId = '' } = useParams()
  const id = Number(stageId)
  const load = useCallback(async () => {
    const stage = await getPredictionStage(id)
    const matches = await getUserPredictions(id)
    return { stage, matches }
  }, [id])

  return (
    <div className="prediction-stage">
      {!/^\d+$/.test(stageId) || !Number.isSafeInteger(id) || id < 1 ? (
        <Navigate to="/predictions" replace />
      ) : (
        <PredictionData
          key={id}
          redirectOnDenied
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
