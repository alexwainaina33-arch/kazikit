import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useState } from 'react'

const NAV = [
  { to: '/dashboard',    icon: '⌂', label: 'Dashboard'       },
  { to: '/cv',           icon: '▤', label: 'CV Builder'       },
  { to: '/career-analysis', icon: '⌕', label: 'Career Fit Analysis' },
  { to: '/career-development', icon: '↗', label: 'Career Development' },
  { to: '/network', icon: '◎', label: 'Recruiter & Network CRM' },
  { to: '/cover-letter', icon: '✉', label: 'Cover Letter AI',  badge: 'NEW' },
  { to: '/applications', icon: '▣', label: 'Applications'     },
  { to: '/documents', icon: '▤', label: 'Document Vault' },
  { to: '/job-search-plan', icon: '✓', label: 'Weekly Job Plan' },
  { to: '/jobs', icon: '⌕', label: 'Find Jobs', badge: 'NEW' },
  { to: '/interview',    icon: '◎', label: 'Interview Prep'   },
  { to: '/upgrade',      icon: '↗', label: 'Buy / Upgrade'    },
]

export default function Layout({ children }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [mobileNavOpen, setMobileNavOpen] = useState(false)

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="app-shell" style={{ display: 'flex', minHeight: '100vh', background: 'var(--cream)' }}>
      {mobileNavOpen && <button className="app-nav-backdrop" type="button" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />}
      <aside className={`app-sidebar${mobileNavOpen ? ' is-open' : ''}`} style={{
        width: 248, flexShrink: 0, background: 'var(--dx-deep)',
        display: 'flex', flexDirection: 'column', position: 'sticky',
        top: 0, height: '100vh', overflowY: 'auto',
      }}>
        <div style={{ padding: '22px 20px 18px', borderBottom: '1px solid rgba(255,255,255,0.12)' }}>
          <a href="https://www.doublexsoftware.com/" target="_blank" rel="noreferrer" aria-label="DoubleX Software home" style={{ display: 'flex', alignItems: 'center', gap: 9, color: 'white', textDecoration: 'none' }}>
            <img src="https://www.doublexsoftware.com/favicon.svg" alt="" width="28" height="28" style={{ borderRadius: 8 }} />
            <span style={{ fontFamily: 'var(--font-display)', fontSize: 21, fontWeight: 700, letterSpacing: '-0.4px' }}>Double<span style={{ color: 'var(--ochre-lite)' }}>X</span></span>
          </a>
          <div style={{ marginTop: 18, fontFamily: 'var(--font-display)', fontSize: 25, fontWeight: 700, color: 'white', lineHeight: 1.1 }}>
            Kazi<span style={{ color: 'var(--ochre-lite)' }}>Kit</span>
          </div>
          <div style={{ fontSize: 10, color: '#A9CFC4', marginTop: 7, fontWeight: 600, letterSpacing: '0.12em', textTransform: 'uppercase' }}>
            A DoubleX product
          </div>
        </div>

        <nav aria-label="KaziKit navigation" style={{ padding: '14px 12px', flex: 1 }}>
          {NAV.map(({ to, icon, label, badge }) => (
            <NavLink key={to} to={to} onClick={() => setMobileNavOpen(false)} style={({ isActive }) => ({
              display: 'flex', alignItems: 'center', gap: 11, padding: '11px 13px',
              borderRadius: 10, fontSize: 13, fontWeight: isActive ? 700 : 500,
              color: isActive ? 'white' : '#B7CBC4',
              background: isActive ? 'rgba(228,238,234,0.12)' : 'transparent',
              borderLeft: isActive ? '3px solid var(--ochre-lite)' : '3px solid transparent',
              marginBottom: 4, textDecoration: 'none', transition: 'all 0.15s',
            })}>
              <span aria-hidden="true" style={{ width: 18, textAlign: 'center', fontSize: 17, flexShrink: 0 }}>{icon}</span>
              <span style={{ flex: 1 }}>{label}</span>
              {badge && <span style={{ fontSize: 9, fontWeight: 800, background: 'var(--ochre-lite)', color: 'var(--dx-deep)', padding: '3px 7px', borderRadius: 99, letterSpacing: '0.06em' }}>{badge}</span>}
            </NavLink>
          ))}
        </nav>

        <div style={{ padding: '14px 14px 18px', borderTop: '1px solid rgba(255,255,255,0.12)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
            <div style={{ width: 34, height: 34, borderRadius: '50%', background: 'var(--dx-forest)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: 13, fontWeight: 700, flexShrink: 0, border: '1px solid rgba(255,255,255,0.22)' }}>
              {user?.name?.charAt(0)?.toUpperCase() || 'U'}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: 'white', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user?.name}</div>
              <div style={{ fontSize: 10, color: '#A9CFC4', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{user?.email}</div>
            </div>
          </div>
          <button onClick={handleLogout} style={{
            width: '100%', padding: '9px 12px', borderRadius: 10, fontSize: 12,
            color: '#C5DDD5', background: 'rgba(255,255,255,0.06)',
            border: '1px solid rgba(255,255,255,0.14)', cursor: 'pointer',
            fontFamily: 'inherit', textAlign: 'left', display: 'flex',
            alignItems: 'center', gap: 8, fontWeight: 600, transition: 'all 0.15s',
          }}>
            <span aria-hidden="true">↪</span> Log out
          </button>
          <a href="https://www.doublexsoftware.com/" target="_blank" rel="noreferrer" style={{ display: 'block', marginTop: 14, color: '#A9CFC4', fontSize: 10, textDecoration: 'none' }}>
            Business software from Kenya · DoubleX ↗
          </a>
        </div>
      </aside>

      <main className="app-main" style={{ flex: 1, padding: 'clamp(22px,3vw,40px)', overflowY: 'auto', maxWidth: 1160, minWidth: 0 }}>
        <div className="app-mobile-topbar">
          <button type="button" className="app-mobile-menu-button" aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'} aria-expanded={mobileNavOpen} onClick={() => setMobileNavOpen(open => !open)}>
            <span /> <span /> <span />
          </button>
          <strong>Double<span>X</span> <small>· KaziKit</small></strong>
          <span className="app-mobile-topbar-label">A DoubleX product</span>
        </div>
        {children}
      </main>
    </div>
  )
}
