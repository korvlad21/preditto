export function formatDate(value: string | undefined, language: string) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString(language, { day: '2-digit', month: '2-digit', year: 'numeric' })
}

export function formatMoney(amount: number, currency: string | undefined, language: string) {
  if (!currency) return amount.toLocaleString(language)
  try {
    return amount.toLocaleString(language, { style: 'currency', currency })
  } catch {
    return `${amount.toLocaleString(language)} ${currency}`
  }
}

export function formatCountdown(seconds: number, language: string) {
  const days = Math.floor(seconds / 86400)
  const time = [Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60]
    .map((part) => String(part).padStart(2, '0'))
    .join(':')
  if (!days) return time
  const duration = days.toLocaleString(language, { style: 'unit', unit: 'day', unitDisplay: 'long' })
  return `${duration} ${time}`
}
