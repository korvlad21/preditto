import { useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { register } from '../../api/auth.ts'
import { ApiError } from '../../api/client.ts'
import AuthField from '../../components/AuthField/AuthField.tsx'
import { emailError, passwordErrors } from '../../auth/validation.ts'
import AvatarUpload from '../../components/AvatarUpload/AvatarUpload.tsx'
import BrandLogo from '../../components/BrandLogo/BrandLogo.tsx'
import FavoriteTeamButton from '../../components/FavoriteTeamButton/FavoriteTeamButton.tsx'
import {
  ArrowRightIcon,
  LockIcon,
  MailIcon,
  UserIcon,
} from '../../components/Icons/Icons.tsx'
import TeamPickerModal from '../../components/TeamPickerModal/TeamPickerModal.tsx'
import type { Team } from '../../types/team.ts'
import '../../styles/auth.css'
import './RegisterPage.css'

type Field = 'login' | 'lastName' | 'firstName' | 'email' | 'password' | 'confirmPassword'
type FormValues = Record<Field, string>
type FieldErrors = Partial<Record<Field, string>>

// Order defines both rendering and focus after a failed submit.
const FIELD_ORDER: Field[] = ['login', 'lastName', 'firstName', 'email', 'password', 'confirmPassword']

// Temporary dev-only prefill; a fresh username/email so the real API would accept it.
const initialValues: FormValues = import.meta.env.DEV
  ? {
      login: 'new_user',
      lastName: 'Иванов',
      firstName: 'Иван',
      email: 'new.user@example.com',
      password: '12345678',
      confirmPassword: '12345678',
    }
  : { login: '', lastName: '', firstName: '', email: '', password: '', confirmPassword: '' }

// Limits mirror backend RegisterRequest (dto/auth/request.go).
const USERNAME_PATTERN = /^[a-zA-Z0-9_.-]{3,50}$/

function validate(values: FormValues): FieldErrors {
  const errors: FieldErrors = {}

  if (values.login === '') {
    errors.login = 'Введите логин'
  } else if (!USERNAME_PATTERN.test(values.login)) {
    errors.login = 'Логин: 3–50 символов, латиница, цифры, . _ -'
  }

  if (values.lastName.trim() === '') {
    errors.lastName = 'Введите фамилию'
  } else if (values.lastName.length > 100) {
    errors.lastName = 'Не более 100 символов'
  }

  if (values.firstName.trim() === '') {
    errors.firstName = 'Введите имя'
  } else if (values.firstName.length > 100) {
    errors.firstName = 'Не более 100 символов'
  }

  const invalidEmail = emailError(values.email)
  if (invalidEmail) errors.email = invalidEmail
  return { ...errors, ...passwordErrors(values.password, values.confirmPassword) }
}

type FieldConfig = {
  label: string
  icon: ReactNode
  type?: string
  autoComplete: string
  maxLength?: number
}

const FIELDS: Record<Field, FieldConfig> = {
  login: { label: 'Логин', icon: <UserIcon />, autoComplete: 'username', maxLength: 50 },
  lastName: { label: 'Фамилия', icon: <UserIcon />, autoComplete: 'family-name', maxLength: 100 },
  firstName: { label: 'Имя', icon: <UserIcon />, autoComplete: 'given-name', maxLength: 100 },
  email: { label: 'Email почта', icon: <MailIcon />, type: 'email', autoComplete: 'email', maxLength: 255 },
  password: { label: 'Пароль', icon: <LockIcon />, autoComplete: 'new-password', maxLength: 72 },
  confirmPassword: { label: 'Повторите пароль', icon: <LockIcon />, autoComplete: 'new-password', maxLength: 72 },
}

function RegisterPage() {
  const [values, setValues] = useState(initialValues)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [serverError, setServerError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [avatar, setAvatar] = useState<File | null>(null)
  const [team, setTeam] = useState<Team | null>(null)
  const [isPickerOpen, setIsPickerOpen] = useState(false)
  const inputRefs = useRef<Partial<Record<Field, HTMLInputElement | null>>>({})
  const [formKey, setFormKey] = useState(0)

  const focusFirstError = (fieldErrors: FieldErrors) => {
    const field = FIELD_ORDER.find((name) => fieldErrors[name])
    if (field) inputRefs.current[field]?.focus()
  }

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const name = event.target.name as Field
    setValues((prev) => ({ ...prev, [name]: event.target.value }))
    setErrors((prev) => ({ ...prev, [name]: undefined }))
    setServerError('')
    setSuccessMessage('')
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isSubmitting) return

    const nextErrors = validate(values)
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) {
      focusFirstError(nextErrors)
      return
    }

    setIsSubmitting(true)
    setSuccessMessage('')
    try {
      // An admin registers the account; its returned tokens are not stored.
      await register({ ...values, favoriteTeamId: team?.id ?? null, avatar })
    } catch (error) {
      setIsSubmitting(false)
      const code = error instanceof ApiError ? error.code : ''
      if (code === 'USERNAME_ALREADY_EXISTS' || code === 'EMAIL_ALREADY_EXISTS') {
        const conflict: FieldErrors =
          code === 'USERNAME_ALREADY_EXISTS'
            ? { login: 'Этот логин уже занят' }
            : { email: 'Этот email уже зарегистрирован' }
        setErrors(conflict)
        focusFirstError(conflict)
      } else if (code === 'FAVORITE_TEAM_NOT_FOUND') {
        setTeam(null)
        setServerError('Выбранная команда не найдена, выберите другую')
      } else if (code === 'INVALID_REQUEST') {
        setServerError('Проверьте введённые данные')
      } else if (code === 'FORBIDDEN') {
        setServerError('Регистрировать пользователей может только администратор')
      } else if (code === 'UNAUTHORIZED') {
        setServerError('Сессия истекла. Войдите снова')
      } else {
        setServerError('Не удалось зарегистрировать пользователя. Попробуйте ещё раз')
      }
      return
    }
    // Ready for the next account: clear the form, team and avatar.
    setSuccessMessage(`Пользователь ${values.login} зарегистрирован`)
    setValues({ login: '', lastName: '', firstName: '', email: '', password: '', confirmPassword: '' })
    setTeam(null)
    setAvatar(null)
    setFormKey((key) => key + 1)
    setIsSubmitting(false)
  }

  return (
    <section
      className={isPickerOpen ? 'page auth-page auth-page--picker-open' : 'page auth-page'}
    >
      <div className="auth-card auth-card--register">
        <BrandLogo size="sm" />
        <h1>Регистрация</h1>
        <p className="auth-subtitle">Создание аккаунта нового участника</p>

        <div className="register-extras">
          <AvatarUpload key={formKey} onChange={setAvatar} />
          <FavoriteTeamButton team={team} onClick={() => setIsPickerOpen(true)} />
        </div>

        <form className="auth-form auth-form--compact" onSubmit={handleSubmit} noValidate>
          {FIELD_ORDER.map((name) => {
            const config = FIELDS[name]
            const isPassword = name === 'password' || name === 'confirmPassword'
            return (
              <AuthField key={name} {...config} name={name} type={isPassword ? 'password' : config.type}
                ref={(element) => { inputRefs.current[name] = element }}
                value={values[name]} error={errors[name]} onChange={handleChange} />
            )
          })}

          {successMessage && (
            <div className="auth-alert auth-alert--success" role="status">
              {successMessage}
            </div>
          )}

          {serverError && (
            <div className="auth-alert" role="alert">
              {serverError}
            </div>
          )}

          <button
            type="submit"
            className="auth-submit"
            disabled={isSubmitting}
            aria-busy={isSubmitting}
          >
            {isSubmitting ? (
              <>
                <span className="auth-spinner" aria-hidden="true" />
                <span className="auth-loading-text">Регистрируем…</span>
              </>
            ) : (
              <>
                Зарегистрировать
                <ArrowRightIcon className="auth-submit__arrow" />
              </>
            )}
          </button>
        </form>

        <p className="auth-switch auth-switch--plain">
          <Link to="/">На главную</Link>
        </p>
      </div>

      <TeamPickerModal
        open={isPickerOpen}
        selectedTeamId={team?.id ?? null}
        onSelect={setTeam}
        onClose={() => setIsPickerOpen(false)}
        beside
      />
    </section>
  )
}

export default RegisterPage
