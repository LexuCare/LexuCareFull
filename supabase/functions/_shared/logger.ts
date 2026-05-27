// Structured JSON logger with trace propagation.
// Every log line is machine-parseable for Logflare / Axiom shipping.

type Level = "debug" | "info" | "warn" | "error";

const newTraceId = (): string => {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
};

export interface LogContext {
  fn: string;
  trace_id: string;
  [k: string]: unknown;
}

export class Logger {
  readonly ctx: LogContext;

  constructor(fn: string, trace_id?: string) {
    this.ctx = { fn, trace_id: trace_id ?? newTraceId() };
  }

  child(extra: Record<string, unknown>): Logger {
    const next = new Logger(this.ctx.fn, this.ctx.trace_id);
    Object.assign(next.ctx, this.ctx, extra);
    return next;
  }

  private emit(level: Level, msg: string, extra?: Record<string, unknown>) {
    const line = JSON.stringify({
      ts: new Date().toISOString(),
      level,
      msg,
      ...this.ctx,
      ...(extra ?? {}),
    });
    if (level === "error") console.error(line);
    else if (level === "warn") console.warn(line);
    else console.log(line);
  }

  debug(msg: string, extra?: Record<string, unknown>) { this.emit("debug", msg, extra); }
  info(msg: string, extra?: Record<string, unknown>) { this.emit("info", msg, extra); }
  warn(msg: string, extra?: Record<string, unknown>) { this.emit("warn", msg, extra); }
  error(msg: string, extra?: Record<string, unknown>) { this.emit("error", msg, extra); }
}

export const loggerFor = (fn: string, req?: Request): Logger => {
  const traceFromHeader =
    req?.headers.get("x-trace-id") ?? req?.headers.get("traceparent") ?? undefined;
  return new Logger(fn, traceFromHeader);
};
