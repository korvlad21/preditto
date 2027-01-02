import { useParams } from 'react-router'

export function usePredictionId(param: 'stageId' | 'matchId') {
  const value = useParams()[param] ?? ''
  const id = Number(value)
  return /^\d+$/.test(value) && Number.isSafeInteger(id) && id > 0 ? id : 0
}
