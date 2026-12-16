export type Task = {
  id: string;
  type: string;
  payload?: unknown;
};

export class TaskBus {
  dispatch(task: Task) {
    // Payloads may contain user data or credentials; never write them to logs.
    console.info("[TaskBus] dispatch", { taskId: task.id, taskType: task.type });
    return {
      success: true,
      task,
    };
  }
}

export const taskBus = new TaskBus();
