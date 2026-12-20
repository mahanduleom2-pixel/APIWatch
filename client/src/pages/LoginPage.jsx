import { useState } from 'react'
import { Activity, ArrowRight, Eye, EyeOff, LockKeyhole, Mail } from 'lucide-react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { getErrorMessage } from '../services/apiClient'

export default function LoginPage() {
  const { login, user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [form, setForm] = useState({ email: '', password: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (user) return <Navigate to="/dashboard" replace />

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      await login(form)
      navigate(location.state?.from?.pathname || '/dashboard', { replace: true })
    } catch (requestError) {
      setError(getErrorMessage(requestError, 'Email or password is incorrect.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-showcase">
        <Link className="brand brand--auth" to="/login"><span className="brand__mark"><Activity size={21} strokeWidth={2.6} /></span><span>api<span className="brand__light">watch</span></span></Link>
        <div className="auth-showcase__content">
          <span className="auth-kicker"><span className="pulse-dot" /> THE PULSE OF YOUR APIS</span>
          <h1>Know when it<br />matters<span>.</span></h1>
          <p>One calm place to see what’s healthy, what needs attention, and how your APIs are performing.</p>
          <div className="showcase-card">
            <div className="showcase-card__top"><span>PLATFORM STATUS</span><span className="showcase-live"><i /> LIVE</span></div>
            <div className="showcase-wave"><div /><div /><div /><div /><div /><div /><div /><div /><div /><div /><div /><div /><div /><div /><div /><div /><div /><div /><div /><div /></div>
            <div className="showcase-card__bottom"><strong>Everything looks good</strong><span>Consistent visibility for every endpoint.</span></div>
          </div>
        </div>
        <span className="auth-showcase__foot">APIWATCH · YOUR APIs, IN GOOD HANDS</span>
      </section>
      <section className="auth-panel">
        <div className="auth-form-wrap">
          <div className="auth-mobile-brand"><span className="brand__mark"><Activity size={20} /></span><b>api<span className="brand__light">watch</span></b></div>
          <div className="auth-heading"><span className="eyebrow">WELCOME BACK</span><h2>Sign in to your workspace</h2><p>Your API landscape is just a moment away.</p></div>
          {error && <div className="form-alert" role="alert">{error}</div>}
          <form className="form-stack auth-form" onSubmit={handleSubmit}>
            <label>Email address<span className="input-wrap"><Mail size={17} /><input type="email" autoComplete="email" required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} placeholder="you@company.com" /></span></label>
            <label>Password<span className="input-wrap"><LockKeyhole size={17} /><input type={showPassword ? 'text' : 'password'} autoComplete="current-password" required value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} placeholder="Enter your password" /><button className="input-action" type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button></span></label>
            <button className="button button--primary button--wide auth-submit" type="submit" disabled={busy}>{busy ? 'Signing in…' : <>Sign in <ArrowRight size={17} /></>}</button>
          </form>
          <p className="auth-switch">New to APIWatch? <Link to="/register">Create an account</Link></p>
          <p className="auth-legal">By continuing, you agree to keep your API credentials secure.</p>
        </div>
      </section>
    </main>
  )
}
