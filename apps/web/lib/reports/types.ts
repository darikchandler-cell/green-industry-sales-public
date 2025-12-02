/**
 * Custom Reports Types
 * 
 * TypeScript interfaces for custom report builder configuration
 */

export type AggregationType = 'SUM' | 'COUNT' | 'AVG' | 'MIN' | 'MAX' | 'COUNT_DISTINCT';
export type JoinType = 'INNER' | 'LEFT' | 'RIGHT';
export type SortDirection = 'ASC' | 'DESC';
export type FilterOperator = 
  | 'equals' 
  | 'not_equals' 
  | 'contains' 
  | 'not_contains' 
  | 'starts_with' 
  | 'ends_with'
  | 'greater_than' 
  | 'less_than' 
  | 'greater_than_or_equal' 
  | 'less_than_or_equal'
  | 'between' 
  | 'in' 
  | 'not_in'
  | 'is_null'
  | 'is_not_null';
export type VisualizationType = 'table' | 'line' | 'bar' | 'pie' | 'area' | 'scatter' | 'heatmap';

export interface ReportColumn {
  table: string;
  column: string;
  alias?: string;
  aggregation?: AggregationType;
}

export interface ReportJoin {
  type: JoinType;
  from: { table: string; column: string };
  to: { table: string; column: string };
}

export interface ReportSort {
  column: string;
  direction: SortDirection;
}

export interface ReportFilter {
  id: string; // Unique ID for the filter
  column: string; // Full path: 'orders.status' or 'customers.email'
  operator: FilterOperator;
  value: string | number | string[] | [number, number] | null;
}

export interface ReportDataSource {
  tables: string[];
  columns: ReportColumn[];
  joins?: ReportJoin[];
  groupBy?: string[];
  orderBy?: ReportSort[];
  limit?: number;
}

export interface ReportVisualization {
  type: VisualizationType;
  xAxis?: string; // Column for X axis
  yAxis?: string[]; // Columns for Y axis
  series?: string; // Column for series grouping
  options?: Record<string, unknown>; // Chart-specific options
}

export interface ReportConfig {
  name: string;
  description?: string;
  dataSource: ReportDataSource;
  filters: ReportFilter[];
  visualization: ReportVisualization;
}

export interface CustomReport {
  id: number;
  uuid: string;
  userId: number;
  name: string;
  description: string | null;
  config: ReportConfig;
  createdAt: Date;
  updatedAt: Date;
}

export interface TableSchema {
  name: string;
  columns: ColumnSchema[];
  relationships?: Relationship[];
}

export interface ColumnSchema {
  name: string;
  type: string;
  nullable: boolean;
  description?: string;
}

export interface Relationship {
  type: 'one_to_many' | 'many_to_one' | 'many_to_many';
  from: { table: string; column: string };
  to: { table: string; column: string };
  description?: string;
}

export interface QueryResult {
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
  executionTime: number;
}

