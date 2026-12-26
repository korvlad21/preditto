import { useTranslation } from 'react-i18next'
import { getPredictionStages } from '../../api/predictions.ts'
import PredictionData from '../../components/PredictionData/PredictionData.tsx'
import StageGroups from './StageGroups.tsx'
import './PredictionsPage.css'

export default function PredictionsPage() {
  const { t } = useTranslation()
  return (
    <section className="predictions-page ui-panel" aria-labelledby="predictions-title">
      <div className="ui-section-head">
        <div>
          <h1 id="predictions-title">{t('predictions.title')}</h1>
          <p className="predictions-page__subtitle">{t('predictions.subtitle')}</p>
        </div>
      </div>
      <PredictionData load={getPredictionStages} loading={t('predictions.loading')} loadError={t('errors.stages')}>
        {(stages) => stages.length
          ? <StageGroups stages={stages} />
          : <p className="prediction-data-status" role="status">{t('predictions.empty')}</p>}
      </PredictionData>
    </section>
  )
}
