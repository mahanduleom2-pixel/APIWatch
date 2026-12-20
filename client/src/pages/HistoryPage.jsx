import { useCallback, useEffect, useMemo, useState } from 'react'
import { Activity, ArrowDownRight, ArrowUpRight, Clock3, Filter } from 'lucide-react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import EmptyState from '../components/EmptyState'
import ErrorState from '../components/ErrorState'
import LoadingState from '../components/LoadingState'
import StatusBadge from '../components/StatusBadge'
import { getErrorMessage } from '../services/apiClient'
import { listApis } from '../services/apiService'
import { getMonitoringHistory } from '../services/monitoringService'

function displayDate(value) {
  return new Date(value).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export default function HistoryPage() {
  const [history, setHistory] = useState([])
  const [apis, setApis] = useState([])
  const [status, setStatus] = useState('ALL')
  const [apiId, setApiId] = useState('')
  const [loading, setLoading] = useState(true)
  const [apiError, setApiError] = useState('')
  const [historyError, setHistoryError] = useState('')

  const loadApis = useCallback(async () => {
    try {
      setApis(await listApis())
      setApiError('')
    } catch (requestError) {
      setApiError(getErrorMessage(requestError))
    }
  }, [])

  const loadHistory = useCallback(async () => {
    try {
      const params = { limit: 100 }
      if (status !== 'ALL') params.status = status
      if (apiId) params.apiId = apiId
      const result = await getMonitoringHistory(params)
      setHistoryError('')
      setHistory(result.data)
    } catch (requestError) {
      setHistoryError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }, [status, apiId])

  useEffect(() => { Promise.resolve().then(loadApis) }, [loadApis])
  useEffect(() => { Promise.resolve().then(loadHistory) }, [loadHistory])

  const chartData = useMemo(() => [...history].reverse().map((entry) => ({
    ...entry,
    time: new Date(entry.checkedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    label: entry.api?.name || 'Removed API',
  })), [history])
  const upCount = history.filter((entry) => entry.status === 'UP').length
  const downCount = history.filter((entry) => entry.status === 'DOWN').length

  return (
    <div className="page-stack">
      <section className="page-intro-row">
        <div><span className="eyebrow">THE FULL PICTURE</span><h2>History & incidents<span className="title-period">.</span></h2><p>Explore recent checks, spot trends, and see where an endpoint needs attention.</p></div>
        <div className="history-window"><Clock3 size={15} /> Latest 100 checks</div>
      </section>

      <section className="history-summary-row">
        <article className="history-summary-card"><span className="history-summary-card__icon history-summary-card__icon--up"><ArrowUpRight size={18} /></span><div><span>Healthy checks</span><strong>{upCount}</strong></div></article>
        <article className="history-summary-card"><span className="history-summary-card__icon history-summary-card__icon--down"><ArrowDownRight size={18} /></span><div><span>Failed checks</span><strong>{downCount}</strong></div></article>
        <article className="history-summary-card"><span className="history-summary-card__icon"><Activity size={18} /></span><div><span>Endpoints represented</span><strong>{new Set(history.map((entry) => entry.api?.id).filter(Boolean)).size}</strong></div></article>
      </section>

      <section className="panel history-filters">
        <div className="history-filters__title"><Filter size={16} /><strong>Filter history</strong></div>
        <label className="select-field"><span>Status</span><select value={status} onChange={(event) => setStatus(event.target.value)}><option value="ALL">All results</option><option value="UP">Healthy</option><option value="DOWN">Failed</option></select></label>
        <label className="select-field"><span>Endpoint</span><select value={apiId} onChange={(event) => setApiId(event.target.value)}><option value="">All APIs</option>{apis.map((api) => <option value={api.id} key={api.id}>{api.name}</option>)}</select></label>
        {apiError && <ErrorState message={`Could not load API filters: ${apiError}`} onRetry={loadApis} />}
      </section>

      {historyError && <ErrorState message={historyError} onRetry={() => { setLoading(true); loadHistory() }} />}
      {loading ? <LoadingState label="Loading monitoring history…" /> : (
        <>
          <section className="panel chart-panel history-chart-panel">
            <div className="panel-heading"><div><span className="eyebrow">RESPONSE TREND</span><h3>Check performance</h3></div><span className="period-pill"><Clock3 size={14} /> Latest {history.length} checks</span></div>
            {chartData.length ? <div className="chart-wrap">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 12, right: 6, left: -18, bottom: 0 }}>
                  <defs><linearGradient id="historyGradient" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#28ae9b" stopOpacity={0.2} /><stop offset="95%" stopColor="#28ae9b" stopOpacity={0.01} /></linearGradient></defs>
                  <CartesianGrid stroke="#eef0f5" strokeDasharray="3 5" vertical={false} />
                  <XAxis dataKey="time" tickLine={false} axisLine={false} tick={{ fill: '#9299a8', fontSize: 11 }} minTickGap={30} />
                  <YAxis tickLine={false} axisLine={false} tick={{ fill: '#9299a8', fontSize: 11 }} unit=" ms" />
                  <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e8eaf0', boxShadow: '0 12px 32px #28334a18' }} formatter={(value) => [`${Math.round(value)} ms`, 'Response']} labelFormatter={(_, payload) => payload?.[0]?.payload?.label || ''} />
                  <Area type="monotone" dataKey="responseTimeMs" stroke="#29a996" strokeWidth={2.5} fill="url(#historyGradient)" activeDot={{ r: 5, strokeWidth: 3, stroke: '#fff' }} />
                </AreaChart>
              </ResponsiveContainer>
            </div> : <EmptyState title="No checks found" description="Run a manual check or wait for the next scheduled check to start building history." />}
          </section>

          <section className="panel history-table-panel">
            <div className="panel-heading"><div><span className="eyebrow">CHECK LOG</span><h3>{status === 'DOWN' ? 'Failures' : 'Recent checks'}</h3></div><span className="result-count">{history.length} results</span></div>
            {history.length ? <div className="table-scroll"><table className="data-table history-table">
              <thead><tr><th>Endpoint</th><th>Result</th><th>HTTP status</th><th>Response time</th><th>Checked at</th><th>Failure detail</th></tr></thead>
              <tbody>{history.map((entry) => <tr key={entry.id}>
                <td><div className="endpoint-cell"><span className="endpoint-icon"><Activity size={16} /></span><div><strong>{entry.api?.name || 'Removed API'}</strong><span className="endpoint-url">Check record</span></div></div></td>
                <td><StatusBadge status={entry.status} /></td>
                <td>{entry.httpStatusCode ? <span className="http-code">{entry.httpStatusCode}</span> : <span className="muted">—</span>}</td>
                <td><strong className="response-value">{Math.round(entry.responseTimeMs)} ms</strong></td>
                <td><span className="table-main">{displayDate(entry.checkedAt)}</span></td>
                <td>{entry.failureType ? <span className="failure-chip">{entry.failureType.replaceAll('_', ' ').toLowerCase()}</span> : <span className="muted">—</span>}</td>
              </tr>)}</tbody>
            </table></div> : <EmptyState title="Nothing to show yet" description="Try broadening the filters or run a check on one of your APIs." />}
          </section>
        </>
      )}
    </div>
  )
}
