import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import BrandLogo from '../../components/BrandLogo/BrandLogo.tsx'
import PasswordResetForm from '../../components/PasswordResetForm/PasswordResetForm.tsx'

export default function ForgotPasswordPage() {
  const { t } = useTranslation()
  return (
    <section className="page auth-page">
      <div className="auth-card">
        <BrandLogo size="sm" />
        <PasswordResetForm />
        <p className="auth-switch"><Link to="/login">{t('auth.back')}</Link></p>
      </div>
    </section>
  )
}
