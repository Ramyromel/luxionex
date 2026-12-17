export type MemoryEntry = {
  key: string;
  value: unknown;
  ttl?: number;
  createdAt: number;
  updatedAt: number;
};

export class MemoryStore {
  private state = new Map<string, MemoryEntry>();

  set(key: string, value: unknown, ttl?: number) {
    if (typeof key !== "string" || key.length === 0 || key.length > 256) {
      throw new Error("Memory key must be a non-empty string up to 256 characters.");
    }
    if (ttl !== undefined && (!Number.isSafeInteger(ttl) || ttl < 0)) {
      throw new Error("Memory TTL must be a non-negative safe integer.");
    }
    const now = Date.now();
    this.state.set(key, {
      key,
      value,
      ttl,
      createdAt: this.state.get(key)?.createdAt ?? now,
      updatedAt: now,
    });
  }

  get<T = unknown>(key: string): T | undefined {
    const entry = this.state.get(key);
    if (!entry) return undefined;
    if (entry.ttl !== undefined && Date.now() - entry.createdAt >= entry.ttl) {
      this.state.delete(key);
      return undefined;
    }
    return entry.value as T;
  }

  has(key: string): boolean {
    return this.get(key) !== undefined;
  }

  delete(key: string): boolean {
    return this.state.delete(key);
  }

  keys(): string[] {
    return [...this.state.keys()];
  }

  snapshot(): Record<string, unknown> {
    const result: Record<string, unknown> = Object.create(null);
    for (const key of this.keys()) {
      const value = this.get(key);
      if (value !== undefined) result[key] = value;
    }
    return result;
  }

  clear() {
    this.state.clear();
  }
}

export const memoryStore = new MemoryStore();
