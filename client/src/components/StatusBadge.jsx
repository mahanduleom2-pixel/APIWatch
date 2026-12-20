export default function StatusBadge({ status }) {
  const normalized = status || 'UNKNOWN'
  return <span className={`status-badge status-badge--${normalized.toLowerCase()}`}>{normalized}</span>
}
