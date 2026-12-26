import { memo, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useClockUntil } from '../../hooks/useClockUntil.ts'
import { formatCountdown, formatMatchTime } from '../../i18n/format.ts'
import type { MatchWithPredictionDto, PredictionScore } from '../../types/prediction.ts'
import type { TournamentStageDto } from '../../types/tournament.ts'
import { CalendarIcon, ClockIcon, LockIcon } from '../Icons/Icons.tsx'
import TeamLogo from '../TeamLogo/TeamLogo.tsx'
import { editWindow, editorScore, needsSave, predictionErrorKey, savedScore, type EditorMatch } from './predictionEditor.ts'
import { secondsRemaining } from './predictionWindow.ts'
import ScoreInput from './ScoreInput.tsx'
import './PredictionMatchList.css'

interface EditorActions {
  busy: number | 'all' | 'refresh' | null
  onChange: (matchId: number, score: PredictionScore) => void
  onSave: (matchId?: number) => void
}

type ListProps =
  | { mode: 'edit'; matches: EditorMatch[]; stage: TournamentStageDto; editor: EditorActions }
  | { mode: 'readonly'; matches: MatchWithPredictionDto[]; stage?: never; editor?: never }

const Teams = memo(function Teams({ item }: { item: MatchWithPredictionDto }) {
  return (
    <div className="prediction-match__teams" id={`match-teams-${item.match.id}`}>
      {[item.home_team, item.away_team].map((team) => (
        <div key={team.id}>
          <TeamLogo name={team.name} src={team.logo_url} size={34} />
          {team.name}
        </div>
      ))}
    </div>
  )
})

function MatchInfo({ item, seconds }: { item: MatchWithPredictionDto; seconds: number }) {
  const { t, i18n } = useTranslation()
  const start = item.match.scheduled_start_at
  const date = useMemo(() => formatMatchTime(start, i18n.language), [start, i18n.language])
  return (
    <div className="prediction-match__info">
      <Teams item={item} />
      <div className="prediction-match__time">
        <time dateTime={start}><CalendarIcon />{date}</time>
        {seconds > 0 && (
          <span>
            <ClockIcon />{t('predictionStage.closesIn')}:
            <span role="timer">{formatCountdown(seconds, i18n.language)}</span>
          </span>
        )}
      </div>
    </div>
  )
}

function PredictionStatus({ item, closed, editing }: {
  item: EditorMatch
  closed?: boolean
  editing?: boolean
}) {
  const { t } = useTranslation()
  if (item.error) {
    return <span className="prediction-badge prediction-badge--missed">{t(predictionErrorKey(item.error))}</span>
  }
  if (closed) {
    return <span className="prediction-badge prediction-badge--closed"><LockIcon />{t('stage.finished')}</span>
  }
  if (editing && needsSave(item)) {
    return <span className="prediction-badge">{t('predictionStage.unsaved')}</span>
  }
  if (!savedScore(item)) return <span className="prediction-badge">{t('predictionStage.none')}</span>
  return <span className="prediction-badge prediction-badge--saved">{t('predictionStage.saved')}</span>
}

const ScoreEditor = memo(function ScoreEditor({ item, closed, busy, onChange, onSave }: EditorActions & {
  item: EditorMatch
  closed: boolean
}) {
  const { t } = useTranslation()
  const { match, home_team, away_team } = item
  const { home_score, away_score } = editorScore(item)
  const disabled = closed || busy !== null

  return (
    <>
      <div className="prediction-match__editor">
        <ScoreInput
          team={home_team.name}
          value={home_score}
          onChange={(value) => onChange(match.id, { home_score: value, away_score })}
          disabled={disabled}
        />
        <span aria-hidden="true">:</span>
        <ScoreInput
          team={away_team.name}
          value={away_score}
          onChange={(value) => onChange(match.id, { home_score, away_score: value })}
          disabled={disabled}
        />
      </div>
      <button
        type="button"
        className="prediction-match__save ui-button-outline"
        aria-describedby={`match-teams-${match.id}`}
        disabled={disabled || !needsSave(item)}
        onClick={() => onSave(match.id)}
      >
        {busy === match.id ? <span className="ui-spinner" role="status" aria-label={t('common.saving')} /> : t('common.save')}
      </button>
      <PredictionStatus item={item} closed={closed} editing />
    </>
  )
})

const MatchResult = memo(function MatchResult({ item }: { item: MatchWithPredictionDto }) {
  const { t } = useTranslation()
  const { match, prediction } = item
  const finished = match.status === 'finished'
  const result = prediction?.result_type ?? 'pending'
  return (
    <>
      <dl className="prediction-match__result">
        {finished && (
          <div>
            <dt>{t('predictionStage.score')}</dt>
            <dd>{match.home_score ?? '—'} : {match.away_score ?? '—'}</dd>
          </div>
        )}
        {prediction && (
          <div>
            <dt>{t('predictionStage.prediction')}</dt>
            <dd>{prediction.home_score} : {prediction.away_score}</dd>
          </div>
        )}
        {finished && prediction && (
          <div>
            <dt>{t('predictionStage.awarded')}</dt>
            <dd>{prediction.awarded_points == null
              ? '—'
              : t('predictionStage.points', { count: prediction.awarded_points })}</dd>
          </div>
        )}
      </dl>
      {finished && prediction ? (
        <span className={`prediction-badge prediction-badge--${result}`}>{t(`predictionStage.${result}`)}</span>
      ) : (
        <PredictionStatus item={item} />
      )}
    </>
  )
})

export default function PredictionMatchList({ matches, mode, stage, editor }: ListProps) {
  const { t, i18n } = useTranslation()
  const { rows, lastLock } = useMemo(() => {
    const rows = matches.map((item) => ({
      item,
      window: mode === 'edit' ? editWindow(stage, item) : null,
    }))
    return { rows, lastLock: rows.reduce((last, row) => Math.max(last, row.window?.locksAt ?? 0), 0) }
  }, [matches, mode, stage])
  const now = useClockUntil(lastLock)
  const hasEditors = mode === 'edit' && matches.some(({ match }) => match.status !== 'finished')
  const pending = rows.filter(({ item, window }) => needsSave(item) && secondsRemaining(window, now) > 0)
  const includesZero = pending.some(({ item }) => {
    const score = editorScore(item)
    return score.home_score === 0 && score.away_score === 0
  })

  return (
    <div className="prediction-matches">
      <ol>
        {rows.map(({ item, window }, index) => {
          const seconds = secondsRemaining(window, now)
          return (
            <li className="prediction-match" key={item.match.id}>
              <span className="prediction-match__number" aria-hidden="true">
                {(index + 1).toLocaleString(i18n.language)}
              </span>
              <MatchInfo item={item} seconds={seconds} />
              {mode === 'edit' && item.match.status !== 'finished'
                ? <ScoreEditor item={item} closed={!seconds} {...editor} />
                : <MatchResult item={item} />}
            </li>
          )
        })}
      </ol>
      {hasEditors && editor && (
        <div className="prediction-matches__footer">
          {includesZero && <p>{t('predictionStage.includesZero')}</p>}
          <button
            type="button"
            className="ui-button-outline"
            disabled={!pending.length || editor.busy !== null}
            onClick={() => editor.onSave()}
          >
            {editor.busy === 'all' ? t('common.saving') : t('predictionStage.saveAll')}
          </button>
        </div>
      )}
    </div>
  )
}
