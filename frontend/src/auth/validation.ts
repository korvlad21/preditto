export function emailError(value: string): string | undefined {
  const email = value.trim()
  if (!email) return 'Введите email'
  if (email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Введите корректный email'
}

export function passwordErrors(password: string, confirmation: string) {
  const errors: { password?: string; confirmPassword?: string } = {}
  if (!password) errors.password = 'Введите пароль'
  else if ([...password].length < 8) errors.password = 'Минимум 8 символов'
  else if (new TextEncoder().encode(password).length > 72) errors.password = 'Пароль превышает 72 байта'
  if (!confirmation) errors.confirmPassword = 'Повторите пароль'
  else if (confirmation !== password) errors.confirmPassword = 'Пароли не совпадают'
  return errors
}
