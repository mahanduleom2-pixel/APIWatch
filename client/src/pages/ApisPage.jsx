import { useCallback, useEffect, useMemo, useState } from 'react'
import { Activity, Check, ChevronDown, Edit3, Filter, Globe2, Pause, Play, Plus, RefreshCw, Search, Trash2 } from 'lucide-react'
import ApiFormDialog from '../components/ApiFormDialog'
import ConfirmDialog from '../components/ConfirmDialog'
import EmptyState from '../components/EmptyState'
import ErrorState from '../components/ErrorState'
import LoadingState from '../components/LoadingState'
import StatusBadge from '../components/StatusBadge'
import { getErrorMessage } from '../services/apiClient'
import { createApi, deleteApi, listApis, runManualCheck, updateApi } from '../services/apiService'
import { getDashboardSummary } from '../services/dashboardService'

function when(value) {
  if (!value) return 'No checks yet'
  const date = new Date(value)
  return `${date.toLocaleDateString([], { month: 'short', day: 'numeric' })} · ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
}

export default function ApisPage() {
  const [apis, setApis] = useState([])
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [activeFilter, setActiveFilter] = useState('ALL')
  const [formApi, setFormApi] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [checking, setChecking] = useState('')
  const [busyToggle, setBusyToggle] = useState('')

  const load = useCallback(async () => {
    try {
      const [apiList, dashboard] = await Promise.all([listApis(), getDashboardSummary()])
      setError('')
      setApis(apiList)
      setSummary(dashboard)
    } catch (requestError) {
      setError(getErrorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { Promise.resolve().then(load) }, [load])

  const latest = useMemo(() => new Map((summary?.latestApis || []).map((api) => [api.id, api])), [summary])
  const filteredApis = useMemo(() => apis.filter((api) => {
    const matchesText = `${api.name} ${api.url} ${api.description || ''}`.toLowerCase().includes(search.toLowerCase())
    const status = latest.get(api.id)?.status || 'UNKNOWN'
    const matchesStatus = statusFilter === 'ALL' || status === statusFilter
    const matchesActive = activeFilter === 'ALL' || (activeFilter === 'ACTIVE' ? api.isActive !== false : api.isActive === false)
    return matchesText && matchesStatus && matchesActive
  }), [apis, latest, search, statusFilter, activeFilter])

  async function saveApi(payload) {
    setSaving(true)
    try {
      if (formApi) {
        await updateApi(formApi.id, { ...payload, isActive: formApi.isActive !== false })
        setNotice('API details updated.')
      } else {
        await createApi(payload)
        setNotice('API added to your monitoring workspace.')
      }
      setFormOpen(false)
      await load()
    } catch (requestError) {
      throw getErrorMessage(requestError, 'Could not save this API.')
    } finally {
      setSaving(false)
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deleteApi(deleteTarget.id)
      setNotice(`${deleteTarget.name} was removed.`)
      setDeleteTarget(null)
      await load()
    } catch (requestError) {
      setNotice(getErrorMessage(requestError, 'Could not delete this API.'))
    } finally {
      setDeleting(false)
    }
  }

  async function toggleActive(api) {
    setBusyToggle(api.id)
    setNotice('')
    try {
      await updateApi(api.id, {
        name: api.name,
        url: api.url,
        method: api.method,
        description: api.description || '',
        isActive: api.isActive === false,
      })
      setNotice(api.isActive === false ? `${api.name} resumed.` : `${api.name} paused.`)
      await load()
    } catch (requestError) {
      setNotice(getErrorMessage(requestError, 'Could not update this API.'))
    } finally {
      setBusyToggle('')
    }
  }

  async function checkNow(api) {
    setChecking(api.id)
    setNotice('')
    try {
      const result = await runManualCheck(api.id)
      setNotice(`${api.name}: ${result.status}${result.httpStatusCode ? ` · HTTP ${result.httpStatusCode}` : ''}${result.responseTimeMs != null ? ` · ${Math.round(result.responseTimeMs)} ms` : ''}.`)
      await load()
    } catch (requestError) {
      setNotice(getErrorMessage(requestError, 'The health check could not be completed.'))
    } finally {
      setChecking('')
    }
  }

  if (loading) return <LoadingState label="Loading your monitored APIs…" />
  if (error) return <ErrorState message={error} onRetry={() => { setLoading(true); load() }} />

  return (
    <div className="page-stack">
      <section className="page-intro-row">
        <div><span className="eyebrow">YOUR ENDPOINTS</span><h2>Monitored APIs<span className="title-period">.</span></h2><p>Manage endpoints, review their health, and run checks when you need them.</p></div>
        <button className="button button--primary" type="button" onClick={() => { setFormApi(null); setFormOpen(true) }}><Plus size={17} /> Add an API</button>
      </section>

      <section className="api-toolbar panel">
        <label className="search-field"><Search size={17} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search APIs by name or URL…" aria-label="Search APIs" /></label>
        <label className="select-field"><Filter size={15} /><select aria-label="Filter by status" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}><option value="ALL">All statuses</option><option value="UP">Up</option><option value="DOWN">Down</option><option value="UNKNOWN">Not checked</option></select><ChevronDown size={14} /></label>
        <label className="select-field"><Activity size={15} /><select aria-label="Filter active state" value={activeFilter} onChange={(event) => setActiveFilter(event.target.value)}><option value="ALL">All monitoring</option><option value="ACTIVE">Active</option><option value="PAUSED">Paused</option></select><ChevronDown size={14} /></label>
        <span className="result-count">{filteredApis.length} endpoint{filteredApis.length === 1 ? '' : 's'}</span>
      </section>

      {notice && <div className="notice" role="status"><Check size={16} />{notice}<button type="button" onClick={() => setNotice('')} aria-label="Dismiss message">×</button></div>}

      <section className="panel api-table-panel">
        {filteredApis.length ? (
          <div className="table-scroll"><table className="data-table">
            <thead><tr><th>API endpoint</th><th>Status</th><th>Last check</th><th>Response</th><th>Monitoring</th><th><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>{filteredApis.map((api) => {
              const info = latest.get(api.id)
              const isChecking = checking === api.id
              return <tr key={api.id}>
                <td><div className="endpoint-cell"><span className="endpoint-icon"><Globe2 size={17} /></span><div><strong>{api.name}</strong><span className="endpoint-url">{api.method} · {api.url}</span></div></div></td>
                <td><StatusBadge status={info?.status || 'UNKNOWN'} />{info?.httpStatusCode && <small className="http-code">HTTP {info.httpStatusCode}</small>}</td>
                <td><span className="table-main">{when(info?.lastCheckedAt)}</span><span className="table-sub">{info?.failureType ? info.failureType.replaceAll('_', ' ').toLowerCase() : 'Latest result'}</span></td>
                <td><span className="response-value">{info?.responseTimeMs == null ? '—' : `${Math.round(info.responseTimeMs)} ms`}</span></td>
                <td><span className={`monitoring-state${api.isActive === false ? ' monitoring-state--paused' : ''}`}><i />{api.isActive === false ? 'Paused' : 'Active'}</span></td>
                <td><div className="row-actions">
                  <button className="icon-button row-actions__check" type="button" onClick={() => checkNow(api)} disabled={isChecking || Boolean(checking)} title="Run a health check" aria-label={`Check ${api.name}`}>{isChecking ? <RefreshCw className="spin-icon" size={16} /> : <Activity size={16} />}</button>
                  <button className="icon-button" type="button" onClick={() => { setFormApi(api); setFormOpen(true) }} aria-label={`Edit ${api.name}`} title="Edit"><Edit3 size={15} /></button>
                  <button className="icon-button" type="button" onClick={() => toggleActive(api)} disabled={Boolean(busyToggle)} aria-label={`${api.isActive === false ? 'Resume' : 'Pause'} ${api.name}`} title={api.isActive === false ? 'Resume' : 'Pause'}>{busyToggle === api.id ? <RefreshCw className="spin-icon" size={15} /> : api.isActive === false ? <Play size={15} /> : <Pause size={15} />}</button>
                  <button className="icon-button icon-button--danger" type="button" onClick={() => setDeleteTarget(api)} aria-label={`Delete ${api.name}`} title="Delete"><Trash2 size={15} /></button>
                </div></td>
              </tr>
            })}</tbody>
          </table></div>
        ) : apis.length ? <EmptyState title="No endpoints match those filters" description="Try another search or clear one of the filters." action={<button className="button button--secondary" type="button" onClick={() => { setSearch(''); setStatusFilter('ALL'); setActiveFilter('ALL') }}>Clear filters</button>} />
          : <EmptyState title="Your monitoring workspace is ready" description="Add your first public API endpoint to start tracking its health." action={<button className="button button--primary" type="button" onClick={() => { setFormApi(null); setFormOpen(true) }}><Plus size={16} /> Add your first API</button>} />}
      </section>

      {formOpen && <ApiFormDialog key={formApi?.id || 'new'} api={formApi} busy={saving} onClose={() => setFormOpen(false)} onSubmit={saveApi} />}
      {deleteTarget && <ConfirmDialog title={`Remove ${deleteTarget.name}?`} description="This removes the endpoint from your workspace. Previously recorded check history remains available." confirmLabel="Remove API" busy={deleting} onCancel={() => !deleting && setDeleteTarget(null)} onConfirm={confirmDelete} />}
    </div>
  )
}
