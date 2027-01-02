import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { FinishedMatchResult, FinishedMatchTime } from '../../components/FinishedMatch/FinishedMatch.tsx'
import { ChevronRightIcon } from '../../components/Icons/Icons.tsx'
import type { MatchWithTeamsDto } from '../../types/prediction.ts'
import './FinishedMatchGrid.css'

export default function FinishedMatchGrid({ matches }: { matches: MatchWithTeamsDto[] }) {
  const { t } = useTranslation()

  if (!matches.length) {
    return <p className="prediction-data-status" role="status">{t('viewStage.empty')}</p>
  }

  return (
    <ol className="finished-matches">
      {matches.map((item, index) => (
        <li className="finished-match" key={item.match.id}>
          <div className="finished-match__meta">
            <FinishedMatchTime start={item.match.scheduled_start_at} />
            <span aria-hidden="true">{t('viewStage.matchNumber', { number: index + 1 })}</span>
          </div>
          <FinishedMatchResult item={item} />
          <Link
            to={`/prediction/view/match/${item.match.id}`}
            className="ui-button-outline"
            aria-describedby={`match-result-${item.match.id}`}
          >
            {t('viewStage.viewPredictions')}
            <ChevronRightIcon />
          </Link>
        </li>
      ))}
    </ol>
  )
}
