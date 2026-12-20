import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { displayName, useCurrentUser } from '../../auth/currentUser.ts'
import UserAvatar from '../../components/UserAvatar/UserAvatar.tsx'
import './HomePage.css'

// The user comes from CurrentUserProvider; logout lives in the header's user menu.
function HomePage() {
  const { t } = useTranslation()
  const { state, reload } = useCurrentUser()

  return (
    <section className="page home-page">
      <div>{t('home.title')}</div>
      {state.status === 'guest' && (
        <Link to="/login" className="home-login-button">
          {t('auth.signIn')}
        </Link>
      )}
      {state.status === 'loading' && <p className="home-status">{t('profile.loading')}</p>}
      {state.status === 'ready' && (
        <>
          <UserAvatar src={state.user.avatarUrl} alt="" size={96} />
          <p className="home-status">
            {t('home.signedIn', {
              name: displayName(state.user),
              login: state.user.login,
              email: state.user.email,
            })}
          </p>
        </>
      )}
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

export default HomePage
