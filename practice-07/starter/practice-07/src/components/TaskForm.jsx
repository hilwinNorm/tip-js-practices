import { useState } from 'react';
import { validateTaskDraft } from '../domain/task-service.js';

function makeInitialDraft(task, categories) {
  return {
    title: task?.title ?? '',
    priority: task?.priority ?? 'medium',
    categoryId: String(task?.categoryId ?? categories[0]?.id ?? ''),
  };
}

export default function TaskForm({ categories, initialTask = null, onSave, onCancel }) {
  const [draft, setDraft] = useState(() => makeInitialDraft(initialTask, categories));
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');

  const updateField = (field, value) => {
    setDraft(previous => ({ ...previous, [field]: value }));
    setErrors(previous => ({ ...previous, [field]: undefined }));
    setFormError('');
    setNotice('');
  };

  const handleSubmit = event => {
    event.preventDefault();
    setNotice('');
    const result = validateTaskDraft(draft, categories);
    setErrors(result.errors);

    if (!result.valid) {
      setFormError('Проверьте поля формы.');
      return;
    }

    const saved = onSave(result.value);
    if (!saved) {
      setFormError('Не удалось сохранить задачу. Возможно, она уже была удалена.');
      return;
    }

    if (!initialTask) {
      setDraft(makeInitialDraft(null, categories));
      setErrors({});
    }
    setFormError('');
    setNotice(initialTask ? 'Изменения сохранены.' : 'Задача добавлена.');
  };

  const handleCancel = () => {
    setDraft(makeInitialDraft(null, categories));
    setErrors({});
    setFormError('');
    setNotice('Редактирование отменено.');
    onCancel?.();
  };

  return (
    <section className="panel" aria-label="Форма задачи">
      <div className="section-heading">
        <div>
          <p className="eyebrow">{initialTask ? 'Изменение записи' : 'Новая запись'}</p>
          <h2>{initialTask ? 'Редактировать задачу' : 'Добавить задачу'}</h2>
        </div>
        {initialTask && <span className="editing-badge">ID {initialTask.id}</span>}
      </div>

      <form className="task-form" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor="task-title">Название задачи</label>
          <input
            id="task-title"
            name="title"
            type="text"
            value={draft.title}
            onChange={event => updateField('title', event.target.value)}
            placeholder="Что нужно сделать?"
            aria-invalid={Boolean(errors.title)}
            aria-describedby={errors.title ? 'task-title-error' : undefined}
          />
          {errors.title && <p className="field-error" id="task-title-error">{errors.title}</p>}
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="task-priority">Приоритет</label>
            <select
              id="task-priority"
              name="priority"
              value={draft.priority}
              onChange={event => updateField('priority', event.target.value)}
              aria-invalid={Boolean(errors.priority)}
              aria-describedby={errors.priority ? 'task-priority-error' : undefined}
            >
              <option value="low">Низкий</option>
              <option value="medium">Средний</option>
              <option value="high">Высокий</option>
            </select>
            {errors.priority && <p className="field-error" id="task-priority-error">{errors.priority}</p>}
          </div>

          <div className="field">
            <label htmlFor="task-category">Категория</label>
            <select
              id="task-category"
              name="categoryId"
              value={draft.categoryId}
              onChange={event => updateField('categoryId', event.target.value)}
              aria-invalid={Boolean(errors.categoryId)}
              aria-describedby={errors.categoryId ? 'task-category-error' : undefined}
            >
              {categories.map(category => (
                <option key={category.id} value={String(category.id)}>{category.name}</option>
              ))}
            </select>
            {errors.categoryId && <p className="field-error" id="task-category-error">{errors.categoryId}</p>}
          </div>
        </div>

        <div className="form-actions">
          <button className="button button--primary" type="submit">
            {initialTask ? 'Сохранить изменения' : 'Добавить задачу'}
          </button>
          {initialTask && <button className="button button--secondary" type="button" onClick={handleCancel}>Отмена</button>}
        </div>
        {formError && <p className="form-message form-message--error" role="alert">{formError}</p>}
        {notice && <p className="form-message form-message--success" role="status">{notice}</p>}
      </form>
    </section>
  );
}
