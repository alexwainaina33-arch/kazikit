import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { useAuth } from '../context/AuthContext'

function Wrap({ children, title, sub }) {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg)', padding: 24 }}>
      <div style={{ width: '100%', maxWidth: 420 }}>
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <Link to="/" style={{ fontFamily: 'Fraunces, serif', fontSize: 26, fontWeight: 700, color: 'var(--green)', textDecoration: 'none' }}>
            Kazi<span style={{ color: 'var(--amber)' }}>Kit</span>
          </Link>
          <div style={{ fontSize: 10, color: 'var(--text2)', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', marginTop: 5 }}>A DoubleX product</div>
          <h1 style={{ fontSize: 24, marginTop: 20, marginBottom: 6 }}>{title}</h1>
          <p style={{ fontSize: 14, color: 'var(--text2)' }}>{sub}</p>
        </div>
        <div className="card">{children}</div>
      </div>
    </div>
  )
}

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [resetMode, setResetMode] = useState(false)
  const { login, requestPasswordReset, loading } = useAuth()
  const navigate = useNavigate()

  async function handle(e) {
    e.preventDefault()
    try {
      await login(email, password)
      navigate('/dashboard')
    } catch {
      toast.error('Wrong email or password')
    }
  }

  async function sendReset(e) {
    e.preventDefault()
    try {
      await requestPasswordReset(email)
      toast.success('If an account exists for that address, password reset instructions will be sent.')
      setResetMode(false)
    } catch (error) {
      toast.error(error.message === 'Enter a valid email address.' ? error.message : 'Could not send reset instructions. Try again later.')
    }
  }

  return (
    <Wrap title="Welcome back" sub="Log in to your KaziKit account">
      {resetMode ? (
        <form onSubmit={sendReset} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <strong style={{ fontSize: 15 }}>Reset your password</strong>
            <p style={{ fontSize: 13, color: 'var(--text2)', marginTop: 5 }}>Enter your account email. If it is registered, KaziKit will send password reset instructions.</p>
          </div>
          <div>
            <label htmlFor="login-email">Email address</label>
            <input id="login-email" name="email" autoComplete="email" className="input-field" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@gmail.com" required />
          </div>
          <button type="submit" className="btn-primary" style={{ width: '100%', justifyContent: 'center' }} disabled={loading}>
            {loading ? 'Sending…' : 'Send reset instructions'}
          </button>
          <button type="button" className="btn-outline" onClick={() => setResetMode(false)} style={{ width: '100%', justifyContent: 'center' }}>Back to log in</button>
        </form>
      ) : (
        <form onSubmit={handle} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <label htmlFor="login-email">Email address</label>
            <input id="login-email" name="email" autoComplete="email" className="input-field" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@gmail.com" required />
          </div>
          <div>
            <label htmlFor="login-password">Password</label>
            <input id="login-password" name="password" autoComplete="current-password" className="input-field" type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="••••••••" required />
            <div style={{ textAlign: 'right', marginTop: 7 }}>
              <button type="button" onClick={() => setResetMode(true)} style={{ border: 0, padding: 0, background: 'transparent', color: 'var(--green)', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>Forgot password?</button>
            </div>
          </div>
          <button type="submit" className="btn-primary" style={{ width: '100%', justifyContent: 'center', marginTop: 6 }} disabled={loading}>
            {loading ? 'Logging in...' : 'Log in'}
          </button>
          <p style={{ textAlign: 'center', fontSize: 14, color: 'var(--text2)' }}>
            No account? <Link to="/signup" style={{ color: 'var(--green)', fontWeight: 500 }}>Sign up free</Link>
          </p>
        </form>
      )}
    </Wrap>
  )
}
