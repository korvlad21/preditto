import type { ComponentType } from 'react'
import { useTranslation } from 'react-i18next'
import { getPredictionStages, getViewStages } from '../../api/predictions.ts'
import PredictionData from '../../components/PredictionData/PredictionData.tsx'
import StageGrid from './StageGrid.tsx'
import StageGroups from './StageGroups.tsx'
import './PredictionsPage.css'

function StageSelection<T>({ title, empty, load, List }: {
  title: string
  empty: string
  load: () => Promise<T[]>
  List: ComponentType<{ stages: T[] }>
}) {
  const { t } = useTranslation()
  return (
    <section className="predictions-page ui-panel" aria-labelledby="predictions-title">
      <div className="ui-section-head">
        <div>
          <h1 id="predictions-title">{title}</h1>
          <p className="predictions-page__subtitle">{t('predictions.subtitle')}</p>
        </div>
      </div>
      <PredictionData load={load} loading={t('predictions.loading')} loadError={t('errors.stages')}>
        {(stages) => stages.length
          ? <List stages={stages} />
          : <p className="prediction-data-status" role="status">{empty}</p>}
      </PredictionData>
    </section>
  )
}

export default function PredictionsPage() {
  const { t } = useTranslation()
  return (
    <StageSelection
      title={t('predictions.title')}
      empty={t('predictions.empty')}
      load={getPredictionStages}
      List={StageGroups}
    />
  )
}

export function ViewPredictionsPage() {
  const { t } = useTranslation()
  return (
    <StageSelection
      title={t('predictions.viewTitle')}
      empty={t('predictions.viewEmpty')}
      load={getViewStages}
      List={StageGrid}
    />
  )
}
