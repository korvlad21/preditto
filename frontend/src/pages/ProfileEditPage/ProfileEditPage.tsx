import type { ParseKeys } from 'i18next'
import { useTranslation } from 'react-i18next'
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { ApiError } from '../../api/client.ts'
import { useCurrentUser } from '../../auth/currentUser.ts'
import { emailError } from '../../auth/validation.ts'
import AvatarUpload from '../../components/AvatarUpload/AvatarUpload.tsx'
import FavoriteTeamButton from '../../components/FavoriteTeamButton/FavoriteTeamButton.tsx'
import TeamPickerModal from '../../components/TeamPickerModal/TeamPickerModal.tsx'
import type { Team } from '../../types/team.ts'
import type { User } from '../../types/user.ts'
import '../../styles/auth.css'
import './ProfileEditPage.css'

type Field = 'firstName' | 'lastName' | 'email'
type FormValues = Record<Field, string>
type FieldErrors = Partial<Record<Field, ParseKeys>>
type TeamSummary = Pick<Team, 'id' | 'name' | 'logo_url'>

const FIELD_ORDER: Field[] = ['firstName', 'lastName', 'email']

const FIELDS: Record<Field, { label: ParseKeys; type: string; autoComplete: string; maxLength: number }> = {
  firstName: { label: 'profile.firstName', type: 'text', autoComplete: 'given-name', maxLength: 100 },
  lastName: { label: 'profile.lastName', type: 'text', autoComplete: 'family-name', maxLength: 100 },
  email: { label: 'auth.email', type: 'email', autoComplete: 'email', maxLength: 255 },
}

function validate(values: FormValues): FieldErrors {
  const errors: FieldErrors = {}
  const invalidEmail = emailError(values.email)
  if (invalidEmail) errors.email = invalidEmail
  for (const name of FIELD_ORDER) {
    if (values[name].includes('\0')) errors[name] = 'validation.invalidCharacter'
    else if ([...values[name]].length > FIELDS[name].maxLength) {
      errors[name] = 'validation.maxLength'
    }
  }
  return errors
}

function ProfileEditForm({ user }: { user: User }) {
  const { t } = useTranslation()
  const { reload: reloadUser, saveProfile } = useCurrentUser()
  const navigate = useNavigate()
  const initialValues: FormValues = {
    firstName: user.firstName ?? '',
    lastName: user.lastName ?? '',
    email: user.email,
  }
  const [values, setValues] = useState(initialValues)
  const [errors, setErrors] = useState<FieldErrors>({})
  // undefined: unchanged; null: removed; File: replaced.
  const [avatar, setAvatar] = useState<File | null | undefined>(undefined)
  const [checkingAvatar, setCheckingAvatar] = useState(false)
  const [team, setTeam] = useState<TeamSummary | null>(
    user.favoriteTeam
      ? { id: user.favoriteTeam.id, name: user.favoriteTeam.name, logo_url: user.favoriteTeam.logoUrl }
      : null,
  )
  const [isPickerOpen, setIsPickerOpen] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [notice, setNotice] = useState<ParseKeys | ''>('')
  const inputRefs = useRef<Partial<Record<Field, HTMLInputElement | null>>>({})

  const isDirty =
    FIELD_ORDER.some((name) => values[name] !== initialValues[name]) ||
    team?.id !== user.favoriteTeam?.id ||
    avatar !== undefined

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const name = event.target.name as Field
    setValues((previous) => ({ ...previous, [name]: event.target.value }))
    setErrors((previous) => ({ ...previous, [name]: undefined }))
    setNotice('')
  }

  const chooseTeam = (next: TeamSummary | null) => {
    setTeam(next)
    setNotice('')
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isSubmitting || checkingAvatar || !isDirty) return
    const form = event.currentTarget

    const nextErrors = validate(values)
    setErrors(nextErrors)
    const firstInvalid = FIELD_ORDER.find((name) => nextErrors[name])
    if (firstInvalid) {
      inputRefs.current[firstInvalid]?.focus()
      return
    }

    setIsSubmitting(true)
    setNotice('')
    try {
      await saveProfile({
        firstName: values.firstName,
        lastName: values.lastName,
        email: values.email.trim(),
        favoriteTeamId: team?.id ?? null,
        avatar,
      })
    } catch (error) {
      setIsSubmitting(false)
      const code = error instanceof ApiError ? error.code : ''
      if (error instanceof ApiError && error.status === 401) {
        reloadUser()
      } else if (code === 'EMAIL_ALREADY_EXISTS') {
        setErrors({ email: 'errors.emailTaken' })
        requestAnimationFrame(() => inputRefs.current.email?.focus())
      } else if (code === 'FAVORITE_TEAM_NOT_FOUND') {
        setNotice('errors.profileTeam')
      } else if (code === 'FORBIDDEN') {
        setNotice('errors.ownerOnly')
      } else if (code === 'USER_NOT_FOUND') {
        setNotice('errors.profileMissing')
      } else if (error instanceof ApiError && error.status === 413) {
        setNotice('errors.uploadSize')
      } else if (code === 'INVALID_REQUEST') {
        setNotice(avatar ? 'errors.profileImage' : 'errors.profileInvalid')
      } else {
        setNotice('errors.profileSave')
      }
      return
    }
    if (form.isConnected) navigate('/profile', { replace: true })
  }

  return (
    <>
      <form className="profile-edit__form" onSubmit={handleSubmit} noValidate>
        <div className="profile-edit__avatar" inert={isSubmitting}>
          <span className="profile-edit__label" aria-hidden="true">
            {t('profile.avatar')}
          </span>
          <AvatarUpload
            mode="profile"
            initialUrl={user.avatarUrl}
            onChecking={setCheckingAvatar}
            onChange={(file) => {
              setAvatar(file === null && !user.avatarUrl ? undefined : file)
              setNotice('')
            }}
          />
        </div>

        <div className="profile-edit__fields">
          {FIELD_ORDER.map((name) => {
            const config = FIELDS[name]
            const errorId = `${name}-error`
            return (
              <div className="profile-edit__field" key={name}>
                <label htmlFor={name} className="profile-edit__label">
                  {t(config.label)}
                </label>
                <input
                  ref={(element) => {
                    inputRefs.current[name] = element
                  }}
                  id={name}
                  name={name}
                  type={config.type}
                  className="auth-input"
                  autoComplete={config.autoComplete}
                  maxLength={config.maxLength}
                  required={name === 'email'}
                  disabled={isSubmitting}
                  value={values[name]}
                  aria-invalid={errors[name] ? true : undefined}
                  aria-describedby={errors[name] ? errorId : undefined}
                  onChange={handleChange}
                />
                {errors[name] && (
                  <p className="form-error" id={errorId}>
                    {t(errors[name], { limit: config.maxLength })}
                  </p>
                )}
              </div>
            )
          })}

          <div className="profile-edit__field">
            <label htmlFor="login" className="profile-edit__label">
              {t('auth.username')}
            </label>
            <input
              id="login"
              className="auth-input"
              value={user.login}
              readOnly
              aria-describedby="login-hint"
            />
            <p className="profile-edit__hint" id="login-hint">
              {t('profile.usernameHint')}
            </p>
          </div>

          <div className="profile-edit__field profile-edit__field--wide">
            <span className="profile-edit__label">{t('profile.favorite')}</span>
            <div className="profile-edit__team" inert={isSubmitting}>
              <FavoriteTeamButton team={team} onClick={() => setIsPickerOpen(true)} />
              {team && (
                <button type="button" className="profile-edit__clear" onClick={() => chooseTeam(null)}>
                  {t('common.remove')}
                </button>
              )}
            </div>
          </div>
        </div>

        {notice && (
          <div className="ui-alert profile-edit__notice" role="alert">
            {t(notice)}
          </div>
        )}

        <div className="profile-edit__actions">
          <Link to="/profile" className="ui-button-outline profile-edit__cancel" inert={isSubmitting}>
            {t('common.cancel')}
          </Link>
          <button
            type="submit"
            className="profile-edit__save"
            disabled={!isDirty || isSubmitting || checkingAvatar}
            aria-busy={isSubmitting || undefined}
          >
            {isSubmitting && <span className="ui-spinner" aria-hidden="true" />}
            {isSubmitting ? t('common.saving') : t('common.save')}
          </button>
        </div>
      </form>

      <TeamPickerModal
        open={isPickerOpen}
        selectedTeamId={team?.id ?? null}
        onSelect={(selected) => chooseTeam(selected)}
        onClose={() => setIsPickerOpen(false)}
      />
    </>
  )
}

function ProfileEditPage() {
  const { t } = useTranslation()
  const { state, reload } = useCurrentUser()

  return (
    <section
      className="profile-edit ui-panel auth-theme"
      aria-labelledby="profile-edit-title"
      aria-busy={state.status === 'loading'}
    >
      <div className="ui-section-head">
        <h1 id="profile-edit-title">{t('profile.editTitle')}</h1>
      </div>

      {/* Keyed by user so the form re-initializes if another user signs in. */}
      {state.status === 'ready' && <ProfileEditForm key={state.user.id} user={state.user} />}
      {state.status === 'loading' && <p className="profile-edit__status">{t('profile.loading')}</p>}
      {state.status === 'error' && (
        <div className="ui-alert" role="alert">
          {t('errors.profileLoad')}
          <button type="button" className="ui-button-outline" onClick={reload}>
            {t('common.retry')}
          </button>
        </div>
      )}
    </section>
  )
}

export default ProfileEditPage
