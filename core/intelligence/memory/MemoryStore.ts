export class MemoryStore {
  private state: Record<string, unknown> = Object.create(null);

  set(key: string, value: unknown) {
    if (typeof key !== "string" || key.length === 0 || key.length > 256) {
      throw new Error("Memory key must be a non-empty string up to 256 characters.");
    }
    this.state[key] = value;
  }

  get(key: string): unknown {
    return this.state[key];
  }

  snapshot(): Record<string, unknown> {
    return { ...this.state };
  }
}

export const memoryStore = new MemoryStore();
