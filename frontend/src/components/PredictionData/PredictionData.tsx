import { Fragment, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate } from 'react-router'
import { ApiError } from '../../api/client.ts'
import { hasTokens } from '../../api/tokens.ts'
import { useCurrentUser } from '../../auth/currentUser.ts'
import './PredictionData.css'

interface PredictionDataProps<T> {
  load: () => Promise<T>
  loading: string
  loadError: string
  stageListPath?: string
  StatusLayout?: ComponentType<{ children: ReactNode }>
  children: (data: T) => ReactNode
}

function Loading({ message }: { message: string }) {
  return (
    <p className="prediction-data-status" role="status">
      <span className="ui-spinner" aria-hidden="true" />
      {message}
    </p>
  )
}

function TournamentNotice({ inactive = false }: { inactive?: boolean }) {
  const { t } = useTranslation()
  return (
    <div className="ui-alert ui-alert--info" role="status">
      {t(inactive ? 'errors.inactiveParticipant' : 'tournaments.noCurrent')}
      <Link className="ui-button-outline" to="/tournaments">{t('tournaments.select')}</Link>
    </div>
  )
}

function LoadError({ message, retry }: { message: string; retry: () => void }) {
  const { t } = useTranslation()
  return (
    <div className="ui-alert" role="alert">
      {message}
      <button type="button" className="ui-button-outline" onClick={retry}>
        {t('common.retry')}
      </button>
    </div>
  )
}

type LoadResult<T> = { data: T } | { error: string }

function Request<T>({ load, loading, loadError, stageListPath, StatusLayout = Fragment, children }: PredictionDataProps<T>) {
  const { t } = useTranslation()
  const { reload, setSelectedTournamentId } = useCurrentUser()
  const [result, setResult] = useState<LoadResult<T> | null>(null)
  // Share the pending request across StrictMode effects, scoped to this user and selection.
  const pending = useRef<Promise<T> | null>(null)

  useEffect(() => {
    if (result) return
    let cancelled = false
    pending.current ??= load()
    pending.current
      .then((data) => {
        if (!cancelled) setResult({ data })
      })
      .catch((error: unknown) => {
        if (cancelled) return
        const code = error instanceof ApiError ? error.code : ''
        if (error instanceof ApiError && error.status === 401 && !hasTokens()) reload()
        else if (code === 'TOURNAMENT_NOT_SELECTED') setSelectedTournamentId(null)
        else setResult({ error: code })
      })
      .finally(() => {
        pending.current = null
      })
    return () => {
      cancelled = true
    }
  }, [load, result, reload, setSelectedTournamentId])

  if (!result) return <StatusLayout><Loading message={loading} /></StatusLayout>
  if ('data' in result) return children(result.data)
  if (stageListPath && result.error === 'TOURNAMENT_STAGE_NOT_FOUND') {
    return <Navigate to={stageListPath} replace />
  }
  if (result.error === 'TOURNAMENT_PARTICIPANT_NOT_FOUND') {
    if (stageListPath) return <Navigate to="/tournaments" replace />
    return <StatusLayout><TournamentNotice inactive /></StatusLayout>
  }
  const message = result.error === 'TOURNAMENT_STAGE_NOT_FOUND' ? t('errors.stageMissing')
    : result.error === 'MATCH_NOT_FOUND' ? t('predictionStage.matchMissing')
    : result.error === 'USER_NOT_FOUND' ? t('errors.user') : loadError
  return (
    <StatusLayout>
      <LoadError message={message} retry={() => setResult(null)} />
    </StatusLayout>
  )
}

// Remount the request and its local form state when the user or tournament changes.
export default function PredictionData<T>(props: PredictionDataProps<T>) {
  const { t } = useTranslation()
  const { state, reload } = useCurrentUser()
  const { StatusLayout = Fragment, loading } = props
  if (state.status === 'error') {
    return <StatusLayout><LoadError message={t('errors.profileLoad')} retry={reload} /></StatusLayout>
  }
  if (state.status !== 'ready') return <StatusLayout><Loading message={loading} /></StatusLayout>
  const { id, selectedTournamentId } = state.user
  if (selectedTournamentId == null) {
    if (props.stageListPath) return <Navigate to="/tournaments" replace />
    return <StatusLayout><TournamentNotice /></StatusLayout>
  }
  return <Request key={`${id}:${selectedTournamentId}`} {...props} />
}
