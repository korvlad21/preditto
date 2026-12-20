import type { ParseKeys } from 'i18next'

export function emailError(value: string): ParseKeys | undefined {
  const email = value.trim()
  if (!email) return 'validation.emailRequired'
  if (email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'validation.emailInvalid'
}

export function passwordErrors(password: string, confirmation: string) {
  const errors: { password?: ParseKeys; confirmPassword?: ParseKeys } = {}
  if (!password) errors.password = 'validation.passwordRequired'
  else if ([...password].length < 8) errors.password = 'validation.tooShort'
  else if (new TextEncoder().encode(password).length > 72) errors.password = 'validation.tooLong'
  if (!confirmation) errors.confirmPassword = 'auth.repeat'
  else if (confirmation !== password) errors.confirmPassword = 'validation.mismatch'
  return errors
}
