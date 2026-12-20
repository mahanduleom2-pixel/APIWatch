import { useState } from 'react'
import { X } from 'lucide-react'

function getInitialForm(api) {
  return api
    ? { name: api.name, url: api.url, method: api.method, description: api.description || '' }
    : { name: '', url: '', method: 'GET', description: '' }
}

export default function ApiFormDialog({ api, busy, onClose, onSubmit }) {
  const [form, setForm] = useState(() => getInitialForm(api))
  const [error, setError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    try {
      await onSubmit(form)
    } catch (submitError) {
      setError(submitError)
    }
  }

  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section className="dialog" role="dialog" aria-modal="true" aria-labelledby="api-dialog-title">
        <button className="dialog__close" type="button" onClick={onClose} disabled={busy} aria-label="Close"><X size={18} /></button>
        <div className="eyebrow">API CONFIGURATION</div>
        <h2 id="api-dialog-title">{api ? 'Edit monitored API' : 'Add an API to watch'}</h2>
        <p className="dialog__intro">We’ll validate the endpoint before saving it. Private and local addresses aren’t allowed.</p>
        {error && <div className="form-alert" role="alert">{error}</div>}
        <form className="form-stack" onSubmit={handleSubmit}>
          <label>Display name<input autoFocus required maxLength={100} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Payments API" /></label>
          <label>Endpoint URL<input required type="url" maxLength={2048} value={form.url} onChange={(event) => setForm({ ...form, url: event.target.value })} placeholder="https://api.example.com/health" /></label>
          <label>Health-check method<select value={form.method} onChange={(event) => setForm({ ...form, method: event.target.value })}>
            {['GET', 'HEAD'].map((method) => <option key={method}>{method}</option>)}
          </select></label>
          <label>Description <span className="field-optional">Optional</span><textarea rows="3" maxLength={500} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="What does this endpoint do?" /></label>
          <div className="dialog__actions">
            <button className="button button--secondary" type="button" onClick={onClose} disabled={busy}>Cancel</button>
            <button className="button button--primary" type="submit" disabled={busy}>{busy ? 'Saving…' : api ? 'Save changes' : 'Add API'}</button>
          </div>
        </form>
      </section>
    </div>
  )
}
