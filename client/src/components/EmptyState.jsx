import { CircleDashed } from 'lucide-react'

export default function EmptyState({ title, description, action }) {
  return (
    <div className="empty-state">
      <span className="empty-state__icon"><CircleDashed size={23} /></span>
      <h3>{title}</h3>
      <p>{description}</p>
      {action}
    </div>
  )
}
