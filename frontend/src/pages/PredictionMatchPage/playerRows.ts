import type { ParticipantPredictionDto } from '../../types/prediction.ts'

type SortColumn = 'player' | 'prediction' | 'points'
export type PlayerSort = { column: SortColumn; direction: 'ascending' | 'descending' }

export function nextSort(sort: PlayerSort, column: SortColumn): PlayerSort {
  const descending = sort.column === column ? sort.direction === 'ascending' : column === 'points'
  return { column, direction: descending ? 'descending' : 'ascending' }
}

export function playerRows(predictions: ParticipantPredictionDto[], query: string, sort: PlayerSort, language: string) {
  const needle = query.trim().toLowerCase()
  const rows = predictions.filter(({ username }) => username.toLowerCase().includes(needle))
  const sign = sort.direction === 'ascending' ? 1 : -1
  if (sort.column === 'player') {
    const names = new Intl.Collator(language, { sensitivity: 'base', numeric: true })
    return rows.sort((a, b) => sign * names.compare(a.username, b.username))
  }
  return rows.sort((a, b) => {
    if (sort.column === 'prediction') {
      return sign * (a.home_score - b.home_score || a.away_score - b.away_score)
    }
    // Pending points stay below scored predictions in either direction.
    if (a.awarded_points == null || b.awarded_points == null) {
      return Number(a.awarded_points == null) - Number(b.awarded_points == null)
    }
    return sign * (a.awarded_points - b.awarded_points)
  })
}
