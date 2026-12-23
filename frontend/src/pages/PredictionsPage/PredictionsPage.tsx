import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { ApiError } from '../../api/client.ts'
import { getPredictionStages } from '../../api/predictions.ts'
import { hasTokens } from '../../api/tokens.ts'
import { useCurrentUser } from '../../auth/currentUser.ts'
import TournamentStageCard from '../../components/TournamentStageCard/TournamentStageCard.tsx'
import type { TournamentStageDto } from '../../types/tournament.ts'
import './PredictionsPage.css'

function Loading() {
  const { t } = useTranslation()
  return (
    <p className="predictions-page__status" role="status">
      <span className="ui-spinner" aria-hidden="true" />
      {t('predictions.loading')}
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

type LoadResult = { stages: TournamentStageDto[] } | { error: string }

function StageList() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { reload, setSelectedTournamentId } = useCurrentUser()
  const [result, setResult] = useState<LoadResult | null>(null)
  // Share the pending request across StrictMode effects, scoped to this user and selection.
  const pending = useRef<Promise<TournamentStageDto[]> | null>(null)

  useEffect(() => {
    if (result) return
    let cancelled = false
    pending.current ??= getPredictionStages()
    pending.current
      .then((stages) => {
        if (!cancelled) setResult({ stages })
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
  }, [result, reload, setSelectedTournamentId])

  if (!result) return <Loading />
  if ('error' in result) {
    if (result.error === 'TOURNAMENT_PARTICIPANT_NOT_FOUND') return <TournamentNotice inactive />
    const message = t(result.error === 'USER_NOT_FOUND' ? 'errors.user' : 'errors.stages')
    return <LoadError message={message} retry={() => setResult(null)} />
  }
  if (!result.stages.length) {
    return <p className="predictions-page__status" role="status">{t('predictions.empty')}</p>
  }

  return (
    <div className="predictions-grid">
      {result.stages.map((stage) => (
        <TournamentStageCard
          key={stage.id}
          name={stage.name}
          status={stage.status}
          matchCount={stage.count_matches}
          predictionCount={stage.count_predictions}
          predictionsOpenAt={stage.predictions_open_at}
          onViewMatches={() => navigate(`/prediction/stage/${stage.id}`)}
        />
      ))}
    </div>
  )
}

function PredictionsContent() {
  const { t } = useTranslation()
  const { state, reload } = useCurrentUser()
  if (state.status === 'error') {
    return <LoadError message={t('errors.profileLoad')} retry={reload} />
  }
  if (state.status !== 'ready') return <Loading />
  const { id, selectedTournamentId } = state.user
  if (selectedTournamentId == null) return <TournamentNotice />
  return <StageList key={`${id}:${selectedTournamentId}`} />
}

export default function PredictionsPage() {
  const { t } = useTranslation()
  return (
    <section className="predictions-page ui-panel" aria-labelledby="predictions-title">
      <div className="ui-section-head">
        <div>
          <h1 id="predictions-title">{t('predictions.title')}</h1>
          <p className="predictions-page__subtitle">{t('predictions.subtitle')}</p>
        </div>
      </div>
      <PredictionsContent />
    </section>
  )
}
