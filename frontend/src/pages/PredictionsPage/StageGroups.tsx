import { useId, useMemo, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { ChevronDownIcon } from '../../components/Icons/Icons.tsx'
import TournamentStageCard from '../../components/TournamentStageCard/TournamentStageCard.tsx'
import type { TournamentStageDto } from '../../types/tournament.ts'

const TABS = ['past', 'upcoming'] as const
type Tab = typeof TABS[number]
const PREVIEW_COUNT = 3

function StageGrid({ stages }: { stages: TournamentStageDto[] }) {
  const navigate = useNavigate()
  return (
    <div className="predictions-grid">
      {stages.map((stage) => (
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

function StagePanel({ id, selected, stages }: {
  id: string
  selected: boolean
  stages: TournamentStageDto[]
}) {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState(false)
  const remaining = stages.length - PREVIEW_COUNT

  // Keep the tab's expansion state, but unmount hidden cards and their countdowns.
  return (
    <div id={`${id}-panel`} role="tabpanel" aria-labelledby={id} hidden={!selected}>
      {selected && (
        <>
          <StageGrid stages={expanded ? stages : stages.slice(0, PREVIEW_COUNT)} />
          {!expanded && remaining > 0 && (
            <button type="button" className="predictions-more" onClick={() => setExpanded(true)}>
              {t('predictions.showMore', { remaining })}
              <ChevronDownIcon />
            </button>
          )}
        </>
      )}
    </div>
  )
}

export default function StageGroups({ stages }: { stages: TournamentStageDto[] }) {
  const { t, i18n } = useTranslation()
  const id = useId()
  const groups = useMemo(() => ({
    current: stages.filter((stage) => stage.status === 'active'),
    // The API orders stages by sequence number, then ID. Reverse only the filtered history.
    past: stages.filter((stage) => stage.status === 'finished' || stage.status === 'cancelled').reverse(),
    upcoming: stages.filter((stage) => stage.status === 'planned'),
  }), [stages])
  const [selected, setSelected] = useState<Tab>(groups.past.length ? 'past' : 'upcoming')

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>) {
    let next: Tab
    switch (event.key) {
      case 'Home': next = 'past'; break
      case 'End': next = 'upcoming'; break
      case 'ArrowLeft':
      case 'ArrowRight': next = selected === 'past' ? 'upcoming' : 'past'; break
      default: return
    }
    event.preventDefault()
    if (!groups[next].length) return
    setSelected(next)
    document.getElementById(`${id}-${next}`)?.focus()
  }

  return (
    <>
      {groups.current.length > 0 && (
        <section aria-labelledby={`${id}-current`}>
          <h2 id={`${id}-current`} className="predictions-page__current">{t('predictions.current')}</h2>
          <StageGrid stages={groups.current} />
        </section>
      )}
      {(groups.past.length > 0 || groups.upcoming.length > 0) && (
        <>
          <div className="predictions-tabs" role="tablist" aria-label={t('predictions.stageGroups')}>
            {TABS.map((tab) => (
              <button
                key={tab}
                id={`${id}-${tab}`}
                type="button"
                role="tab"
                aria-controls={`${id}-${tab}-panel`}
                aria-selected={selected === tab}
                tabIndex={selected === tab ? 0 : -1}
                disabled={!groups[tab].length}
                onClick={() => setSelected(tab)}
                onKeyDown={handleTabKey}
              >
                {t(`predictions.${tab}`)}
                <span>{groups[tab].length.toLocaleString(i18n.language)}</span>
              </button>
            ))}
          </div>
          {TABS.map((tab) => (
            <StagePanel key={tab} id={`${id}-${tab}`} selected={selected === tab} stages={groups[tab]} />
          ))}
        </>
      )}
    </>
  )
}
