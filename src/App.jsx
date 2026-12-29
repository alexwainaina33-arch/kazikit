import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import { AuthProvider, useAuth } from './context/AuthContext'
import Landing      from './pages/Landing'
import Login        from './pages/Login'
import Signup       from './pages/Signup'
import Dashboard    from './pages/Dashboard'
import CVBuilder    from './pages/CVBuilder'
import Applications from './pages/Applications'
import Documents from './pages/Documents'
import InterviewPrep from './pages/InterviewPrep'
import JobSearchPlanner from './pages/JobSearchPlanner'
import JobBoard from './pages/JobBoard'
import CareerAnalysis from './pages/CareerAnalysis'
import CareerDevelopment from './pages/CareerDevelopment'
import ProfessionalContacts from './pages/ProfessionalContacts'
import CoverLetter  from './pages/CoverLetter'
import Upgrade      from './pages/Upgrade'
import Layout       from './components/Layout'

function AuthLoading() {
  return (
    <div role="status" aria-live="polite" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: 'var(--text2)', fontSize: 14 }}>
      Checking your KaziKit session…
    </div>
  )
}

function Private({ children }) {
  const { user, sessionLoading } = useAuth()
  if (sessionLoading) return <AuthLoading />
  return user ? children : <Navigate to="/login" replace />
}
function Public({ children }) {
  const { user, loading } = useAuth()
  if (loading) return <AuthLoading />
  return !user ? children : <Navigate to="/dashboard" replace />
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Toaster
          position="top-center"
          toastOptions={{
            style: {
              fontFamily: 'Instrument Sans, sans-serif',
              fontSize: 14,
              background: '#072A24',
              color: '#FAFAF8',
              border: '1px solid rgba(227,180,98,0.35)',
              borderRadius: '12px',
            },
            success: { iconTheme: { primary: '#C8963E', secondary: '#FAFAF8' } },
            error:   { iconTheme: { primary: '#B83232', secondary: '#F5F0E6' } },
          }}
        />
        <Routes>
          <Route path="/"             element={<Public><Landing /></Public>} />
          <Route path="/login"        element={<Public><Login /></Public>} />
          <Route path="/signup"       element={<Public><Signup /></Public>} />
          <Route path="/dashboard"    element={<Private><Layout><Dashboard /></Layout></Private>} />
          <Route path="/cv"           element={<Private><Layout><CVBuilder /></Layout></Private>} />
          <Route path="/cover-letter" element={<Private><Layout><CoverLetter /></Layout></Private>} />
          <Route path="/applications" element={<Private><Layout><Applications /></Layout></Private>} />
          <Route path="/documents" element={<Private><Layout><Documents /></Layout></Private>} />
          <Route path="/job-search-plan" element={<Private><Layout><JobSearchPlanner /></Layout></Private>} />
          <Route path="/jobs" element={<Private><Layout><JobBoard /></Layout></Private>} />
          <Route path="/career-analysis" element={<Private><Layout><CareerAnalysis /></Layout></Private>} />
          <Route path="/career-development" element={<Private><Layout><CareerDevelopment /></Layout></Private>} />
          <Route path="/network" element={<Private><Layout><ProfessionalContacts /></Layout></Private>} />
          <Route path="/interview"    element={<Private><Layout><InterviewPrep /></Layout></Private>} />
          <Route path="/upgrade"      element={<Private><Layout><Upgrade /></Layout></Private>} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}