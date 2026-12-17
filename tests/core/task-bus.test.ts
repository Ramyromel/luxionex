import { TaskBus } from "@/core/task-bus/index";

describe("TaskBus", () => {
  it("does not claim success when no queue or executor exists", () => {
    const bus = new TaskBus();
    const result = bus.dispatch({ id: "1", type: "test.action", payload: { x: 42 } });

    expect(result).toEqual({
      ok: false,
      status: "not_implemented",
      taskId: "1",
      reason: "TASK_BUS_NOT_IMPLEMENTED",
    });
    expect("success" in result).toBe(false);
  });

  it("does not echo potentially sensitive task payloads", () => {
    const bus = new TaskBus();
    const result = bus.dispatch({
      id: "2",
      type: "foo.bar",
      payload: { token: "must-not-be-returned" },
    });

    expect(JSON.stringify(result)).not.toContain("must-not-be-returned");
  });
});
