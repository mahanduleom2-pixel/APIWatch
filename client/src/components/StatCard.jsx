export default function StatCard({ label, value, detail, icon: Icon, tone = 'violet' }) {
  return (
    <article className="stat-card">
      <div className={`stat-card__icon stat-card__icon--${tone}`}><Icon size={19} /></div>
      <div className="stat-card__body">
        <p>{label}</p>
        <strong>{value}</strong>
        <span>{detail}</span>
      </div>
    </article>
  )
}
