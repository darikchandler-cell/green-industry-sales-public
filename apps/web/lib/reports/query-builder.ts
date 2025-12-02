/**
 * SQL Query Builder for Custom Reports
 * 
 * Safely builds SQL queries from report configuration
 */

import { ALLOWED_TABLES } from '@/lib/ai/schema-context';
import type { ReportConfig, ReportFilter, ReportColumn, ReportJoin, ReportSort } from './types';

export interface BuiltQuery {
  sql: string;
  params: unknown[];
}

/**
 * Build a safe SQL query from report configuration
 */
export function buildQuery(config: ReportConfig): BuiltQuery {
  const params: unknown[] = [];
  let paramIndex = 1;

  // Validate tables
  for (const table of config.dataSource.tables) {
    if (!ALLOWED_TABLES.includes(table)) {
      throw new Error(`Table "${table}" is not allowed`);
    }
  }

  // Build SELECT clause
  const selectClause = buildSelectClause(config.dataSource.columns);

  // Build FROM clause
  const fromClause = buildFromClause(config.dataSource.tables);

  // Build JOIN clauses
  const joinClauses = buildJoinClauses(config.dataSource.joins || []);

  // Build WHERE clause
  const { whereClause, params: whereParams } = buildWhereClause(config.filters, paramIndex);
  params.push(...whereParams);
  paramIndex += whereParams.length;

  // Build GROUP BY clause
  const groupByClause = buildGroupByClause(config.dataSource.groupBy);

  // Build ORDER BY clause
  const orderByClause = buildOrderByClause(config.dataSource.orderBy);

  // Build LIMIT clause
  const limitClause = buildLimitClause(config.dataSource.limit, paramIndex);
  if (config.dataSource.limit) {
    params.push(config.dataSource.limit);
    paramIndex++;
  }

  // Combine all clauses
  const sql = [
    selectClause,
    fromClause,
    ...joinClauses,
    whereClause,
    groupByClause,
    orderByClause,
    limitClause,
  ]
    .filter(clause => clause.length > 0)
    .join(' ');

  return { sql, params };
}

function buildSelectClause(columns: ReportColumn[]): string {
  if (columns.length === 0) {
    throw new Error('At least one column must be selected');
  }

  const selectParts = columns.map(col => {
    // Validate table and column names
    if (!ALLOWED_TABLES.includes(col.table)) {
      throw new Error(`Table "${col.table}" is not allowed`);
    }

    // Sanitize column name (only allow alphanumeric, underscore, dot)
    if (!/^[a-zA-Z0-9_.]+$/.test(col.column)) {
      throw new Error(`Invalid column name: ${col.column}`);
    }

    const tableCol = `${escapeIdentifier(col.table)}.${escapeIdentifier(col.column)}`;
    
    let expression = tableCol;
    
    // Apply aggregation if specified
    if (col.aggregation) {
      switch (col.aggregation) {
        case 'SUM':
          expression = `SUM(${tableCol})`;
          break;
        case 'COUNT':
          expression = `COUNT(${tableCol})`;
          break;
        case 'COUNT_DISTINCT':
          expression = `COUNT(DISTINCT ${tableCol})`;
          break;
        case 'AVG':
          expression = `AVG(${tableCol})`;
          break;
        case 'MIN':
          expression = `MIN(${tableCol})`;
          break;
        case 'MAX':
          expression = `MAX(${tableCol})`;
          break;
        default:
          throw new Error(`Unknown aggregation: ${col.aggregation}`);
      }
    }

    // Add alias if specified
    if (col.alias) {
      if (!/^[a-zA-Z0-9_]+$/.test(col.alias)) {
        throw new Error(`Invalid alias: ${col.alias}`);
      }
      return `${expression} AS ${escapeIdentifier(col.alias)}`;
    }

    return expression;
  });

  return `SELECT ${selectParts.join(', ')}`;
}

function buildFromClause(tables: string[]): string {
  if (tables.length === 0) {
    throw new Error('At least one table must be specified');
  }

  const primaryTable = escapeIdentifier(tables[0]);
  return `FROM ${primaryTable}`;
}

function buildJoinClauses(joins: ReportJoin[]): string[] {
  return joins.map(join => {
    // Validate tables
    if (!ALLOWED_TABLES.includes(join.from.table) || !ALLOWED_TABLES.includes(join.to.table)) {
      throw new Error(`Invalid join: table not allowed`);
    }

    // Sanitize column names
    if (!/^[a-zA-Z0-9_]+$/.test(join.from.column) || !/^[a-zA-Z0-9_]+$/.test(join.to.column)) {
      throw new Error(`Invalid join: invalid column name`);
    }

    const joinType = join.type.toUpperCase();
    const fromTable = escapeIdentifier(join.from.table);
    const fromCol = escapeIdentifier(join.from.column);
    const toTable = escapeIdentifier(join.to.table);
    const toCol = escapeIdentifier(join.to.column);

    return `${joinType} JOIN ${toTable} ON ${fromTable}.${fromCol} = ${toTable}.${toCol}`;
  });
}

function buildWhereClause(filters: ReportFilter[], startParamIndex: number): { whereClause: string; params: unknown[] } {
  if (filters.length === 0) {
    return { whereClause: '', params: [] };
  }

  const conditions: string[] = [];
  const params: unknown[] = [];
  let paramIndex = startParamIndex;

  for (const filter of filters) {
    // Parse table.column format
    const parts = filter.column.split('.');
    if (parts.length !== 2) {
      throw new Error(`Invalid column format: ${filter.column}. Expected format: table.column`);
    }

    const [table, column] = parts;

    // Validate table
    if (!ALLOWED_TABLES.includes(table)) {
      throw new Error(`Table "${table}" is not allowed`);
    }

    // Sanitize column name
    if (!/^[a-zA-Z0-9_]+$/.test(column)) {
      throw new Error(`Invalid column name: ${column}`);
    }

    const tableCol = `${escapeIdentifier(table)}.${escapeIdentifier(column)}`;
    let condition: string;

    switch (filter.operator) {
      case 'equals':
        condition = `${tableCol} = $${paramIndex}`;
        params.push(filter.value);
        paramIndex++;
        break;

      case 'not_equals':
        condition = `${tableCol} != $${paramIndex}`;
        params.push(filter.value);
        paramIndex++;
        break;

      case 'contains':
        condition = `${tableCol}::text ILIKE $${paramIndex}`;
        params.push(`%${filter.value}%`);
        paramIndex++;
        break;

      case 'not_contains':
        condition = `${tableCol}::text NOT ILIKE $${paramIndex}`;
        params.push(`%${filter.value}%`);
        paramIndex++;
        break;

      case 'starts_with':
        condition = `${tableCol}::text ILIKE $${paramIndex}`;
        params.push(`${filter.value}%`);
        paramIndex++;
        break;

      case 'ends_with':
        condition = `${tableCol}::text ILIKE $${paramIndex}`;
        params.push(`%${filter.value}`);
        paramIndex++;
        break;

      case 'greater_than':
        condition = `${tableCol} > $${paramIndex}`;
        params.push(filter.value);
        paramIndex++;
        break;

      case 'less_than':
        condition = `${tableCol} < $${paramIndex}`;
        params.push(filter.value);
        paramIndex++;
        break;

      case 'greater_than_or_equal':
        condition = `${tableCol} >= $${paramIndex}`;
        params.push(filter.value);
        paramIndex++;
        break;

      case 'less_than_or_equal':
        condition = `${tableCol} <= $${paramIndex}`;
        params.push(filter.value);
        paramIndex++;
        break;

      case 'between':
        if (!Array.isArray(filter.value) || filter.value.length !== 2) {
          throw new Error('Between operator requires array of two values');
        }
        condition = `${tableCol} BETWEEN $${paramIndex} AND $${paramIndex + 1}`;
        params.push(filter.value[0], filter.value[1]);
        paramIndex += 2;
        break;

      case 'in':
        if (!Array.isArray(filter.value)) {
          throw new Error('In operator requires array of values');
        }
        if (filter.value.length === 0) {
          continue; // Skip empty IN clause
        }
        const inParams = filter.value.map((_, i) => `$${paramIndex + i}`).join(', ');
        condition = `${tableCol} IN (${inParams})`;
        params.push(...filter.value);
        paramIndex += filter.value.length;
        break;

      case 'not_in':
        if (!Array.isArray(filter.value)) {
          throw new Error('Not in operator requires array of values');
        }
        if (filter.value.length === 0) {
          continue; // Skip empty NOT IN clause
        }
        const notInParams = filter.value.map((_, i) => `$${paramIndex + i}`).join(', ');
        condition = `${tableCol} NOT IN (${notInParams})`;
        params.push(...filter.value);
        paramIndex += filter.value.length;
        break;

      case 'is_null':
        condition = `${tableCol} IS NULL`;
        break;

      case 'is_not_null':
        condition = `${tableCol} IS NOT NULL`;
        break;

      default:
        throw new Error(`Unknown filter operator: ${filter.operator}`);
    }

    conditions.push(condition);
  }

  if (conditions.length === 0) {
    return { whereClause: '', params: [] };
  }

  return {
    whereClause: `WHERE ${conditions.join(' AND ')}`,
    params,
  };
}

function buildGroupByClause(groupBy: string[] | undefined): string {
  if (!groupBy || groupBy.length === 0) {
    return '';
  }

  // Validate and sanitize group by columns
  const sanitized = groupBy.map(col => {
    const parts = col.split('.');
    if (parts.length !== 2) {
      throw new Error(`Invalid group by column format: ${col}`);
    }
    const [table, column] = parts;
    if (!ALLOWED_TABLES.includes(table)) {
      throw new Error(`Table "${table}" is not allowed`);
    }
    if (!/^[a-zA-Z0-9_]+$/.test(column)) {
      throw new Error(`Invalid column name: ${column}`);
    }
    return `${escapeIdentifier(table)}.${escapeIdentifier(column)}`;
  });

  return `GROUP BY ${sanitized.join(', ')}`;
}

function buildOrderByClause(orderBy: ReportSort[] | undefined): string {
  if (!orderBy || orderBy.length === 0) {
    return '';
  }

  const sanitized = orderBy.map(sort => {
    const parts = sort.column.split('.');
    if (parts.length !== 2) {
      // Might be an alias or aggregated column
      if (!/^[a-zA-Z0-9_]+$/.test(sort.column)) {
        throw new Error(`Invalid order by column: ${sort.column}`);
      }
      const direction = sort.direction.toUpperCase() === 'DESC' ? 'DESC' : 'ASC';
      return `${escapeIdentifier(sort.column)} ${direction}`;
    }

    const [table, column] = parts;
    if (!ALLOWED_TABLES.includes(table)) {
      throw new Error(`Table "${table}" is not allowed`);
    }
    if (!/^[a-zA-Z0-9_]+$/.test(column)) {
      throw new Error(`Invalid column name: ${column}`);
    }
    const direction = sort.direction.toUpperCase() === 'DESC' ? 'DESC' : 'ASC';
    return `${escapeIdentifier(table)}.${escapeIdentifier(column)} ${direction}`;
  });

  return `ORDER BY ${sanitized.join(', ')}`;
}

function buildLimitClause(limit: number | undefined, paramIndex: number): string {
  if (!limit || limit <= 0) {
    return '';
  }

  if (limit > 10000) {
    throw new Error('Limit cannot exceed 10000');
  }

  return `LIMIT $${paramIndex}`;
}

/**
 * Escape SQL identifier (table/column names)
 * Only allows alphanumeric and underscore
 */
function escapeIdentifier(identifier: string): string {
  if (!/^[a-zA-Z0-9_]+$/.test(identifier)) {
    throw new Error(`Invalid identifier: ${identifier}`);
  }
  return `"${identifier}"`;
}

