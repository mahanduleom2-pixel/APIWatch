import { useCallback, useEffect, useMemo, useState } from 'react'
import { Activity, ArrowDownRight, ArrowRight, ArrowUpRight, CheckCircle2, Clock3, Gauge, Plus, Server, ShieldCheck, Siren } from 'lucide-react'
import { Link } from 'react-router-dom'
import {
  Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts'
import EmptyState from '../components/EmptyState'
import ErrorState from '../components/ErrorState'
import LoadingState from '../components/LoadingState'
import StatCard from '../components/StatCard'
import StatusBadge from '../components/StatusBadge'
import { getDashboardSummary } from '../services/dashboardService'
import { getMonitoringHistory } from '../services/monitoringService'
import { getErrorMessage } from '../services/apiClient'

function dateLabel(value) {
  return new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function relativeTime(value) {
  if (!value) return 'Never checked'
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 1000))
  if (seconds < 60) return 'Just now'
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`
  return new Date(value).toLocaleDateString()
}

export default function DashboardPage() {
  const [summary, setSummary] = useState(null)
  const [history, setHistory] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    try {
      const [nextSummary, nextHistory] = await Promise.all([
        getDashboardSummary(),
        getMonitoringHistory({ limit: 100 }),
      ])
      setError('')
      setSummary(nextSummary)
      setHistory(nextHistory.data)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { Promise.resolve().then(load) }, [load])

  const chartData = useMemo(() => [...history].reverse().map((result) => ({
    ...result,
    time: dateLabel(result.checkedAt),
    endpoint: result.api?.name || 'Removed API',
  })), [history])

  const failures = history.filter((result) => result.status === 'DOWN').slice(0, 4)

  if (loading) return <LoadingState label="Gathering your API health…" />
  if (error) return <ErrorState message={error} onRetry={() => { setLoading(true); load() }} />

  const stats = [
    { label: 'Total endpoints', value: summary.totalApis, detail: `${summary.activeApis} active · ${summary.pausedApis} paused`, icon: Server, tone: 'violet' },
    { label: 'Healthy APIs', value: summary.upApis, detail: `${summary.unknownApis} awaiting first check`, icon: CheckCircle2, tone: 'green' },
    { label: 'Needs attention', value: summary.downApis, detail: summary.downApis ? 'Review recent incidents' : 'Nothing needs attention', icon: Siren, tone: 'rose' },
    { label: 'Avg. response', value: summary.avgResponseTimeMs == null ? '—' : `${Math.round(summary.avgResponseTimeMs)} ms`, detail: 'Successful checks · 24h', icon: Gauge, tone: 'blue' },
    { label: 'Checks uptime', value: summary.uptimePercent == null ? '—' : `${summary.uptimePercent}%`, detail: 'Check-count ratio · 24h', icon: ShieldCheck, tone: 'amber' },
  ]

  return (
    <div className="page-stack">
      <section className="welcome-row">
        <div><span className="eyebrow">YOUR MONITORING, AT A GLANCE</span><h2>Good to see you<span className="title-period">.</span></h2><p>Here’s what’s happening across your API landscape.</p></div>
        <Link className="button button--primary" to="/apis"><Plus size={17} /> Add an API</Link>
      </section>

      <section className="stats-grid" aria-label="Monitoring statistics">
        {stats.map((stat) => <StatCard key={stat.label} {...stat} />)}
      </section>

      <section className="dashboard-grid">
        <article className="panel chart-panel">
          <div className="panel-heading"><div><span className="eyebrow">PERFORMANCE</span><h3>Response time</h3></div><span className="period-pill"><Clock3 size={14} /> Last 24 hours</span></div>
          {chartData.length ? (
            <div className="chart-wrap">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 12, right: 6, left: -18, bottom: 0 }}>
                  <defs><linearGradient id="responseGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#7768ef" stopOpacity={0.22} /><stop offset="95%" stopColor="#7768ef" stopOpacity={0.01} /></linearGradient></defs>
                  <CartesianGrid stroke="#eef0f5" strokeDasharray="3 5" vertical={false} />
                  <XAxis dataKey="time" tickLine={false} axisLine={false} tick={{ fill: '#9299a8', fontSize: 11 }} minTickGap={30} />
                  <YAxis tickLine={false} axisLine={false} tick={{ fill: '#9299a8', fontSize: 11 }} unit=" ms" />
                  <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e8eaf0', boxShadow: '0 12px 32px #28334a18' }} formatter={(value) => [`${Math.round(value)} ms`, 'Response']} labelFormatter={(_, payload) => payload?.[0]?.payload?.endpoint || ''} />
                  <Area type="monotone" dataKey="responseTimeMs" stroke="#7465e9" strokeWidth={2.5} fill="url(#responseGradient)" activeDot={{ r: 5, strokeWidth: 3, stroke: '#fff' }} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          ) : <EmptyState title="Your performance story starts here" description="Run your first health check to see response-time trends." action={<Link className="text-link" to="/apis">Go to monitored APIs <ArrowRight size={15} /></Link>} />}
          <div className="chart-legend"><span><i /> Response time</span><span>Successful and failed checks</span></div>
        </article>

        <article className="panel status-panel">
          <div className="panel-heading"><div><span className="eyebrow">LIVE OVERVIEW</span><h3>Endpoint health</h3></div><Link className="icon-link" to="/apis" aria-label="View all APIs"><ArrowRight size={18} /></Link></div>
          <div className="health-summary"><span className="health-summary__ring"><Activity size={19} /></span><div><strong>{summary.upApis}<small> / {summary.totalApis}</small></strong><span>currently healthy</span></div><div className="health-summary__rate">{summary.totalApis ? Math.round((summary.upApis / summary.totalApis) * 100) : 0}%</div></div>
          {summary.latestApis.length ? (
            <div className="status-list">
              {summary.latestApis.slice(0, 5).map((api) => (
                <div className="status-list__item" key={api.id}>
                  <span className={`service-dot service-dot--${api.status.toLowerCase()}`} />
                  <div className="status-list__name"><strong>{api.name}</strong><span>{api.url.replace(/^https?:\/\//, '')}</span></div>
                  <StatusBadge status={api.status} />
                </div>
              ))}
            </div>
          ) : <EmptyState title="No APIs yet" description="Add an endpoint to begin monitoring." />}
          {summary.totalApis > 5 && <Link className="panel-footer-link" to="/apis">View all {summary.totalApis} APIs <ArrowRight size={14} /></Link>}
        </article>
      </section>

      <section className="dashboard-grid dashboard-grid--lower">
        <article className="panel incident-panel">
          <div className="panel-heading"><div><span className="eyebrow">RECENT ACTIVITY</span><h3>Recent incidents</h3></div><Link className="text-link" to="/history">View history <ArrowRight size={15} /></Link></div>
          {failures.length ? <div className="incident-list">{failures.map((entry) => (
            <div className="incident-row" key={entry.id}>
              <span className="incident-row__icon"><ArrowDownRight size={17} /></span>
              <div><strong>{entry.api?.name || 'Removed API'}</strong><span>{entry.failureType?.replaceAll('_', ' ').toLowerCase() || `HTTP ${entry.httpStatusCode || 'error'}`}</span></div>
              <time>{relativeTime(entry.checkedAt)}</time>
            </div>
          ))}</div> : <EmptyState title="No incidents in your history" description="When a check needs attention, it’ll show up here." />}
        </article>
        <article className="panel uptime-panel">
          <div className="panel-heading"><div><span className="eyebrow">RECENT CHECKS</span><h3>Last check results</h3></div><Link className="icon-link" to="/history" aria-label="View monitoring history"><ArrowRight size={18} /></Link></div>
          <div className="mini-metrics"><span><ArrowUpRight size={16} /> {history.filter((item) => item.status === 'UP').length} up</span><span><ArrowDownRight size={16} /> {history.filter((item) => item.status === 'DOWN').length} down</span></div>
          <div className="uptime-meter">{Array.from({ length: 28 }, (_, index) => {
            const result = history[index]
            return <i key={index} className={result ? `uptime-meter__bar uptime-meter__bar--${result.status.toLowerCase()}` : 'uptime-meter__bar'} title={result ? `${result.status} · ${relativeTime(result.checkedAt)}` : 'No check'} />
          })}</div>
          <div className="uptime-labels"><span>Latest checks</span><span>{history.length ? relativeTime(history[0].checkedAt) : 'No history'}</span></div>
        </article>
      </section>
    </div>
  )
}
