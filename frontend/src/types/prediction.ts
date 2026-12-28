import type { Team } from './team.ts'

export type MatchTeam = Pick<Team, 'id' | 'name' | 'short_name' | 'logo_url'>

export interface MatchDto {
  id: number
  home_score: number | null
  away_score: number | null
  scheduled_start_at: string
  prediction_lock_at: string
  actual_start_at: string | null
  finished_at: string | null
  status: 'scheduled' | 'live' | 'finished' | 'postponed' | 'cancelled'
}

export interface PredictionDto {
  id: number
  home_score: number
  away_score: number
  result_type: 'exact_score' | 'outcome' | 'missed' | null
  awarded_points: number | null
}

export interface MatchWithTeamsDto {
  match: MatchDto
  home_team: MatchTeam
  away_team: MatchTeam
}

export interface MatchWithPredictionDto extends MatchWithTeamsDto {
  prediction: PredictionDto | null
}

export type PredictionScore = Pick<PredictionDto, 'home_score' | 'away_score'>

export interface SavePredictionRequest extends PredictionScore {
  match_id: number
}

export interface MatchSaveError {
  match_id: number
  error: string
}
