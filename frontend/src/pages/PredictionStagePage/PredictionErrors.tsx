import { useEffect, useId, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { predictionErrorKey } from '../../components/PredictionMatchList/predictionEditor.ts'
import type { SaveReport } from './usePredictionEditor.ts'

interface PredictionErrorsProps {
  report: SaveReport
  onClose: () => void
  onRefresh?: () => void
}

export default function PredictionErrors({ report, onClose, onRefresh }: PredictionErrorsProps) {
  const { t } = useTranslation()
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const { error, failed, total, refreshError, verified } = report
  const saved = total - failed.length
  const title = verified !== undefined ? 'predictionStage.checked'
    : error ? 'predictionStage.saveError'
    : !failed.length ? 'predictionStage.refreshError'
    : saved ? 'predictionStage.partial'
    : total === 1 ? 'predictionStage.singleRejected' : 'predictionStage.rejected'

  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])

  return (
    <dialog
      className="prediction-errors ui-panel"
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); onClose() }}
    >
      <h2 id={titleId}>{t(title)}</h2>
      {error && <p>{t(predictionErrorKey(error))}</p>}
      {verified !== undefined && <p>{t('predictionStage.verified', { verified, total })}</p>}
      {!error && (total > 1 || saved > 0) && <p>{t('predictionStage.saveCount', { saved, total })}</p>}
      {failed.length > 0 && (
        <ul>
          {failed.map(({ item, score, code }) => (
            <li key={item.match.id}>
              <strong>{item.home_team.name} — {item.away_team.name}</strong>
              <span>{score.home_score} : {score.away_score}</span>
              <p>{t(predictionErrorKey(code))}</p>
            </li>
          ))}
        </ul>
      )}
      {refreshError && (
        <p className="prediction-errors__refresh">
          {t('predictionStage.stale')} {refreshError !== error && t(predictionErrorKey(refreshError))}
        </p>
      )}
      <footer>
        <button type="button" className="ui-button-outline" onClick={onClose}>{t('common.close')}</button>
        {onRefresh && (
          <button type="button" className="ui-button-outline" onClick={onRefresh}>{t('predictionStage.refresh')}</button>
        )}
      </footer>
    </dialog>
  )
}
