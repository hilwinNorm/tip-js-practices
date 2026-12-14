export default function TaskStats({ stats }) {
  return (
    <section className="panel" aria-label="Статистика">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Общий прогресс</p>
          <h2>Статистика</h2>
        </div>
      </div>
      <div className="stats-grid">
        <article className="stat-card">
          <span className="stat-label">Всего задач</span>
          <strong className="stat-value">{stats.total}</strong>
        </article>
        <article className="stat-card stat-card--success">
          <span className="stat-label">Выполнено</span>
          <strong className="stat-value">{stats.completed}</strong>
        </article>
        <article className="stat-card stat-card--active">
          <span className="stat-label">В работе</span>
          <strong className="stat-value">{stats.active}</strong>
        </article>
      </div>
    </section>
  );
}
