import { useState } from 'react'
import { useTranslation } from 'react-i18next'

// Both scores are nonnegative SMALLINTs in the prediction contract.
const MAX_SCORE = 32767

interface ScoreInputProps {
  team: string
  value: number
  onChange: (value: number) => void
  disabled: boolean
}

export default function ScoreInput({ team, value: score, onChange, disabled }: ScoreInputProps) {
  const { t } = useTranslation()
  const [empty, setEmpty] = useState(false)

  function change(text: string) {
    if (!/^\d*$/.test(text) || Number(text) > MAX_SCORE) return
    setEmpty(text === '')
    onChange(Number(text))
  }

  return (
    <div className="score-input">
      <button
        type="button"
        aria-label={t('predictionStage.decrease', { team })}
        disabled={disabled || score === 0}
        onClick={() => onChange(score - 1)}
      >
        −
      </button>
      <input
        type="text"
        inputMode="numeric"
        className={score > 999 ? 'score-input__long' : undefined}
        aria-label={t('predictionStage.goals', { team })}
        value={empty ? '' : score}
        disabled={disabled}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => change(event.currentTarget.value)}
        onBlur={() => setEmpty(false)}
      />
      <button
        type="button"
        aria-label={t('predictionStage.increase', { team })}
        disabled={disabled || score === MAX_SCORE}
        onClick={() => onChange(score + 1)}
      >
        +
      </button>
    </div>
  )
}
