/**
 * Custom Error Classes
 * 
 * Domain-specific error types for better error handling
 */

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

export class DatabaseError extends Error {
  constructor(message: string, public cause?: Error) {
    super(message);
    this.name = 'DatabaseError';
  }
}

export class SyncError extends Error {
  constructor(
    message: string,
    public storeCode?: string,
    public cause?: Error
  ) {
    super(message);
    this.name = 'SyncError';
  }
}

export class APIError extends Error {
  constructor(
    message: string,
    public statusCode: number = 500,
    public cause?: Error
  ) {
    super(message);
    this.name = 'APIError';
  }
}

export class ValidationError extends Error {
  constructor(message: string, public field?: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

