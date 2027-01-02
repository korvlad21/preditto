import type {
  FinishedMatchDto, MatchPredictionsDto, MatchSaveError, MatchWithPredictionDto, MatchWithTeamsDto, SavePredictionRequest,
} from '../types/prediction.ts'
import type { TournamentStageDto, ViewTournamentStageDto } from '../types/tournament.ts'
import { ApiError } from './client.ts'
import { authPost } from './session.ts'

// The server resolves the tournament and participant from the authenticated user.
export function getPredictionStages(): Promise<TournamentStageDto[]> {
  return authPost<TournamentStageDto[]>('/api/predictions/get_stages')
}

export function getViewStages(): Promise<ViewTournamentStageDto[]> {
  return authPost<ViewTournamentStageDto[]>('/api/predictions/get_view_stages')
}

export function getPredictionStage(id: number): Promise<TournamentStageDto> {
  return authPost<TournamentStageDto>('/api/predictions/get_stage', { id })
}

export function getViewStage(id: number): Promise<ViewTournamentStageDto> {
  return authPost<ViewTournamentStageDto>('/api/predictions/get_view_stage', { id })
}

export function getFinishedMatches(id: number): Promise<MatchWithTeamsDto[]> {
  return authPost<MatchWithTeamsDto[]>('/api/predictions/get_finished_matches', { id })
}

export function getFinishedMatch(id: number): Promise<FinishedMatchDto> {
  return authPost<FinishedMatchDto>('/api/predictions/get_finished_match', { id })
}

export function getMatchPredictions(id: number): Promise<MatchPredictionsDto> {
  return authPost<MatchPredictionsDto>('/api/predictions/get_match_predictions', { id })
}

export function getUserPredictions(id: number): Promise<MatchWithPredictionDto[]> {
  return authPost<MatchWithPredictionDto[]>('/api/predictions/get_user_predictions', { id })
}

export function savePrediction(prediction: SavePredictionRequest): Promise<void> {
  return authPost<void>('/api/predictions/save_prediction', prediction)
}

// Only failed match IDs are returned on 422. Never infer successes from malformed details.
export async function savePredictions(entries: SavePredictionRequest[]): Promise<MatchSaveError[]> {
  const predictions = Object.fromEntries(entries.map((entry) => [entry.match_id, entry]))
  try {
    await authPost<void>('/api/predictions/save_predictions', { predictions })
    return []
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 422 || error.code !== 'PREDICTIONS_BATCH_REJECTED') {
      throw error
    }
    const ids = new Set(entries.map((entry) => entry.match_id))
    const { details } = error
    if (!Array.isArray(details) || !details.length || !details.every((detail) =>
      typeof detail?.error === 'string' && detail.error && ids.delete(detail.match_id),
    )) throw error
    return details
  }
}
