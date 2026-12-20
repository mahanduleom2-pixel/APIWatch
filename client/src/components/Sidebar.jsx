import { Activity, CircleHelp, LayoutDashboard, ListChecks, X } from 'lucide-react'
import { NavLink } from 'react-router-dom'

const links = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { to: '/apis', label: 'Monitored APIs', icon: ListChecks },
  { to: '/history', label: 'History & incidents', icon: Activity },
]

export default function Sidebar({ open, onClose }) {
  return (
    <>
      {open && <button className="sidebar-scrim" type="button" aria-label="Close navigation" onClick={onClose} />}
      <aside className={`sidebar${open ? ' sidebar--open' : ''}`}>
        <div className="brand">
          <span className="brand__mark"><Activity size={21} strokeWidth={2.6} /></span>
          <span>api<span className="brand__light">watch</span><small>MONITORING</small></span>
          <button className="icon-button sidebar__close" type="button" onClick={onClose} aria-label="Close menu"><X size={19} /></button>
        </div>
        <div className="nav-caption">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          {links.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={({ isActive }) => `side-nav__link${isActive ? ' is-active' : ''}`} onClick={onClose}>
              <Icon size={18} strokeWidth={1.9} /><span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar__spacer" />
        <div className="sidebar-note">
          <span className="sidebar-note__icon"><CircleHelp size={17} /></span>
          <div><strong>Need a hand?</strong><span>Check your API endpoint setup.</span></div>
        </div>
        <div className="sidebar__footer"><span className="pulse-dot" /> All systems operational</div>
      </aside>
    </>
  )
}
