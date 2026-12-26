import { useEffect, useState } from 'react'

// Visible countdowns share one clock. Re-read wall time after a background tab wakes up.
const subscribers = new Set<(now: number) => void>()
let timer: number | undefined

function tick() {
  const now = Date.now()
  subscribers.forEach((update) => update(now))
}

export function useClockUntil(deadline: number) {
  const [now, setNow] = useState(Date.now)
  const running = deadline > now

  useEffect(() => {
    if (!running) return
    subscribers.add(setNow)
    if (timer === undefined) {
      timer = window.setInterval(tick, 1000)
      document.addEventListener('visibilitychange', tick)
    }
    return () => {
      subscribers.delete(setNow)
      if (!subscribers.size) {
        window.clearInterval(timer)
        timer = undefined
        document.removeEventListener('visibilitychange', tick)
      }
    }
  }, [running])

  return now
}
