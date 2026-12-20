import { useTranslation } from 'react-i18next'
import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { useCurrentUser } from '../../auth/currentUser.ts'
import PasswordResetForm from '../../components/PasswordResetForm/PasswordResetForm.tsx'
import './ChangePasswordPage.css'

export default function ChangePasswordPage() {
  const { t } = useTranslation()
  const { state } = useCurrentUser()
  const location = useLocation()
  const navigate = useNavigate()

  if (state.status === 'loading') return <p role="status">{t('profile.loading')}</p>
  if (state.status !== 'ready' || location.state?.userId !== state.user.id) {
    return <Navigate to="/profile" replace />
  }

  return (
    <section className="change-password ui-panel auth-theme">
      <div className="ui-section-head"><h1>{t('reset.changeTitle')}</h1></div>
      <PasswordResetForm
        key={state.user.email}
        profileEmail={state.user.email}
        resendAvailableAt={location.state.resendAvailableAt}
        onCodeRequested={(resendAvailableAt) => navigate('.', {
          replace: true, state: { userId: state.user.id, resendAvailableAt },
        })}
      />
      <p className="auth-switch"><Link to="/profile">{t('reset.back')}</Link></p>
    </section>
  )
}
