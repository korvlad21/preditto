import { useTranslation } from 'react-i18next'
import { useState, type ComponentProps, type ReactNode } from 'react'
import { EyeIcon, EyeOffIcon } from '../Icons/Icons.tsx'

type Props = ComponentProps<'input'> & { name: string; label: string; icon: ReactNode; error?: string }

export default function AuthField({ name, label, icon, error, type = 'text', ...props }: Props) {
  const { t } = useTranslation()
  const [visible, setVisible] = useState(false)
  return (
    <div className="auth-field">
      <label htmlFor={name} className="visually-hidden">{label}</label>
      <div className="auth-field__control">
        <span className="auth-field__icon" aria-hidden="true">{icon}</span>
        <input {...props} required id={name} name={name} placeholder={label}
          type={type === 'password' && visible ? 'text' : type}
          aria-invalid={error ? true : undefined} aria-describedby={error ? name + '-error' : undefined} />
        {type === 'password' && (
          <button type="button" className="auth-field__toggle" aria-controls={name}
            aria-label={visible ? t('auth.hidePassword') : t('auth.showPassword')} aria-pressed={visible}
            onClick={() => setVisible(!visible)}>
            {visible ? <EyeIcon /> : <EyeOffIcon />}
          </button>
        )}
      </div>
      {error && <p className="form-error" id={name + '-error'}>{error}</p>}
    </div>
  )
}
