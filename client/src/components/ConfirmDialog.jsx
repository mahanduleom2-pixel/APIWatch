import { useEffect } from 'react'
import { AlertTriangle, X } from 'lucide-react'

export default function ConfirmDialog({ title, description, confirmLabel = 'Confirm', busy, onCancel, onConfirm }) {
  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape' && !busy) onCancel()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [busy, onCancel])

  return (
    <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && !busy && onCancel()}>
      <section className="dialog confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title">
        <button className="dialog__close" type="button" onClick={onCancel} disabled={busy} aria-label="Close"><X size={18} /></button>
        <span className="confirm-dialog__icon"><AlertTriangle size={22} /></span>
        <h2 id="confirm-title">{title}</h2>
        <p>{description}</p>
        <div className="dialog__actions">
          <button className="button button--secondary" type="button" onClick={onCancel} disabled={busy}>Cancel</button>
          <button className="button button--danger" type="button" onClick={onConfirm} disabled={busy}>{busy ? 'Please wait…' : confirmLabel}</button>
        </div>
      </section>
    </div>
  )
}
