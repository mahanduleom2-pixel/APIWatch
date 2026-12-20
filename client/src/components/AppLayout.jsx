import { useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import Sidebar from './Sidebar'
import Topbar from './Topbar'

const titles = {
  '/dashboard': 'Overview',
  '/apis': 'Monitored APIs',
  '/history': 'History & incidents',
}

export default function AppLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const location = useLocation()
  return (
    <div className="app-shell">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="app-main">
        <Topbar title={titles[location.pathname] || 'APIWatch'} onMenu={() => setSidebarOpen(true)} />
        <main className="page-content"><Outlet /></main>
        <footer className="app-footer"><span>APIWatch <b>·</b> API health, at a glance.</span><span>Monitoring with care <i>♥</i></span></footer>
      </div>
    </div>
  )
}
