export type Task = {
  id: string;
  type: string;
  payload?: unknown;
};

export type TaskDispatchResult = {
  ok: false;
  status: "not_implemented";
  taskId: string | null;
  reason: "TASK_BUS_NOT_IMPLEMENTED";
};

/**
 * Placeholder only.
 *
 * This class does not enqueue, persist, schedule, or execute tasks. It must
 * never return a success-shaped result until a real queue/consumer contract
 * exists and has been verified.
 */
export class TaskBus {
  dispatch(task: Task): TaskDispatchResult {
    const taskId =
      task && typeof task.id === "string" && task.id.length > 0
        ? task.id
        : null;

    return {
      ok: false,
      status: "not_implemented",
      taskId,
      reason: "TASK_BUS_NOT_IMPLEMENTED",
    };
  }
}

export const taskBus = new TaskBus();
