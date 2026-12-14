const PRIORITY_LABELS = {
  low: 'Низкий',
  medium: 'Средний',
  high: 'Высокий',
};

export default function TaskItem({ task, categoryName, onToggle, onEdit, onDelete }) {
  return (
    <li className={`task-card${task.completed ? ' task-card--completed' : ''}`}>
      <div className="task-card__main">
        <label className="task-check">
          <input
            type="checkbox"
            checked={task.completed}
            onChange={() => onToggle(task.id)}
            aria-label={`${task.completed ? 'Вернуть в работу' : 'Отметить выполненной'}: ${task.title}`}
          />
          <span className="task-check__mark" aria-hidden="true" />
        </label>
        <div className="task-content">
          <h3 className="task-title">{task.title}</h3>
          <div className="task-meta">
            <span className={`priority-badge priority-badge--${task.priority}`}>
              {PRIORITY_LABELS[task.priority] ?? task.priority}
            </span>
            <span className="category-label">{categoryName ?? 'Без категории'}</span>
            <span className="status-label">{task.completed ? 'Выполнена' : 'В работе'}</span>
          </div>
        </div>
      </div>
      <div className="task-actions">
        <button className="button button--quiet" type="button" onClick={() => onEdit(task.id)}>Редактировать</button>
        <button className="button button--danger-quiet" type="button" onClick={() => onDelete(task.id)}>Удалить</button>
      </div>
    </li>
  );
}
