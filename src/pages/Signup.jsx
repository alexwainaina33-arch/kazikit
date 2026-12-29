import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import toast from 'react-hot-toast'
import { useAuth } from '../context/AuthContext'
import { AUTH_LIMITS, validateSignupInput } from '../lib/auth-validation.js'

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

export default function Signup() {
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '' })
  const { signup, loading } = useAuth()
  const navigate = useNavigate()
  const set = k => e => setForm(f => ({ ...f, [k]: e.target.value }))

  async function handle(e) {
    e.preventDefault()
    const validationError = validateSignupInput(form)
    if (validationError) return toast.error(validationError)
    try {
      await signup(form.email, form.password, form.name, form.phone)
      toast.success('Welcome to KaziKit!')
      navigate('/dashboard')
    } catch { toast.error('Could not create account. Check your details and try again.') }
  }

  return (
    <Wrap title="Create your account" sub="Free to start — no card needed">
      <form onSubmit={handle} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div><label htmlFor="signup-name">Full name</label><input id="signup-name" name="name" autoComplete="name" className="input-field" maxLength={AUTH_LIMITS.maxNameLength} value={form.name} onChange={set('name')} placeholder="Jane Wanjiku Kamau" required /></div>
        <div><label htmlFor="signup-email">Email address</label><input id="signup-email" name="email" autoComplete="email" className="input-field" type="email" value={form.email} onChange={set('email')} placeholder="you@gmail.com" required /></div>
        <div><label htmlFor="signup-phone">Phone number</label><input id="signup-phone" name="phone" autoComplete="tel" className="input-field" type="tel" maxLength={AUTH_LIMITS.maxPhoneLength} value={form.phone} onChange={set('phone')} placeholder="+254 7XX XXX XXX" /></div>
        <div><label htmlFor="signup-password">Password</label><input id="signup-password" name="new-password" autoComplete="new-password" className="input-field" type="password" maxLength={AUTH_LIMITS.maxPasswordLength} value={form.password} onChange={set('password')} placeholder="At least 8 characters" minLength={8} required /></div>
        <button type="submit" className="btn-primary" style={{ width: '100%', justifyContent: 'center', marginTop: 6 }} disabled={loading}>
          {loading ? 'Creating account...' : 'Create free account'}
        </button>
        <p style={{ textAlign: 'center', fontSize: 14, color: 'var(--text2)' }}>
          Have an account? <Link to="/login" style={{ color: 'var(--green)', fontWeight: 500 }}>Log in</Link>
        </p>
      </form>
    </Wrap>
  )
}
