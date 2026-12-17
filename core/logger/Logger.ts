export type LogLevel = "debug" | "info" | "warn" | "error";

export type LogEntry = {
  level: LogLevel;
  message: string;
  context?: string;
  timestamp: number;
  data?: unknown;
};

const LEVELS: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

const MAX_LOG_ENTRIES = 500;
const MAX_LOG_DEPTH = 4;
const MAX_LOG_STRING_LENGTH = 512;
const MAX_LOG_COLLECTION_ITEMS = 30;
const SENSITIVE_KEY = /authorization|cookie|password|secret|token|api.?key|private.?key|credential/i;

function scrubString(value: string): string {
  return value
    .replace(/\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi, "Bearer [REDACTED]")
    .replace(/\b(?:sk-[A-Za-z0-9_-]{12,}|gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g, "[REDACTED]")
    .slice(0, MAX_LOG_STRING_LENGTH);
}

function sanitizeLogValue(value: unknown, depth = 0, seen = new WeakSet<object>()): unknown {
  if (typeof value === "string") return scrubString(value);
  if (value === null || typeof value === "number" || typeof value === "boolean" || value === undefined) {
    return value;
  }
  if (typeof value !== "object") return "[UNSUPPORTED VALUE]";
  if (depth >= MAX_LOG_DEPTH) return "[MAX DEPTH]";
  if (seen.has(value)) return "[CIRCULAR]";
  seen.add(value);

  if (Array.isArray(value)) {
    return value.slice(0, MAX_LOG_COLLECTION_ITEMS).map((item) =>
      sanitizeLogValue(item, depth + 1, seen)
    );
  }

  const output: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>).slice(0, MAX_LOG_COLLECTION_ITEMS)) {
    output[key] = SENSITIVE_KEY.test(key)
      ? "[REDACTED]"
      : sanitizeLogValue(item, depth + 1, seen);
  }
  return output;
}

export class Logger {
  private entries: LogEntry[] = [];
  private minLevel: LogLevel;

  constructor(minLevel: LogLevel = "info") {
    this.minLevel = minLevel;
  }

  private log(level: LogLevel, message: string, data?: unknown, context?: string) {
    if (LEVELS[level] < LEVELS[this.minLevel]) return;

    const safeMessage = scrubString(message);
    const safeData = sanitizeLogValue(data);
    const entry: LogEntry = {
      level,
      message: safeMessage,
      context,
      timestamp: Date.now(),
      data: safeData,
    };

    this.entries.push(entry);
    if (this.entries.length > MAX_LOG_ENTRIES) {
      this.entries.splice(0, this.entries.length - MAX_LOG_ENTRIES);
    }

    const prefix = context ? `[${context}]` : "";
    const line = `[${level.toUpperCase()}]${prefix} ${safeMessage}`;

    if (level === "error") console.error(line, safeData ?? "");
    else if (level === "warn") console.warn(line, safeData ?? "");
    else console.log(line, safeData ?? "");
  }

  debug(message: string, data?: unknown, context?: string) {
    this.log("debug", message, data, context);
  }

  info(message: string, data?: unknown, context?: string) {
    this.log("info", message, data, context);
  }

  warn(message: string, data?: unknown, context?: string) {
    this.log("warn", message, data, context);
  }

  error(message: string, data?: unknown, context?: string) {
    this.log("error", message, data, context);
  }

  child(context: string): ContextLogger {
    return new ContextLogger(this, context);
  }

  getEntries(): LogEntry[] {
    return this.entries.map((entry) => ({ ...entry }));
  }

  clear() {
    this.entries = [];
  }
}

export class ContextLogger {
  constructor(private readonly logger: Logger, private readonly context: string) {}

  debug(message: string, data?: unknown) { this.logger.debug(message, data, this.context); }
  info(message: string, data?: unknown)  { this.logger.info(message, data, this.context); }
  warn(message: string, data?: unknown)  { this.logger.warn(message, data, this.context); }
  error(message: string, data?: unknown) { this.logger.error(message, data, this.context); }
}

export const logger = new Logger(
  (process.env.LOG_LEVEL as LogLevel | undefined) ?? "info"
);
