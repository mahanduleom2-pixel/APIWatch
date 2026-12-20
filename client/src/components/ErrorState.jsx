import { AlertCircle, RefreshCw } from 'lucide-react'

export default function ErrorState({ message, onRetry }) {
  return (
    <div className="error-state" role="alert">
      <AlertCircle size={19} />
      <span>{message}</span>
      {onRetry && <button className="button button--text" type="button" onClick={onRetry}><RefreshCw size={15} /> Retry</button>}
    </div>
  )
}
