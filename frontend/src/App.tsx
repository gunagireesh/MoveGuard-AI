import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'
import AppLayout from './components/layout/AppLayout'
import Dashboard from './pages/Dashboard'
import MovementAnalysis from './pages/MovementAnalysis'
import Results from './pages/Results'
import About from './pages/About'
import NotFound from './pages/NotFound'
import Assistant from './pages/Assistant'
import Safety from './pages/Safety'
import EmergencyProvider from './components/emergency/EmergencyProvider'

// The camera page pulls in MediaPipe, so it is loaded only when opened.
const CameraAssessment = lazy(() => import('./pages/CameraAssessment'))

export default function App() {
  return (
    <EmergencyProvider>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="analysis" element={<MovementAnalysis />} />
          <Route
            path="camera"
            element={
              <Suspense fallback={<p className="body-text">Loading camera tools…</p>}>
                <CameraAssessment />
              </Suspense>
            }
          />
          <Route path="assistant" element={<Assistant />} />
          <Route path="results" element={<Results />} />
          <Route path="safety" element={<Safety />} />
          <Route path="about" element={<About />} />
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </EmergencyProvider>
  )
}
