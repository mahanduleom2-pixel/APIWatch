import { useState } from 'react'
import { Activity, ArrowRight, Eye, EyeOff, LockKeyhole, Mail, UserRound } from 'lucide-react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { getErrorMessage } from '../services/apiClient'

export default function RegisterPage() {
  const { register, user } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (user) return <Navigate to="/dashboard" replace />

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      await register(form)
      navigate('/dashboard', { replace: true })
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Please check your details and try again.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-showcase">
        <Link className="brand brand--auth" to="/login"><span className="brand__mark"><Activity size={21} strokeWidth={2.6} /></span><span>api<span className="brand__light">watch</span></span></Link>
        <div className="auth-showcase__content">
          <span className="auth-kicker"><span className="pulse-dot" /> BUILT FOR PEACE OF MIND</span>
          <h1>Your APIs.<br />In rhythm<span>.</span></h1>
          <p>Get a clear view of endpoint health and performance, without the noise.</p>
          <div className="auth-benefits"><span><i>01</i> One dashboard for every endpoint</span><span><i>02</i> Know about failures sooner</span><span><i>03</i> Performance history you can trust</span></div>
        </div>
        <span className="auth-showcase__foot">APIWATCH · START WITH CLARITY</span>
      </section>
      <section className="auth-panel">
        <div className="auth-form-wrap">
          <div className="auth-mobile-brand"><span className="brand__mark"><Activity size={20} /></span><b>api<span className="brand__light">watch</span></b></div>
          <div className="auth-heading"><span className="eyebrow">GET STARTED</span><h2>Create your workspace</h2><p>A better view of your API health starts here.</p></div>
          {error && <div className="form-alert" role="alert">{error}</div>}
          <form className="form-stack auth-form" onSubmit={handleSubmit}>
            <label>Your name<span className="input-wrap"><UserRound size={17} /><input autoComplete="name" required maxLength={80} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Alex Morgan" /></span></label>
            <label>Email address<span className="input-wrap"><Mail size={17} /><input type="email" autoComplete="email" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} placeholder="you@company.com" /></span></label>
            <label>Password<span className="input-wrap"><LockKeyhole size={17} /><input type={showPassword ? 'text' : 'password'} autoComplete="new-password" minLength={8} required value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} placeholder="At least 8 characters" /><button className="input-action" type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span></label>
            <button className="button button--primary button--wide auth-submit" type="submit" disabled={busy}>{busy ? 'Creating workspace…' : <>Create account <ArrowRight size={17} /></>}</button>
          </form>
          <p className="auth-switch">Already have an account? <Link to="/login">Sign in</Link></p>
          <p className="auth-legal">Passwords are securely hashed. APIWatch never stores your plaintext password.</p>
        </div>
      </section>
    </main>
  )
}
