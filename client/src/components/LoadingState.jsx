export default function LoadingState({ label = 'Loading…', compact = false }) {
  return (
    <div className={`loading-state${compact ? ' loading-state--compact' : ''}`} role="status">
      <span className="spinner" />
      <span>{label}</span>
    </div>
  )
}
