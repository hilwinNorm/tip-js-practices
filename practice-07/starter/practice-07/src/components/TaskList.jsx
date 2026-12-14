import TaskItem from './TaskItem.jsx';

export default function TaskList({ tasks, categories, onToggle, onEdit, onDelete }) {
  const categoryById = new Map(categories.map(category => [category.id, category.name]));

  return (
    <section className="panel" aria-label="Список задач">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Ваш план</p>
          <h2>Задачи</h2>
        </div>
        <span className="result-count">Найдено: {tasks.length}</span>
      </div>

      {tasks.length === 0 ? (
        <div className="empty-state" role="status">
          <span className="empty-state__icon" aria-hidden="true">✓</span>
          <h3>Ничего не найдено</h3>
          <p>Измените фильтры или добавьте новую задачу.</p>
        </div>
      ) : (
        <ul className="task-list">
          {tasks.map(task => (
            <TaskItem
              key={task.id}
              task={task}
              categoryName={categoryById.get(task.categoryId)}
              onToggle={onToggle}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
