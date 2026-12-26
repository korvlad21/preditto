import type { ParseKeys } from 'i18next'
import { useTranslation } from 'react-i18next'
import { startTransition, useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { confirmPasswordReset, login, requestResetCode, verifyResetCode } from '../../api/auth.ts'
import { ApiError } from '../../api/client.ts'
import { isRememberedSession, replaceTokens } from '../../api/tokens.ts'
import { logout } from '../../api/session.ts'
import { useCurrentUser } from '../../auth/currentUser.ts'
import { emailError, passwordErrors } from '../../auth/validation.ts'
import { useToast } from '../Toast/useToast.ts'
import AuthField from '../AuthField/AuthField.tsx'
import { LockIcon, MailIcon } from '../Icons/Icons.tsx'
import '../../styles/auth.css'
import './PasswordResetForm.css'

const titles = { email: 'reset.title', code: 'reset.codeTitle', password: 'reset.passwordTitle' } as const
const actions = { email: 'reset.send', code: 'reset.verify', password: 'reset.change' } as const

type Props = {
  profileEmail?: string
  resendAvailableAt?: number
  onCodeRequested?: (resendAvailableAt: number) => void
}

export default function PasswordResetForm({ profileEmail, resendAvailableAt = 0, onCodeRequested }: Props) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const toast = useToast()
  const { reload } = useCurrentUser()
  const [step, setStep] = useState<keyof typeof titles>(profileEmail ? 'code' : 'email')
  const [email, setEmail] = useState(profileEmail ?? '')
  const [code, setCode] = useState('')
  const [token, setToken] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [remaining, setRemaining] = useState(() => Math.max(0, Math.ceil((resendAvailableAt - Date.now()) / 1000)))
  const [error, setError] = useState<ParseKeys | ''>('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const active = useRef(true)
  const resendAt = useRef(resendAvailableAt)
  const previousEmail = useRef(profileEmail ?? '')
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
          const nextResendAt = await requestResetCode(address)
          if (!active.current) return
          previousEmail.current = address
          resendAt.current = nextResendAt
          onCodeRequested?.(nextResendAt)
        }
        setEmail(address)
        setRemaining(Math.max(0, Math.ceil((resendAt.current - Date.now()) / 1000)))
        setCode('')
        setStep('code')
      } else if (step === 'code') {
        if (code.length !== 6) { setError('validation.code'); return }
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
        if (profileEmail) {
          try {
            const pair = await login({ login: profileEmail, password, remember: isRememberedSession() })
            if (!active.current) return
            replaceTokens(pair)
            toast.success('auth.changed', { duration: 5000 })
            navigate('/profile', { replace: true })
            return
          } catch {
            // The password change already committed. Continue to manual sign-in.
          }
        }
        await logout()
        // Commit the guest state and login notice together for the protected route.
        startTransition(() => {
          reload()
          if (active.current) {
            toast.success('auth.changed', { duration: 5000 })
            navigate('/login', { replace: true })
          }
        })
      }
    } catch (err) {
      if (!active.current) return
      const reason = err instanceof ApiError ? err.code : ''
      if (reason === 'INVALID_RESET_CODE') {
        setError('errors.code')
        setCode('')
        firstField.current?.focus()
      } else if (reason === 'INVALID_RESET_TOKEN') {
        setToken('')
        setPassword('')
        setConfirmation('')
        previousEmail.current = ''
        setStep(profileEmail ? 'code' : 'email')
        toast.warning('errors.resetExpired')
      } else if (reason === 'TOO_MANY_REQUESTS') {
        toast.warning('errors.rateLimit')
      } else {
        toast.error('errors.request')
      }
    } finally {
      pending.current = false
      if (active.current) setBusy(false)
    }
  }

  return (
    <>
      {profileEmail ? <h2>{t(titles[step])}</h2> : <h1>{t(titles[step])}</h1>}
      {step === 'code' && <p className="auth-subtitle">{profileEmail ? email.replace(/^(.).*@/, '$1***@') : email}</p>}
      <form className="auth-form" onSubmit={submit} noValidate>
        {step === 'email' && (
          <AuthField ref={firstField} name="email" label={t('auth.email')} icon={<MailIcon />} type="email"
            autoComplete="email" maxLength={255} value={email} disabled={busy}
            onChange={(event) => { setEmail(event.target.value); setError('') }} />
        )}
        {step === 'code' && (
          <div className="reset-code">
            <label htmlFor="reset-code" className="visually-hidden">{t('reset.codeLabel')}</label>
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
            <AuthField ref={firstField} name="password" type="password" label={t('reset.password')} icon={<LockIcon />}
              autoComplete="new-password" value={password} disabled={busy}
              onChange={(event) => { setPassword(event.target.value); setError('') }} />
            <AuthField name="confirmation" type="password" label={t('reset.confirm')} icon={<LockIcon />}
              autoComplete="new-password" value={confirmation} disabled={busy}
              onChange={(event) => { setConfirmation(event.target.value); setError('') }} />
          </>
        )}
        {error && <div role="alert" className="auth-alert">{t(error)}</div>}
        <button className="auth-submit" type="submit" disabled={busy} aria-busy={busy}>
          {busy && <span className="auth-spinner" aria-hidden="true" />}
          {t(actions[step])}
        </button>
        {step === 'code' && (
          <div className="reset-actions">
            <button type="button" disabled={busy || remaining > 0} onClick={() => void submit(undefined, true)}>
              {remaining > 0 ? t('reset.countdown', { seconds: remaining }) : t('reset.resend')}
            </button>
            {!profileEmail && (
              <button type="button" disabled={busy} onClick={() => { setStep('email'); setError(''); setCode('') }}>
                {t('reset.changeEmail')}
              </button>
            )}
          </div>
        )}
      </form>
    </>
  )
}
