import { useNavigate } from 'react-router'
import TournamentStageCard from '../../components/TournamentStageCard/TournamentStageCard.tsx'
import type { TournamentStageDto, ViewTournamentStageDto } from '../../types/tournament.ts'

export default function StageGrid({ stages }: { stages: TournamentStageDto[] | ViewTournamentStageDto[] }) {
  const navigate = useNavigate()
  return (
    <div className="predictions-grid">
      {stages.map((stage) => {
        const cardProps = 'count_finished_matches' in stage
          ? {
              finishedMatchCount: stage.count_finished_matches,
              onViewMatches: () => navigate(`/prediction/view/stage/${stage.id}`),
            }
          : {
              predictionCount: stage.count_predictions,
              predictionsOpenAt: stage.predictions_open_at,
              onViewMatches: () => navigate(`/prediction/stage/${stage.id}`),
            }
        return (
          <TournamentStageCard
            key={stage.id}
            name={stage.name}
            status={stage.status}
            matchCount={stage.count_matches}
            {...cardProps}
          />
        )
      })}
    </div>
  )
}
