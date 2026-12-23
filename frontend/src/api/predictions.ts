import type { TournamentStageDto } from '../types/tournament.ts'
import { authPost } from './session.ts'

// The server resolves the tournament and participant from the authenticated user.
export function getPredictionStages(): Promise<TournamentStageDto[]> {
  return authPost<TournamentStageDto[]>('/api/predictions/get_stages')
}
