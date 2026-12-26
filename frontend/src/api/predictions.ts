import type { MatchWithPredictionDto } from '../types/prediction.ts'
import type { TournamentStageDto } from '../types/tournament.ts'
import { authPost } from './session.ts'

// The server resolves the tournament and participant from the authenticated user.
export function getPredictionStages(): Promise<TournamentStageDto[]> {
  return authPost<TournamentStageDto[]>('/api/predictions/get_stages')
}

export function getPredictionStage(id: number): Promise<TournamentStageDto> {
  return authPost<TournamentStageDto>('/api/predictions/get_stage', { id })
}

export function getUserPredictions(id: number): Promise<MatchWithPredictionDto[]> {
  return authPost<MatchWithPredictionDto[]>('/api/predictions/get_user_predictions', { id })
}
