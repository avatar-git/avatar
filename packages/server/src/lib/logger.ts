/**
 * Structured Logger
 *
 * JSON-structured logging with correlation IDs for distributed tracing.
 * Every log entry includes: timestamp, level, correlationId, service, message, data.
 *
 * Usage:
 *   const log = createLogger({ service: 'reconstruction', correlationId });
 *   log.info('Job started', { jobId, imageCount: 5 });
 *
 * Output (single JSON line per entry):
 *   {"timestamp":"...","level":"info","correlationId":"cor_abc","service":"reconstruction","message":"Job started","jobId":"...","imageCount":5}
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface LogContext {
  correlationId?: string;
  tenantId?: string;
  projectId?: string;
  jobId?: string;
  service?: string;
}

interface LogEntry {
  timestamp: string;
  level: LogLevel;
  correlationId: string | undefined;
  tenantId: string | undefined;
  service: string | undefined;
  message: string;
  [key: string]: unknown;
}

export interface Logger {
  debug(message: string, data?: Record<string, unknown>): void;
  info(message: string, data?: Record<string, unknown>): void;
  warn(message: string, data?: Record<string, unknown>): void;
  error(message: string, data?: Record<string, unknown>): void;
  child(context: Partial<LogContext>): Logger;
}

const LOG_LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

/** Minimum log level. Controlled via LOG_LEVEL env var. Defaults to 'info'. */
function getMinLevel(): LogLevel {
  const env = (typeof process !== 'undefined' && process.env?.LOG_LEVEL) || 'info';
  if (env in LOG_LEVEL_PRIORITY) return env as LogLevel;
  return 'info';
}

function shouldLog(level: LogLevel): boolean {
  return LOG_LEVEL_PRIORITY[level] >= LOG_LEVEL_PRIORITY[getMinLevel()];
}

function formatEntry(level: LogLevel, context: LogContext, message: string, data?: Record<string, unknown>): LogEntry {
  return {
    timestamp: new Date().toISOString(),
    level,
    correlationId: context.correlationId,
    tenantId: context.tenantId,
    service: context.service,
    message,
    ...(context.projectId ? { projectId: context.projectId } : {}),
    ...(context.jobId ? { jobId: context.jobId } : {}),
    ...data,
  };
}

function emit(entry: LogEntry): void {
  const line = JSON.stringify(entry);
  switch (entry.level) {
    case 'error':
      console.error(line);
      break;
    case 'warn':
      console.warn(line);
      break;
    default:
      console.log(line);
  }
}

/**
 * Create a structured logger with the given default context.
 * All log entries inherit the context fields (correlationId, tenantId, service, etc.).
 * Use .child() to derive a logger with additional context.
 */
export function createLogger(defaultContext: LogContext = {}): Logger {
  const ctx = { ...defaultContext };

  function log(level: LogLevel, message: string, data?: Record<string, unknown>): void {
    if (!shouldLog(level)) return;
    emit(formatEntry(level, ctx, message, data));
  }

  return {
    debug: (msg, data) => log('debug', msg, data),
    info: (msg, data) => log('info', msg, data),
    warn: (msg, data) => log('warn', msg, data),
    error: (msg, data) => log('error', msg, data),
    child: (extra) => createLogger({ ...ctx, ...extra }),
  };
}
