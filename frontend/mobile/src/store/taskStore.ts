import { create } from 'zustand';
import { getApiErrorMessage, Task, tasksApi } from '@/services/api';
import { useAuthStore } from '@/store/authStore';
import { isMine } from '@/utils/tasks';

// The crew member's tasks, shared by every crew screen and the bar above the tabs.

interface TaskState {
  tasks: Task[];
  isLoading: boolean;
  loaded: boolean;
  error: string;
  fetchTasks: () => Promise<void>;
}

export const useTaskStore = create<TaskState>((set) => ({
  tasks: [],
  isLoading: false,
  loaded: false,
  error: '',
  fetchTasks: async () => {
    set({ isLoading: true, error: '' });
    try {
      const { data } = await tasksApi.getAll();
      const me = useAuthStore.getState().user?.userId ?? '';
      set({ tasks: (data.tasks ?? []).filter((t) => isMine(t, me)) });
    } catch (err) {
      set({ error: getApiErrorMessage(err) });
    } finally {
      set({ isLoading: false, loaded: true });
    }
  },
}));

/** The task being worked on right now, if any. */
export const useCurrentTask = () =>
  useTaskStore((s) => s.tasks.find((t) => t.status === 'in_progress'));

// Phones are shared: one person's tasks never stay for the next one.
useAuthStore.subscribe((now, before) => {
  if (now.user?.userId !== before.user?.userId) {
    useTaskStore.setState({ tasks: [], loaded: false, error: '' });
  }
});
