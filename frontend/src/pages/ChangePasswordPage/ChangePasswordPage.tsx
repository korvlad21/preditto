import { Link, Navigate, useLocation, useNavigate } from 'react-router'
import { useCurrentUser } from '../../auth/currentUser.ts'
import PasswordResetForm from '../../components/PasswordResetForm/PasswordResetForm.tsx'
import './ChangePasswordPage.css'

export default function ChangePasswordPage() {
  const { state } = useCurrentUser()
  const location = useLocation()
  const navigate = useNavigate()

  if (state.status === 'loading') return <p role="status">Загружаем профиль…</p>
  if (state.status !== 'ready' || location.state?.userId !== state.user.id) {
    return <Navigate to="/profile" replace />
  }

  return (
    <section className="change-password ui-panel auth-theme">
      <div className="ui-section-head"><h1>Смена пароля</h1></div>
      <PasswordResetForm
        key={state.user.email}
        profileEmail={state.user.email}
        resendAvailableAt={location.state.resendAvailableAt}
        onCodeRequested={(resendAvailableAt) => navigate('.', {
          replace: true, state: { userId: state.user.id, resendAvailableAt },
        })}
      />
      <p className="auth-switch"><Link to="/profile">Назад в профиль</Link></p>
    </section>
  )
}
