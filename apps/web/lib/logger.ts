/**
 * Structured Logger
 * 
 * Replaces console.log/error with structured logging.
 * In production, logs can be sent to external services (Sentry, CloudWatch, etc.)
 */

export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
}

interface LogEntry {
  level: LogLevel;
  message: string;
  timestamp: string;
  context?: Record<string, unknown>;
  error?: {
    name: string;
    message: string;
    stack?: string;
  };
}

/**
 * Sanitize context to prevent logging sensitive data
 */
function sanitizeContext(context: Record<string, unknown>): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};
  const sensitiveKeys = ['password', 'token', 'secret', 'key', 'authorization', 'cookie'];
  
  for (const [key, value] of Object.entries(context)) {
    const lowerKey = key.toLowerCase();
    if (sensitiveKeys.some(sensitive => lowerKey.includes(sensitive))) {
      sanitized[key] = '[REDACTED]';
    } else if (value && typeof value === 'object') {
      sanitized[key] = sanitizeContext(value as Record<string, unknown>);
    } else {
      sanitized[key] = value;
    }
  }
  
  return sanitized;
}

/**
 * Format log entry for console output
 */
function formatLog(entry: LogEntry): string {
  const levelNames = ['DEBUG', 'INFO', 'WARN', 'ERROR'];
  const levelName = levelNames[entry.level] || 'UNKNOWN';
  const timestamp = new Date(entry.timestamp).toISOString();
  
  const parts = [
    `[${timestamp}]`,
    `[${levelName}]`,
    entry.message,
  ];
  
  if (entry.context && Object.keys(entry.context).length > 0) {
    parts.push(JSON.stringify(entry.context));
  }
  
  if (entry.error) {
    parts.push(`Error: ${entry.error.name}: ${entry.error.message}`);
    if (entry.error.stack) {
      parts.push(`Stack: ${entry.error.stack}`);
    }
  }
  
  return parts.join(' ');
}

/**
 * Get minimum log level from environment
 */
function getMinLogLevel(): LogLevel {
  const envLevel = process.env.LOG_LEVEL?.toUpperCase();
  switch (envLevel) {
    case 'DEBUG':
      return LogLevel.DEBUG;
    case 'INFO':
      return LogLevel.INFO;
    case 'WARN':
      return LogLevel.WARN;
    case 'ERROR':
      return LogLevel.ERROR;
    default:
      return process.env.NODE_ENV === 'production' ? LogLevel.INFO : LogLevel.DEBUG;
  }
}

const minLogLevel = getMinLogLevel();

export class Logger {
  private context: Record<string, unknown>;
  
  constructor(context?: Record<string, unknown>) {
    this.context = context || {};
  }
  
  /**
   * Create a child logger with additional context
   */
  child(additionalContext: Record<string, unknown>): Logger {
    return new Logger({ ...this.context, ...additionalContext });
  }
  
  /**
   * Internal log method
   */
  private log(
    level: LogLevel,
    message: string,
    context?: Record<string, unknown>,
    error?: Error
  ): void {
    if (level < minLogLevel) {
      return; // Skip if below minimum log level
    }
    
    const entry: LogEntry = {
      level,
      message,
      timestamp: new Date().toISOString(),
      context: sanitizeContext({ ...this.context, ...context }),
      error: error ? {
        name: error.name,
        message: error.message,
        stack: error.stack,
      } : undefined,
    };
    
    const formatted = formatLog(entry);
    
    // Output to console (in production, this could go to external service)
    if (level === LogLevel.ERROR) {
      console.error(formatted);
    } else if (level === LogLevel.WARN) {
      console.warn(formatted);
    } else {
      console.log(formatted);
    }
    
    // Send errors to Sentry if configured (async, fire and forget)
    if (level >= LogLevel.ERROR) {
      // Use setTimeout instead of setImmediate for Edge Runtime compatibility
      // setTimeout with 0 delay is equivalent to setImmediate in Node.js
      const scheduleAsync = typeof setImmediate !== 'undefined' 
        ? setImmediate 
        : (fn: () => void) => setTimeout(fn, 0);
      
      scheduleAsync(async () => {
        try {
          // Dynamic import to avoid issues if Sentry is not configured
          if (process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN) {
            const Sentry = await import('@sentry/nextjs');
            if (error) {
              Sentry.captureException(error, {
                extra: entry.context,
                tags: { logger: 'true' },
              });
            } else {
              Sentry.captureMessage(message, {
                level: 'error',
                extra: entry.context,
                tags: { logger: 'true' },
              });
            }
          }
        } catch {
          // Sentry not available or not configured, ignore
        }
      });
    }
  }
  
  debug(message: string, context?: Record<string, unknown>): void {
    this.log(LogLevel.DEBUG, message, context);
  }
  
  info(message: string, context?: Record<string, unknown>): void {
    this.log(LogLevel.INFO, message, context);
  }
  
  warn(message: string, context?: Record<string, unknown>): void {
    this.log(LogLevel.WARN, message, context);
  }
  
  error(message: string, error?: Error, context?: Record<string, unknown>): void {
    this.log(LogLevel.ERROR, message, context, error);
  }
}

/**
 * Default logger instance
 */
export const logger = new Logger();

/**
 * Create a logger with context
 */
export function createLogger(context: Record<string, unknown>): Logger {
  return new Logger(context);
}

/**
 * Console fallback helper for gradual migration
 * Routes console.log calls through the logger while maintaining console output
 * Use this to replace console.log during migration
 */
export function logWithFallback(
  level: 'debug' | 'info' | 'warn' | 'error',
  message: string,
  ...args: unknown[]
): void {
  const loggerInstance = logger;
  
  // Build context from additional arguments
  const context: Record<string, unknown> = {};
  if (args.length > 0) {
    // If first arg is an object, use it as context
    if (typeof args[0] === 'object' && args[0] !== null && !Array.isArray(args[0])) {
      Object.assign(context, args[0]);
    } else {
      // Otherwise, create a generic context
      context.data = args.length === 1 ? args[0] : args;
    }
  }
  
  // Route through logger
  switch (level) {
    case 'debug':
      loggerInstance.debug(message, context);
      break;
    case 'info':
      loggerInstance.info(message, context);
      break;
    case 'warn':
      loggerInstance.warn(message, context);
      break;
    case 'error':
      // For errors, try to extract Error object
      const error = args.find(arg => arg instanceof Error) as Error | undefined;
      loggerInstance.error(message, error, context);
      break;
  }
  
  // Also output to console for backward compatibility during migration
  // This ensures nothing breaks while we migrate
  const consoleMethod = level === 'error' ? console.error : 
                       level === 'warn' ? console.warn : 
                       console.log;
  consoleMethod(`[Logger ${level.toUpperCase()}]`, message, ...args);
}

