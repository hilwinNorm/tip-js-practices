export default function TaskFilters({ filters, categories, onChange }) {
  const update = (field, value) => onChange({ ...filters, [field]: value });

  return (
    <section className="panel" aria-label="Фильтры">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Быстрый поиск</p>
          <h2>Фильтры</h2>
        </div>
        <button
          className="button button--quiet"
          type="button"
          onClick={() => onChange({ q: '', completed: '', priority: '', categoryId: '' })}
        >
          Сбросить фильтры
        </button>
      </div>

      <div className="filters-grid">
        <div className="field field--search">
          <label htmlFor="filter-query">Поиск по названию</label>
          <input
            id="filter-query"
            type="search"
            value={filters.q}
            onChange={event => update('q', event.target.value)}
            placeholder="Например, React"
          />
        </div>

        <div className="field">
          <label htmlFor="filter-completed">Статус</label>
          <select id="filter-completed" value={filters.completed} onChange={event => update('completed', event.target.value)}>
            <option value="">Все статусы</option>
            <option value="false">В работе</option>
            <option value="true">Выполнена</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="filter-priority">Приоритет</label>
          <select id="filter-priority" value={filters.priority} onChange={event => update('priority', event.target.value)}>
            <option value="">Любой приоритет</option>
            <option value="low">Низкий</option>
            <option value="medium">Средний</option>
            <option value="high">Высокий</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="filter-category">Категория</label>
          <select id="filter-category" value={filters.categoryId} onChange={event => update('categoryId', event.target.value)}>
            <option value="">Все категории</option>
            {categories.map(category => (
              <option key={category.id} value={String(category.id)}>{category.name}</option>
            ))}
          </select>
        </div>
      </div>
    </section>
  );
}
