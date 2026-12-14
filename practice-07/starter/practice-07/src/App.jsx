import { useState } from 'react';
import { tasks as initialTasks, categories } from './data.js';
import { createInitialFilters } from './variant.js';
import { addTask, getTaskStats, removeTask, selectTasks, toggleTask, updateTask } from './domain/task-service.js';
import TaskForm from './components/TaskForm.jsx';
import TaskFilters from './components/TaskFilters.jsx';
import TaskList from './components/TaskList.jsx';
import TaskStats from './components/TaskStats.jsx';

export default function App() {
  const [tasks, setTasks] = useState(() => initialTasks.map(task => ({ ...task })));
  const [filters, setFilters] = useState(createInitialFilters);
  const [editingId, setEditingId] = useState(null);
  const [message, setMessage] = useState('');

  const visibleTasks = selectTasks(tasks, filters);
  const stats = getTaskStats(tasks);
  const editingTask = editingId === null ? null : tasks.find(task => task.id === editingId) ?? null;

  const handleSave = value => {
    if (editingId !== null) {
      if (!tasks.some(task => task.id === editingId)) {
        setEditingId(null);
        setMessage('Задача больше не существует.');
        return false;
      }
      setTasks(previous => updateTask(previous, editingId, value));
      setEditingId(null);
      setMessage('Задача успешно обновлена.');
      return true;
    }

    setTasks(previous => {
      const nextId = previous.length > 0
        ? Math.max(...previous.map(task => task.id)) + 1
        : 1;
      return addTask(previous, value, nextId);
    });
    setMessage('Новая задача успешно добавлена.');
    return true;
  };

  const handleToggle = id => {
    setTasks(previous => toggleTask(previous, id));
    setMessage('Статус задачи обновлён.');
  };

  const handleEdit = id => {
    if (!tasks.some(task => task.id === id)) return;
    setEditingId(id);
    setMessage('');
  };

  const handleDelete = id => {
    const task = tasks.find(item => item.id === id);
    if (!task) return;
    if (!window.confirm(`Удалить задачу «${task.title}»?`)) return;

    setTasks(previous => removeTask(previous, id));
    if (editingId === id) setEditingId(null);
    setMessage('Задача удалена.');
  };

  const handleCancel = () => {
    setEditingId(null);
    setMessage('Редактирование отменено.');
  };

  return (
    <main className="app-shell">
      <header className="hero">
        <div className="hero__content">
          <p className="eyebrow eyebrow--light">Технологии индустриального программирования · ПР7</p>
          <h1>Мои задачи</h1>
          <p className="hero__description">Компонентный интерфейс на React. Изменения хранятся в памяти страницы.</p>
        </div>
        <div className="hero__icon" aria-hidden="true">✓</div>
      </header>

      <div className="notice" role="status" aria-live="polite">
        {message || `Загружено ${tasks.length} задач и ${categories.length} категории.`}
      </div>

      <TaskStats stats={stats} />
      <TaskFilters filters={filters} categories={categories} onChange={setFilters} />
      <TaskForm
        key={editingId ?? 'new'}
        categories={categories}
        initialTask={editingTask}
        onSave={handleSave}
        onCancel={handleCancel}
      />
      <TaskList
        tasks={visibleTasks}
        categories={categories}
        onToggle={handleToggle}
        onEdit={handleEdit}
        onDelete={handleDelete}
      />

      <footer className="app-footer">
        <span>Практическая работа №7</span>
        <span>Вариант 4 · Средний приоритет</span>
      </footer>
    </main>
  );
}
