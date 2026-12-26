import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { ApiError } from '../../api/client.ts'
import { getPredictionStage, getUserPredictions, savePrediction, savePredictions } from '../../api/predictions.ts'
import { useCurrentUser } from '../../auth/currentUser.ts'
import {
  blocksEditing, editorScore, mergePredictions, needsSave, savedScore, submissions, type EditorMatch,
} from '../../components/PredictionMatchList/predictionEditor.ts'
import type { MatchSaveError, MatchWithPredictionDto, PredictionScore, SavePredictionRequest } from '../../types/prediction.ts'
import type { TournamentStageDto } from '../../types/tournament.ts'

export interface StageData {
  stage: TournamentStageDto
  matches: MatchWithPredictionDto[]
}

export interface SaveReport {
  total: number
  failed: { item: EditorMatch; score: PredictionScore; code: string }[]
  error?: string
  refreshError?: string
  verified?: number
}

function errorCode(error: unknown) {
  if (!(error instanceof ApiError)) return 'NETWORK_ERROR'
  return error.status === 401 ? 'UNAUTHORIZED' : error.code || 'INTERNAL_ERROR'
}

function accessError(report: SaveReport) {
  return [report.error, report.refreshError, ...report.failed.map(({ code }) => code)].find((code) =>
    code === 'UNAUTHORIZED' || code === 'USER_NOT_FOUND' || code === 'TOURNAMENT_NOT_SELECTED' ||
    code === 'TOURNAMENT_PARTICIPANT_NOT_FOUND' || code === 'TOURNAMENT_STAGE_NOT_FOUND',
  )
}

type Action = number | 'all' | 'refresh'

interface WriteResult {
  failures: MatchSaveError[]
  error?: string
}

async function write(action: Action, sent: SavePredictionRequest[]): Promise<WriteResult> {
  if (action === 'refresh') return { failures: [] }
  try {
    if (action === 'all') return { failures: await savePredictions(sent) }
    await savePrediction(sent[0])
    return { failures: [] }
  } catch (cause) {
    const code = errorCode(cause)
    if (typeof action === 'number' && blocksEditing(code)) {
      return { failures: [{ match_id: action, error: code }] }
    }
    return { failures: [], error: code }
  }
}

export function usePredictionEditor(initial: StageData) {
  const { reload, setSelectedTournamentId } = useCurrentUser()
  const navigate = useNavigate()
  const [stage, setStage] = useState(initial.stage)
  const [matches, setMatches] = useState<EditorMatch[]>(initial.matches)
  const [busy, setBusy] = useState<Action | null>(null)
  const [report, setReport] = useState<SaveReport | null>(null)
  const [refreshFailed, setRefreshFailed] = useState(false)
  const [success, setSuccess] = useState<'single' | 'all' | null>(null)
  const pending = useRef(false)
  const mounted = useRef(false)
  const checkOpening = matches.some((item) => item.error === 'PREDICTIONS_NOT_OPEN')

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  useEffect(() => {
    if (!success) return
    const timer = window.setTimeout(() => setSuccess(null), 3000)
    return () => window.clearTimeout(timer)
  }, [success])

  const onChange = useCallback((matchId: number, score: PredictionScore) => {
    if (pending.current) return
    setMatches((current) => current.map((item) => {
      if (item.match.id !== matchId) return item
      const edited: EditorMatch = { ...item, draft: score, error: undefined }
      if (!needsSave(edited)) edited.draft = undefined
      return edited
    }))
  }, [])

  async function run(action: Action) {
    if (pending.current) return
    // Recheck the deadline on click. Refresh retries never resubmit a write.
    const sent = action === 'refresh' ? [] : submissions(stage, matches, action === 'all' ? undefined : action)
    if (action !== 'refresh' && !sent.length) return
    pending.current = true
    setBusy(action)
    setSuccess(null)
    setReport(null)
    try {
      const { failures, error } = await write(action, sent)
      if (!mounted.current) return

      // HTTP 422 can include successful writes. Lost responses require a read
      // too, but no scores can be assumed committed in that case.
      const uncertain = error === 'NETWORK_ERROR' || error === 'PREDICTIONS_BATCH_REJECTED' || error === 'INTERNAL_ERROR'
      const shouldRead = uncertain || (!error && (action === 'all' || !failures.length))
      let refreshed: MatchWithPredictionDto[] | undefined
      let latestStage = stage
      let refreshError: string | undefined
      const recheckStage = checkOpening && action === 'refresh'
      if (shouldRead) {
        try {
          if (recheckStage) latestStage = await getPredictionStage(stage.id)
          if (!mounted.current) return
          const data = await getUserPredictions(stage.id)
          if (!Array.isArray(data)) throw new ApiError(500, 'INTERNAL_ERROR')
          refreshed = data
        } catch (cause) {
          refreshError = errorCode(cause)
        }
        if (!mounted.current) return
        setRefreshFailed(Boolean(refreshError))
      }

      const next = mergePredictions(matches, error ? [] : sent, failures, refreshed)
      if (recheckStage && refreshed) {
        for (const item of next) {
          if (item.error === 'PREDICTIONS_NOT_OPEN') item.error = undefined
        }
      }
      setMatches(next)
      if (refreshed || (!error && sent.length > failures.length)) {
        setStage({
          ...latestStage,
          count_matches: next.length,
          count_predictions: next.filter(savedScore).length,
        })
      }

      if (error || failures.length || refreshError) {
        const codes = new Map(failures.map(({ match_id, error }) => [match_id, error]))
        const failed = matches.flatMap((item) => {
          const code = codes.get(item.match.id)
          return code ? [{ item, score: editorScore(item), code }] : []
        })
        const verified = uncertain && refreshed ? sent.filter((entry) => {
          const saved = refreshed.find(({ match }) => match.id === entry.match_id)?.prediction
          return saved?.home_score === entry.home_score && saved.away_score === entry.away_score
        }).length : undefined
        setReport({ total: sent.length, failed, error, refreshError, verified })
      } else if (action !== 'refresh') {
        setSuccess(action === 'all' ? 'all' : 'single')
      }
    } finally {
      pending.current = false
      if (mounted.current) setBusy(null)
    }
  }

  function closeReport() {
    setReport(null)
    // Show the failure before leaving the page, including lost access mid-batch.
    switch (report && accessError(report)) {
      case 'UNAUTHORIZED':
      case 'USER_NOT_FOUND':
        reload()
        break
      case 'TOURNAMENT_NOT_SELECTED':
        setSelectedTournamentId(null)
        break
      case 'TOURNAMENT_PARTICIPANT_NOT_FOUND':
        navigate('/tournaments', { replace: true })
        break
      case 'TOURNAMENT_STAGE_NOT_FOUND':
        navigate('/predictions', { replace: true })
    }
  }

  return {
    stage, matches, success, report, closeReport,
    editor: { busy, onChange, onSave: (matchId?: number) => run(matchId ?? 'all') },
    refresh: (refreshFailed || checkOpening) && !(report && accessError(report)) ? () => run('refresh') : undefined,
    refreshFailed,
  }
}
