/**
 * Minimal Database-Only Configuration
 * 
 * Used by scripts that only need database access (like migrations and backfills).
 * Only requires NEON_DATABASE_URL environment variable.
 */

import { ConfigError } from './errors.js';

export interface DbOnlyConfig {
  databaseUrl: string;
}

export function loadDbOnlyConfig(): DbOnlyConfig {
  const databaseUrl = process.env.NEON_DATABASE_URL;
  if (!databaseUrl) {
    throw new ConfigError('NEON_DATABASE_URL environment variable is required');
  }
  
  return {
    databaseUrl,
  };
}

