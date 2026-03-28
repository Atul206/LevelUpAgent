import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { useEffect, useState } from 'react'
import Onboarding from './pages/Onboarding'
import Dashboard from './pages/Dashboard'
import ScenarioRunner from './pages/ScenarioRunner'
import FeedbackView from './pages/FeedbackView'
import Settings from './pages/Settings'
import History from './pages/History'
import CustomScenarios from './pages/CustomScenarios'

export default function App() {
  const [onboarded, setOnboarded] = useState<boolean | null>(null)

  useEffect(() => {
    fetch('/api/profile')
      .then(r => r.json())
      .then(p => setOnboarded(!!p.onboarded))
      .catch(() => setOnboarded(false))
  }, [])

  if (onboarded === null) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="text-gray-400 text-lg">Loading...</div>
      </div>
    )
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route
          path="/"
          element={onboarded ? <Navigate to="/dashboard" replace /> : <Navigate to="/onboarding" replace />}
        />
        <Route
          path="/onboarding"
          element={<Onboarding onComplete={() => setOnboarded(true)} />}
        />
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/scenario" element={<ScenarioRunner />} />
        <Route path="/feedback" element={<FeedbackView />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/history" element={<History />} />
        <Route path="/custom-scenarios" element={<CustomScenarios />} />
      </Routes>
    </BrowserRouter>
  )
}
