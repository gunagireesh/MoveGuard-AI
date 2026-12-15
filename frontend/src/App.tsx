import { lazy, Suspense, useEffect, type ReactNode } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { ForRoles, RequireUser } from './components/account/Guard'
import EmergencyProvider from './components/emergency/EmergencyProvider'
import AppLayout from './components/layout/AppLayout'
import Button from './components/ui/Button'
import { usePerson } from './features/account/personStore'
import { useAuth } from './features/auth/authContext'
import AuthProvider from './features/auth/AuthProvider'
import { useProfile } from './features/profile/profileStore'
import { setObservationText } from './features/workouts/store'
import { label, translate, useT } from './i18n'
import Assist from './pages/Assist'
import { Forgot, Login, Register, Reset } from './pages/auth/AuthPages'
import CheckIn from './pages/CheckIn'
import Coach from './pages/Coach'
import Home from './pages/Home'
import { Library, LibraryItem } from './pages/library/Library'
import Onboarding from './pages/Onboarding'
import Plans from './pages/Plans'
import Details from './pages/profile/Details'
import Privacy from './pages/profile/Privacy'
import Profile from './pages/profile/Profile'
import SettingsPage from './pages/profile/SettingsPage'
import { Compare, Progress, WorkoutDetail } from './pages/progress/ProgressPages'
import Safety from './pages/Safety'
import ManualLog from './pages/workout/ManualLog'
import WorkoutPicker from './pages/workout/WorkoutPicker'
import ExercisePreview from './pages/workout/ExercisePreview'

// Loaded only when opened: the camera tools (MediaPipe) and the areas most people never see.
const WorkoutSession = lazy(() => import('./pages/workout/WorkoutSession'))
const About = lazy(() => import('./pages/About'))
const MovementAnalysis = lazy(() => import('./pages/MovementAnalysis'))
const CareTeam = lazy(() => import('./pages/care/CareTeam'))
const member = () => import('./pages/care/MemberPages')
const Overview = lazy(() => member().then((m) => ({ default: m.Overview })))
const Patients = lazy(() => member().then((m) => ({ default: m.Patients })))
const PatientRecord = lazy(() => member().then((m) => ({ default: m.PatientRecord })))
const SharedWorkout = lazy(() => member().then((m) => ({ default: m.SharedWorkout })))
const Activity = lazy(() => member().then((m) => ({ default: m.Activity })))
const Alerts = lazy(() => member().then((m) => ({ default: m.Alerts })))
const professional = () => import('./pages/care/Professional')
const Reports = lazy(() => professional().then((m) => ({ default: m.Reports })))
const PatientPlans = lazy(() => professional().then((m) => ({ default: m.PatientPlans })))
const Verification = lazy(() => professional().then((m) => ({ default: m.Verification })))
const Admin = lazy(() => professional().then((m) => ({ default: m.Admin })))

// The database keeps a readable English sentence next to each observation code.
setObservationText((code) => label((k, v) => translate('en', k, v), 'obs', code))

/** Language, text size and contrast apply to the whole page. */
function useAppearance() {
  const { language } = usePerson()
  const { largeText, highContrast } = useProfile().settings
  useEffect(() => {
    const h = document.documentElement
    h.lang = language
    h.toggleAttribute('data-large', largeText)
    h.toggleAttribute('data-contrast', highContrast)
  }, [language, largeText, highContrast])
}

function Start() {
  const { role } = usePerson()
  return role === 'admin' ? <Admin /> : role === 'patient' ? <Home /> : <Overview />
}
function NotFound() {
  const t = useT()
  return <div className="page page--narrow"><h1 className="h1">{t('c.notFound')}</h1><Button to="/">{t('c.back')}</Button></div>
}
/** The sign-in pages only exist when accounts are set up. */
function AuthOnly({ children }: { children: ReactNode }) {
  return useAuth().status === 'disabled' ? <Navigate to="/" replace /> : children
}
const team = (page: ReactNode) => <ForRoles roles={['caregiver', 'physiotherapist']}>{page}</ForRoles>
const physio = (page: ReactNode) => <ForRoles roles={['physiotherapist']}>{page}</ForRoles>

function Pages() {
  const t = useT()
  useAppearance()
  return (
    <Suspense fallback={<p className="splash" role="status">{t('c.loading')}</p>}>
      <Routes>
        <Route path="auth/login" element={<AuthOnly><Login /></AuthOnly>} />
        <Route path="auth/register" element={<AuthOnly><Register /></AuthOnly>} />
        <Route path="auth/forgot" element={<AuthOnly><Forgot /></AuthOnly>} />
        <Route path="auth/reset" element={<AuthOnly><Reset /></AuthOnly>} />
        <Route path="about" element={<main className="app-content"><About /></main>} />
        <Route path="analysis" element={<main className="app-content"><MovementAnalysis /></main>} />
        <Route element={<RequireUser onboarded={false} />}>
          <Route path="onboarding" element={<Onboarding />} />
        </Route>
        <Route element={<RequireUser />}>
          <Route element={<AppLayout />}>
            <Route index element={<Start />} />
            <Route path="workout" element={<WorkoutPicker />} />
            <Route path="workout/log" element={<ManualLog />} />
            <Route path="workout/:exercise/preview" element={<ExercisePreview />} />
            <Route path="workout/:exercise" element={<WorkoutSession />} />
            <Route path="coach" element={<Coach />} />
            <Route path="progress" element={<Progress />} />
            <Route path="progress/:id" element={<WorkoutDetail />} />
            <Route path="compare" element={<Compare />} />
            <Route path="library" element={<Library />} />
            <Route path="library/:id" element={<LibraryItem />} />
            <Route path="plans" element={<Plans />} />
            <Route path="checkin" element={<CheckIn />} />
            <Route path="assist" element={<Assist />} />
            <Route path="safety" element={<Safety />} />
            <Route path="profile" element={<Profile />} />
            <Route path="profile/details" element={<Details />} />
            <Route path="profile/settings" element={<SettingsPage />} />
            <Route path="profile/privacy" element={<Privacy />} />
            <Route path="care" element={<CareTeam />} />
            <Route path="verification" element={<ForRoles roles={['caregiver', 'physiotherapist']}><Verification /></ForRoles>} />
            <Route path="patients" element={team(<Patients />)} />
            <Route path="patients/:id" element={team(<PatientRecord />)} />
            <Route path="patients/:id/:workout" element={team(<SharedWorkout />)} />
            <Route path="activity" element={team(<Activity />)} />
            <Route path="alerts" element={team(<Alerts />)} />
            <Route path="reports" element={physio(<Reports />)} />
            <Route path="patient-plans" element={physio(<PatientPlans />)} />
            {/* Addresses from earlier versions */}
            <Route path="camera" element={<Navigate to="/workout/squat" replace />} />
            <Route path="assistant" element={<Navigate to="/coach" replace />} />
            <Route path="results" element={<Navigate to="/progress" replace />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <EmergencyProvider>
        <Pages />
      </EmergencyProvider>
    </AuthProvider>
  )
}
