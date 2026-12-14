import { useEffect, useRef, useState } from 'react';

const EMPTY_SNAPSHOT = {
  tasks: [],
  categories: [],
  meta: { total: 0 },
};

// Связывает состояние React с учебным API. Загрузка живёт в useEffect,
// а пользовательские изменения выполняются только из обработчиков действий.
export function useTaskData({ api, filters }) {
  const [snapshot, setSnapshot] = useState(EMPTY_SNAPSHOT);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const [mutationError, setMutationError] = useState(null);
  const [pending, setPending] = useState(false);
  const [revision, setRevision] = useState(0);

  const mountedRef = useRef(false);
  const mutationControllerRef = useRef(null);

  // Эффект жизненного цикла отдельно от загрузки: StrictMode может выполнить
  // setup → cleanup → setup, поэтому каждый setup снова отмечает хук активным.
  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      mutationControllerRef.current?.abort();
    };
  }, []);

  const q = filters?.q ?? '';
  const completed = filters?.completed ?? '';
  const priority = filters?.priority ?? '';
  const categoryId = filters?.categoryId ?? '';

  // Каждый набор фильтров и каждый refresh создают отдельный запрос.
  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    setStatus('loading');
    setError(null);

    async function load() {
      try {
        const result = await api.loadInitialData(
          { q, completed, priority, categoryId },
          { signal: controller.signal },
        );

        if (!active || controller.signal.aborted || !mountedRef.current) return;

        setSnapshot(result);
        setError(null);
        setStatus('ready');
      } catch (loadError) {
        // Отмена и результаты предыдущего эффекта не должны портить актуальный UI.
        if (!active || controller.signal.aborted || !mountedRef.current) return;
        if (loadError?.kind === 'aborted') return;

        setError(loadError);
        setStatus('error');
      }
    }

    void load();

    return () => {
      active = false;
      controller.abort();
    };
  }, [api, q, completed, priority, categoryId, revision]);

  function refresh() {
    if (!mountedRef.current) return;
    setRevision((current) => current + 1);
  }

  // Немедленная ref-блокировка предотвращает два синхронных вызова до ререндера.
  async function mutate(operation) {
    if (!mountedRef.current || mutationControllerRef.current !== null) return false;

    const controller = new AbortController();
    mutationControllerRef.current = controller;
    setPending(true);
    setMutationError(null);

    try {
      await operation({ signal: controller.signal });

      if (
        !mountedRef.current
        || mutationControllerRef.current !== controller
        || controller.signal.aborted
      ) {
        return false;
      }

      // true означает, что сама операция записи подтверждена сервером.
      // Последующий GET независим: его ошибка не отменяет результат мутации.
      setRevision((current) => current + 1);
      return true;
    } catch (writeError) {
      if (
        !mountedRef.current
        || mutationControllerRef.current !== controller
        || controller.signal.aborted
      ) {
        return false;
      }

      setMutationError(writeError);
      return false;
    } finally {
      if (mutationControllerRef.current === controller) {
        mutationControllerRef.current = null;
        if (mountedRef.current) setPending(false);
      }
    }
  }

  function saveTask(id, value) {
    return mutate(({ signal }) => (
      id === null
        ? api.createTask(value, { signal })
        : api.updateTask(id, value, { signal })
    ));
  }

  function toggleTask(task) {
    return mutate(({ signal }) => (
      api.setTaskCompleted(task.id, !task.completed, { signal })
    ));
  }

  function deleteTask(id) {
    return mutate(({ signal }) => api.deleteTask(id, { signal }));
  }

  function resetData() {
    return mutate(({ signal }) => api.resetDemoData({ signal }));
  }

  return {
    snapshot,
    status,
    error,
    mutationError,
    pending,
    refresh,
    saveTask,
    toggleTask,
    deleteTask,
    resetData,
  };
}
