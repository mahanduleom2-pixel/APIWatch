import { Bell, LogOut, Menu } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'

export default function Topbar({ title, onMenu }) {
  const { user, logout } = useAuth()
  const initials = (user?.name || 'U').trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase()

  return (
    <header className="topbar">
      <div className="topbar__heading">
        <button className="icon-button topbar__menu" type="button" onClick={onMenu} aria-label="Open navigation"><Menu size={21} /></button>
        <div><span className="topbar__crumb">WORKSPACE / APIWATCH</span><h1>{title}</h1></div>
      </div>
      <div className="topbar__actions">
        <span className="environment-pill"><span /> Live monitoring</span>
        <button className="icon-button topbar__notification" type="button" aria-label="Notifications"><Bell size={18} /><i /></button>
        <div className="topbar__user">
          <span className="avatar">{initials}</span>
          <div className="topbar__user-info"><strong>{user?.name}</strong><span>{user?.email}</span></div>
        </div>
        <button className="icon-button" type="button" onClick={logout} aria-label="Sign out"><LogOut size={18} /></button>
      </div>
    </header>
  )
}
