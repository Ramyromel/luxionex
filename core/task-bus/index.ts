export type Task = {
  id: string;
  type: string;
  payload?: unknown;
};

export class TaskBus {
  dispatch(task: Task) {
    // Payloads may contain user data or credentials; never write them to logs.
    console.info("[TaskBus] dispatch");
    return {
      success: true,
      task,
    };
  }
}

export const taskBus = new TaskBus();
