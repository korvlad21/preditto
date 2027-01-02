import { Navigate, Outlet, Route, Routes } from 'react-router'
import CurrentUserProvider from './auth/CurrentUserProvider.tsx'
import GuestOnly from './auth/GuestOnly.tsx'
import RequireAdmin from './auth/RequireAdmin.tsx'
import RequireAuth from './auth/RequireAuth.tsx'
import AppLayout from './components/AppLayout/AppLayout.tsx'
import LanguageSwitcher from './components/LanguageSwitcher/LanguageSwitcher.tsx'
import ForgotPasswordPage from './pages/ForgotPasswordPage/ForgotPasswordPage.tsx'
import HomePage from './pages/HomePage/HomePage.tsx'
import LoginPage from './pages/LoginPage/LoginPage.tsx'
import PredictionMatchPage from './pages/PredictionMatchPage/PredictionMatchPage.tsx'
import PredictionsPage, { ViewPredictionsPage } from './pages/PredictionsPage/PredictionsPage.tsx'
import PredictionStagePage, { ViewPredictionStagePage } from './pages/PredictionStagePage/PredictionStagePage.tsx'
import ChangePasswordPage from './pages/ChangePasswordPage/ChangePasswordPage.tsx'
import ProfileEditPage from './pages/ProfileEditPage/ProfileEditPage.tsx'
import ProfilePage from './pages/ProfilePage/ProfilePage.tsx'
import RegisterPage from './pages/RegisterPage/RegisterPage.tsx'
import TournamentsPage from './pages/TournamentsPage/TournamentsPage.tsx'
import './App.css'

// Auth screens: full-screen background, no app header.
function AuthLayout() {
  return (
    <main className="app-main">
      <LanguageSwitcher />
      <Outlet />
    </main>
  )
}

function App() {
  return (
    <CurrentUserProvider>
      <Routes>
        <Route element={<AuthLayout />}>
          <Route element={<GuestOnly />}>
            <Route path="/login" element={<LoginPage />} />
          </Route>
          {/* Only admins register users. */}
          <Route element={<RequireAdmin />}>
            <Route path="/register" element={<RegisterPage />} />
          </Route>
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        </Route>

        <Route element={<AppLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route element={<RequireAuth />}>
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/profile/edit" element={<ProfileEditPage />} />
            <Route path="/profile/change-password" element={<ChangePasswordPage />} />
            <Route path="/tournaments" element={<TournamentsPage />} />
            <Route path="/predictions" element={<PredictionsPage />} />
            <Route path="/predictions/view" element={<ViewPredictionsPage />} />
            <Route path="/prediction/view" element={<Navigate to="/predictions/view" replace />} />
            <Route path="/prediction/stage/:stageId" element={<PredictionStagePage />} />
            <Route path="/prediction/view/stage/:stageId?" element={<ViewPredictionStagePage />} />
            <Route path="/prediction/view/match/:matchId?" element={<PredictionMatchPage />} />
          </Route>
        </Route>

        {/* Former home path. */}
        <Route path="/home" element={<Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </CurrentUserProvider>
  )
}

export default App
