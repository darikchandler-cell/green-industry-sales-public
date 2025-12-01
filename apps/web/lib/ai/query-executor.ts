/**
 * Safe SQL Query Executor
 * Executes validated SQL queries and returns formatted results
 */

import { query } from '@/lib/db';
import { validateSQLQuery } from './schema-context';

export interface QueryResult {
  columns: string[];
  rows: any[];
  rowCount: number;
  executionTime: number;
}

export async function executeQuery(sql: string, params: unknown[] = []): Promise<QueryResult> {
  const startTime = Date.now();

  // Validate query
  const validation = validateSQLQuery(sql);
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid SQL query');
  }

  try {
    // Execute query with timeout
    const result = await Promise.race([
      query(sql, params),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Query timeout (30s)')), 30000)
      ),
    ]) as any[];

    const executionTime = Date.now() - startTime;

    if (result.length === 0) {
      return {
        columns: [],
        rows: [],
        rowCount: 0,
        executionTime,
      };
    }

    // Extract column names from first row
    const columns = Object.keys(result[0]);

    return {
      columns,
      rows: result,
      rowCount: result.length,
      executionTime,
    };
  } catch (error) {
    throw new Error(
      error instanceof Error ? error.message : 'Failed to execute query'
    );
  }
}

