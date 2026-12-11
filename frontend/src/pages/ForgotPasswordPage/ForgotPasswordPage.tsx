import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { confirmPasswordReset, requestResetCode, verifyResetCode } from '../../api/auth.ts'
import { ApiError } from '../../api/client.ts'
import { useCurrentUser } from '../../auth/currentUser.ts'
import { emailError, passwordErrors } from '../../auth/validation.ts'
import AuthField from '../../components/AuthField/AuthField.tsx'
import BrandLogo from '../../components/BrandLogo/BrandLogo.tsx'
import { LockIcon, MailIcon } from '../../components/Icons/Icons.tsx'
import '../../styles/auth.css'
import './ForgotPasswordPage.css'

const titles = { email: 'Восстановление пароля', code: 'Введите код из письма', password: 'Установите новый пароль' }
const actions = { email: 'Получить код', code: 'Подтвердить код', password: 'Сменить пароль' }

export default function ForgotPasswordPage() {
  const navigate = useNavigate()
  const { signOut } = useCurrentUser()
  const [step, setStep] = useState<keyof typeof titles>('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [token, setToken] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [remaining, setRemaining] = useState(0)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const active = useRef(true)
  const resendAt = useRef(0)
  const previousEmail = useRef('')
  const firstField = useRef<HTMLInputElement>(null)

  useEffect(() => {
    active.current = true
    return () => { active.current = false }
  }, [])
  useEffect(() => {
    firstField.current?.focus()
    if (step !== 'code') return
    const timer = window.setInterval(() => {
      setRemaining(Math.max(0, Math.ceil((resendAt.current - Date.now()) / 1000)))
    }, 500)
    return () => window.clearInterval(timer)
  }, [step])

  async function submit(event?: FormEvent, resend = false) {
    event?.preventDefault()
    if (pending.current) return
    const address = email.trim()
    setError('')
    pending.current = true
    setBusy(true)
    try {
      if (step === 'email' || resend) {
        const invalid = emailError(address)
        if (invalid) { setError(invalid); return }
        if (previousEmail.current !== address || Date.now() >= resendAt.current) {
          await requestResetCode(address)
          if (!active.current) return
          previousEmail.current = address
          resendAt.current = Date.now() + 60_000
        }
        setEmail(address)
        setRemaining(Math.max(0, Math.ceil((resendAt.current - Date.now()) / 1000)))
        setCode('')
        setStep('code')
      } else if (step === 'code') {
        if (code.length !== 6) { setError('Введите все 6 цифр кода'); return }
        const result = await verifyResetCode(address, code)
        if (!active.current) return
        setToken(result.reset_token_hash)
        setCode('')
        setStep('password')
      } else {
        const errors = passwordErrors(password, confirmation)
        const invalid = errors.password ?? errors.confirmPassword
        if (invalid) { setError(invalid); return }
        await confirmPasswordReset(token, password, confirmation)
        if (!active.current) return
        await signOut()
        if (active.current) navigate('/login', { replace: true, state: { passwordReset: true } })
      }
    } catch (err) {
      if (!active.current) return
      const reason = err instanceof ApiError ? err.code : ''
      if (reason === 'INVALID_RESET_CODE') {
        setError('Код неверен или больше не действует. Проверьте код или запросите новый.')
        setCode('')
        firstField.current?.focus()
      } else if (reason === 'INVALID_RESET_TOKEN') {
        setToken('')
        setPassword('')
        setConfirmation('')
        previousEmail.current = ''
        setStep('email')
        setError('Время восстановления истекло. Запросите новый код.')
      } else if (reason === 'TOO_MANY_REQUESTS') {
        setError('Слишком много запросов. Попробуйте через минуту.')
      } else {
        setError('Не удалось выполнить запрос. Попробуйте ещё раз.')
      }
    } finally {
      pending.current = false
      if (active.current) setBusy(false)
    }
  }

  return (
    <section className="page auth-page">
      <div className="auth-card">
        <BrandLogo size="sm" />
        <h1>{titles[step]}</h1>
        {step === 'code' && <p className="auth-subtitle">{email}</p>}
        <form className="auth-form" onSubmit={submit} noValidate>
          {step === 'email' && (
            <AuthField ref={firstField} name="email" label="Email" icon={<MailIcon />} type="email"
              autoComplete="email" maxLength={255} value={email} disabled={busy}
              onChange={(event) => { setEmail(event.target.value); setError('') }} />
          )}
          {step === 'code' && (
            <div className="reset-code">
              <label htmlFor="reset-code" className="visually-hidden">Шестизначный код из письма</label>
              <input id="reset-code" ref={firstField} type="text" inputMode="numeric" autoComplete="one-time-code"
                value={code} readOnly={busy} onChange={(event) => {
                  setCode(event.target.value.replace(/[^0-9]/g, '').slice(0, 6))
                  setError('')
                }} />
              {Array.from({ length: 6 }, (_, index) => (
                <span key={index} aria-hidden="true" className={index === Math.min(code.length, 5) ? 'current' : ''}>
                  {code[index]}
                </span>
              ))}
            </div>
          )}
          {step === 'password' && (
            <>
              <AuthField ref={firstField} name="password" type="password" label="Новый пароль" icon={<LockIcon />}
                autoComplete="new-password" value={password} disabled={busy}
                onChange={(event) => { setPassword(event.target.value); setError('') }} />
              <AuthField name="confirmation" type="password" label="Подтвердите пароль" icon={<LockIcon />}
                autoComplete="new-password" value={confirmation} disabled={busy}
                onChange={(event) => { setConfirmation(event.target.value); setError('') }} />
            </>
          )}
          {error && <div role="alert" className="auth-alert">{error}</div>}
          <button className="auth-submit" type="submit" disabled={busy} aria-busy={busy}>
            {busy && <span className="auth-spinner" aria-hidden="true" />}
            {actions[step]}
          </button>
          {step === 'code' && (
            <div className="reset-actions">
              <button type="button" disabled={busy || remaining > 0} onClick={() => void submit(undefined, true)}>
                Отправить код повторно{remaining > 0 && ` (${remaining} с)`}
              </button>
              <button type="button" disabled={busy} onClick={() => { setStep('email'); setError(''); setCode('') }}>
                Изменить email
              </button>
            </div>
          )}
        </form>
        <p className="auth-switch"><Link to="/login">Вернуться ко входу</Link></p>
      </div>
    </section>
  )
}
