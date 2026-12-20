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
