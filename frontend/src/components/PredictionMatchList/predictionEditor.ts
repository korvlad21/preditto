import type {
  MatchSaveError, MatchWithPredictionDto, PredictionScore, SavePredictionRequest,
} from '../../types/prediction.ts'
import type { TournamentStageDto } from '../../types/tournament.ts'
import { predictionWindow, secondsRemaining } from './predictionWindow.ts'

export interface EditorMatch extends MatchWithPredictionDto {
  draft?: PredictionScore
  // A successful write has no response body with prediction data. Keep its scores
  // if the follow-up read fails, without inventing an ID or a calculation result.
  confirmed?: PredictionScore
  error?: string
}

const zeroScore = { home_score: 0, away_score: 0 }

export function savedScore(item: EditorMatch) {
  return item.confirmed ?? item.prediction
}

export function editorScore(item: EditorMatch) {
  return item.draft ?? savedScore(item) ?? zeroScore
}

export function needsSave(item: EditorMatch) {
  const saved = savedScore(item)
  const current = editorScore(item)
  return !saved || current.home_score !== saved.home_score || current.away_score !== saved.away_score
}

export function blocksEditing(code?: string) {
  return code === 'PREDICTION_LOCKED' || code === 'MATCH_NOT_FOUND' ||
    code === 'PREDICTION_ALREADY_CALCULATED' || code === 'PREDICTIONS_NOT_OPEN'
}

export function editWindow(stage: TournamentStageDto, item: EditorMatch) {
  if (blocksEditing(item.error) || item.prediction?.result_type != null || item.prediction?.awarded_points != null) {
    return null
  }
  return predictionWindow(stage, item.match)
}

export function submissions(
  stage: TournamentStageDto, matches: EditorMatch[], matchId?: number, now = Date.now(),
): SavePredictionRequest[] {
  return matches
    .filter((item) => (matchId === undefined || item.match.id === matchId)
      && needsSave(item) && secondsRemaining(editWindow(stage, item), now) > 0)
    .map((item) => {
      const { home_score, away_score } = editorScore(item)
      return { match_id: item.match.id, home_score, away_score }
    })
}

// Merge by ID even if matches were reordered. Unsubmitted drafts and rejected
// scores survive the read. Successful rows adopt the server's latest values.
export function mergePredictions(
  previous: EditorMatch[],
  sent: SavePredictionRequest[],
  failures: MatchSaveError[],
  refreshed?: MatchWithPredictionDto[],
): EditorMatch[] {
  const rows = new Map(previous.map((item) => [item.match.id, item]))
  const submitted = new Map(sent.map((entry) => [entry.match_id, entry]))
  const errors = new Map(failures.map(({ match_id, error }) => [match_id, error]))
  return (refreshed ?? previous).map((item) => {
    const id = item.match.id
    const entry = submitted.get(id)
    const error = errors.get(id)
    if (entry) {
      const score = { home_score: entry.home_score, away_score: entry.away_score }
      if (error) return { ...item, draft: score, error }
      if (refreshed) return item
      return { ...item, confirmed: score, draft: undefined, error: undefined }
    }
    const old = rows.get(id)
    if (!refreshed || !old) return item
    const merged = { ...item, draft: old.draft, error: old.error }
    return !needsSave(merged) && !blocksEditing(old.error) ? item : merged
  })
}

export function predictionErrorKey(code: string) {
  switch (code) {
    case 'INVALID_REQUEST': return 'predictionStage.invalid'
    case 'UNAUTHORIZED': return 'errors.expired'
    case 'USER_NOT_FOUND': return 'errors.user'
    case 'TOURNAMENT_NOT_SELECTED': return 'tournaments.noCurrent'
    case 'TOURNAMENT_PARTICIPANT_NOT_FOUND': return 'errors.inactiveParticipant'
    case 'TOURNAMENT_STAGE_NOT_FOUND': return 'errors.stageMissing'
    case 'MATCH_NOT_FOUND': return 'predictionStage.matchMissing'
    case 'PREDICTIONS_NOT_OPEN': return 'stage.planned'
    case 'PREDICTION_LOCKED': return 'stage.finished'
    case 'PREDICTION_ALREADY_CALCULATED': return 'predictionStage.calculated'
    case 'INTERNAL_ERROR': return 'predictionStage.serverError'
    case 'NETWORK_ERROR': return 'predictionStage.networkError'
    case 'PREDICTIONS_BATCH_REJECTED': return 'predictionStage.unknownBatch'
    default: return 'errors.request'
  }
}
