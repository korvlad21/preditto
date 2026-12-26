import type { MatchDto } from '../../types/prediction.ts'
import type { TournamentStageDto } from '../../types/tournament.ts'

export function predictionWindow(stage: TournamentStageDto, match: MatchDto) {
  if (stage.status !== 'active' || match.status !== 'scheduled' || !stage.predictions_open_at) return null
  const opensAt = Date.parse(stage.predictions_open_at)
  const locksAt = Date.parse(match.prediction_lock_at)
  // Invalid timestamps and empty windows stay closed.
  return opensAt < locksAt ? { opensAt, locksAt } : null
}

export function secondsRemaining(window: ReturnType<typeof predictionWindow>, now: number) {
  if (!window || now < window.opensAt || now >= window.locksAt) return 0
  return Math.ceil((window.locksAt - now) / 1000)
}
