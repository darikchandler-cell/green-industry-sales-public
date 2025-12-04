'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { X, Plus, Database, Columns } from 'lucide-react';
import type { ReportColumn, ReportJoin, AggregationType } from '@/lib/reports/types';
import type { TableSchema } from '@/lib/reports/types';

interface DataSelectorProps {
  tables: TableSchema[];
  selectedTables: string[];
  columns: ReportColumn[];
  joins: ReportJoin[];
  onTablesChange: (tables: string[]) => void;
  onColumnsChange: (columns: ReportColumn[]) => void;
  onJoinsChange: (joins: ReportJoin[]) => void;
}

const AGGREGATIONS: Array<{ value: AggregationType; label: string }> = [
  { value: 'SUM', label: 'Sum' },
  { value: 'COUNT', label: 'Count' },
  { value: 'COUNT_DISTINCT', label: 'Count Distinct' },
  { value: 'AVG', label: 'Average' },
  { value: 'MIN', label: 'Minimum' },
  { value: 'MAX', label: 'Maximum' },
];

const JOIN_TYPES: Array<{ value: 'INNER' | 'LEFT' | 'RIGHT'; label: string }> = [
  { value: 'INNER', label: 'Inner Join' },
  { value: 'LEFT', label: 'Left Join' },
  { value: 'RIGHT', label: 'Right Join' },
];

export function DataSelector({
  tables,
  selectedTables,
  columns,
  joins,
  onTablesChange,
  onColumnsChange,
  onJoinsChange,
}: DataSelectorProps) {
  const [newColumn, setNewColumn] = useState<Partial<ReportColumn>>({
    table: '',
    column: '',
    alias: '',
    aggregation: undefined,
  });

  const [newJoin, setNewJoin] = useState<Partial<ReportJoin>>({
    type: 'LEFT',
    from: { table: '', column: '' },
    to: { table: '', column: '' },
  });

  const addTable = (tableName: string) => {
    if (!selectedTables.includes(tableName)) {
      onTablesChange([...selectedTables, tableName]);
    }
  };

  const removeTable = (tableName: string) => {
    onTablesChange(selectedTables.filter(t => t !== tableName));
    // Remove columns and joins for this table
    onColumnsChange(columns.filter(c => c.table !== tableName));
    onJoinsChange(joins.filter(j => j.from.table !== tableName && j.to.table !== tableName));
  };

  const addColumn = () => {
    if (!newColumn.table || !newColumn.column) {
      return;
    }

    // Check if table is selected
    if (!selectedTables.includes(newColumn.table)) {
      addTable(newColumn.table);
    }

    const column: ReportColumn = {
      table: newColumn.table,
      column: newColumn.column,
      alias: newColumn.alias || undefined,
      aggregation: newColumn.aggregation || undefined,
    };

    onColumnsChange([...columns, column]);
    setNewColumn({ table: '', column: '', alias: '', aggregation: undefined });
  };

  const removeColumn = (index: number) => {
    onColumnsChange(columns.filter((_, i) => i !== index));
  };

  const updateColumn = (index: number, updates: Partial<ReportColumn>) => {
    onColumnsChange(columns.map((col, i) => i === index ? { ...col, ...updates } : col));
  };

  const addJoin = () => {
    if (!newJoin.from?.table || !newJoin.from?.column || !newJoin.to?.table || !newJoin.to?.column) {
      return;
    }

    // Ensure both tables are selected
    if (!selectedTables.includes(newJoin.from.table)) {
      addTable(newJoin.from.table);
    }
    if (!selectedTables.includes(newJoin.to.table)) {
      addTable(newJoin.to.table);
    }

    const join: ReportJoin = {
      type: newJoin.type || 'LEFT',
      from: { table: newJoin.from.table, column: newJoin.from.column },
      to: { table: newJoin.to.table, column: newJoin.to.column },
    };

    onJoinsChange([...joins, join]);
    setNewJoin({ type: 'LEFT', from: { table: '', column: '' }, to: { table: '', column: '' } });
  };

  const removeJoin = (index: number) => {
    onJoinsChange(joins.filter((_, i) => i !== index));
  };

  const getTableColumns = (tableName: string) => {
    const table = tables.find(t => t.name === tableName);
    return table?.columns || [];
  };

  const getRelatedTables = (tableName: string) => {
    const table = tables.find(t => t.name === tableName);
    if (!table?.relationships) return [];
    
    return table.relationships.map(rel => {
      const relatedTable = rel.from.table === tableName ? rel.to.table : rel.from.table;
      return tables.find(t => t.name === relatedTable);
    }).filter(Boolean) as TableSchema[];
  };

  return (
    <div className="space-y-4">
      {/* Table Selection */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Database className="h-5 w-5" />
            Tables
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Selected Tables */}
          {selectedTables.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {selectedTables.map(tableName => {
                const table = tables.find(t => t.name === tableName);
                return (
                  <Badge key={tableName} variant="default" className="gap-2">
                    {tableName}
                    <button
                      onClick={() => removeTable(tableName)}
                      className="hover:bg-secondary-foreground/20 rounded-full p-0.5"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                );
              })}
            </div>
          )}

          {/* Add Table */}
          <div className="flex gap-2">
            <Select
              value=""
              onChange={(e) => {
                if (e.target.value) {
                  addTable(e.target.value);
                  e.target.value = '';
                }
              }}
              className="flex-1"
            >
              <option value="">Select a table...</option>
              {tables
                .filter(t => !selectedTables.includes(t.name))
                .map(table => (
                  <option key={table.name} value={table.name}>
                    {table.name} ({table.columns.length} columns)
                  </option>
                ))}
            </Select>
          </div>

          {selectedTables.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-4">
              Select at least one table to start building your report.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Column Selection */}
      {selectedTables.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Columns className="h-5 w-5" />
              Columns
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Selected Columns */}
            {columns.length > 0 && (
              <div className="space-y-2">
                {columns.map((col, index) => (
                  <div key={index} className="flex gap-2 items-center p-2 border rounded-lg">
                    <div className="flex-1 grid grid-cols-1 md:grid-cols-4 gap-2">
                      <Select
                        value={`${col.table}.${col.column}`}
                        onChange={(e) => {
                          const [table, column] = e.target.value.split('.');
                          updateColumn(index, { table, column });
                        }}
                      >
                        {selectedTables.map(tableName => {
                          const tableCols = getTableColumns(tableName);
                          return (
                            <optgroup key={tableName} label={tableName}>
                              {tableCols.map(col => (
                                <option key={`${tableName}.${col.name}`} value={`${tableName}.${col.name}`}>
                                  {col.name} ({col.type})
                                </option>
                              ))}
                            </optgroup>
                          );
                        })}
                      </Select>
                      <Select
                        value={col.aggregation || ''}
                        onChange={(e) => updateColumn(index, { aggregation: e.target.value as AggregationType || undefined })}
                      >
                        <option value="">No aggregation</option>
                        {AGGREGATIONS.map(agg => (
                          <option key={agg.value} value={agg.value}>{agg.label}</option>
                        ))}
                      </Select>
                      <Input
                        placeholder="Alias (optional)"
                        value={col.alias || ''}
                        onChange={(e) => updateColumn(index, { alias: e.target.value || undefined })}
                      />
                      <div className="text-xs text-muted-foreground flex items-center">
                        {col.aggregation ? `${col.aggregation}(${col.table}.${col.column})` : `${col.table}.${col.column}`}
                        {col.alias && ` AS ${col.alias}`}
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => removeColumn(index)}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {/* Add Column */}
            <div className="flex gap-2 items-end p-3 border rounded-lg bg-muted/50">
              <Select
                value={newColumn.table || ''}
                onChange={(e) => {
                  setNewColumn({ ...newColumn, table: e.target.value, column: '' });
                }}
                className="flex-1"
              >
                <option value="">Select table...</option>
                {selectedTables.map(tableName => (
                  <option key={tableName} value={tableName}>{tableName}</option>
                ))}
              </Select>
              <Select
                value={newColumn.column || ''}
                onChange={(e) => setNewColumn({ ...newColumn, column: e.target.value })}
                disabled={!newColumn.table}
                className="flex-1"
              >
                <option value="">Select column...</option>
                {newColumn.table && getTableColumns(newColumn.table).map(col => (
                  <option key={col.name} value={col.name}>
                    {col.name} ({col.type})
                  </option>
                ))}
              </Select>
              <Select
                value={newColumn.aggregation || ''}
                onChange={(e) => setNewColumn({ ...newColumn, aggregation: e.target.value as AggregationType || undefined })}
              >
                <option value="">No aggregation</option>
                {AGGREGATIONS.map(agg => (
                  <option key={agg.value} value={agg.value}>{agg.label}</option>
                ))}
              </Select>
              <Input
                placeholder="Alias"
                value={newColumn.alias || ''}
                onChange={(e) => setNewColumn({ ...newColumn, alias: e.target.value })}
                className="w-32"
              />
              <Button onClick={addColumn} size="sm" disabled={!newColumn.table || !newColumn.column}>
                <Plus className="h-4 w-4 mr-1" />
                Add
              </Button>
            </div>

            {columns.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-4">
                Add columns to include in your report.
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Join Configuration */}
      {selectedTables.length > 1 && (
        <Card>
          <CardHeader>
            <CardTitle>Table Joins</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Existing Joins */}
            {joins.length > 0 && (
              <div className="space-y-2">
                {joins.map((join, index) => (
                  <div key={index} className="flex gap-2 items-center p-2 border rounded-lg">
                    <div className="flex-1 grid grid-cols-1 md:grid-cols-5 gap-2">
                      <Select
                        value={join.from.table}
                        onChange={(e) => {
                          const updatedJoin = { ...join, from: { ...join.from, table: e.target.value, column: '' } };
                          onJoinsChange(joins.map((j, i) => i === index ? updatedJoin : j));
                        }}
                      >
                        <option value="">From table...</option>
                        {selectedTables.map(tableName => (
                          <option key={tableName} value={tableName}>{tableName}</option>
                        ))}
                      </Select>
                      <Select
                        value={join.from.column}
                        onChange={(e) => {
                          const updatedJoin = { ...join, from: { ...join.from, column: e.target.value } };
                          onJoinsChange(joins.map((j, i) => i === index ? updatedJoin : j));
                        }}
                        disabled={!join.from.table}
                      >
                        <option value="">From column...</option>
                        {join.from.table && getTableColumns(join.from.table).map(col => (
                          <option key={col.name} value={col.name}>{col.name}</option>
                        ))}
                      </Select>
                      <Select
                        value={join.type}
                        onChange={(e) => {
                          const updatedJoin = { ...join, type: e.target.value as 'INNER' | 'LEFT' | 'RIGHT' };
                          onJoinsChange(joins.map((j, i) => i === index ? updatedJoin : j));
                        }}
                      >
                        {JOIN_TYPES.map(type => (
                          <option key={type.value} value={type.value}>{type.label}</option>
                        ))}
                      </Select>
                      <Select
                        value={join.to.table}
                        onChange={(e) => {
                          const updatedJoin = { ...join, to: { ...join.to, table: e.target.value, column: '' } };
                          onJoinsChange(joins.map((j, i) => i === index ? updatedJoin : j));
                        }}
                      >
                        <option value="">To table...</option>
                        {selectedTables.map(tableName => (
                          <option key={tableName} value={tableName}>{tableName}</option>
                        ))}
                      </Select>
                      <Select
                        value={join.to.column}
                        onChange={(e) => {
                          const updatedJoin = { ...join, to: { ...join.to, column: e.target.value } };
                          onJoinsChange(joins.map((j, i) => i === index ? updatedJoin : j));
                        }}
                        disabled={!join.to.table}
                      >
                        <option value="">To column...</option>
                        {join.to.table && getTableColumns(join.to.table).map(col => (
                          <option key={col.name} value={col.name}>{col.name}</option>
                        ))}
                      </Select>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => removeJoin(index)}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            )}

            {/* Add Join */}
            <div className="flex gap-2 items-end p-3 border rounded-lg bg-muted/50">
              <Select
                value={newJoin.from?.table || ''}
                onChange={(e) => setNewJoin({ ...newJoin, from: { ...newJoin.from!, table: e.target.value, column: '' } })}
                className="flex-1"
              >
                <option value="">From table...</option>
                {selectedTables.map(tableName => (
                  <option key={tableName} value={tableName}>{tableName}</option>
                ))}
              </Select>
              <Select
                value={newJoin.from?.column || ''}
                onChange={(e) => setNewJoin({ ...newJoin, from: { ...newJoin.from!, column: e.target.value } })}
                disabled={!newJoin.from?.table}
                className="flex-1"
              >
                <option value="">From column...</option>
                {newJoin.from?.table && getTableColumns(newJoin.from.table).map(col => (
                  <option key={col.name} value={col.name}>{col.name}</option>
                ))}
              </Select>
              <Select
                value={newJoin.type || 'LEFT'}
                onChange={(e) => setNewJoin({ ...newJoin, type: e.target.value as 'INNER' | 'LEFT' | 'RIGHT' })}
              >
                {JOIN_TYPES.map(type => (
                  <option key={type.value} value={type.value}>{type.label}</option>
                ))}
              </Select>
              <Select
                value={newJoin.to?.table || ''}
                onChange={(e) => setNewJoin({ ...newJoin, to: { ...newJoin.to!, table: e.target.value, column: '' } })}
                className="flex-1"
              >
                <option value="">To table...</option>
                {selectedTables.map(tableName => (
                  <option key={tableName} value={tableName}>{tableName}</option>
                ))}
              </Select>
              <Select
                value={newJoin.to?.column || ''}
                onChange={(e) => setNewJoin({ ...newJoin, to: { ...newJoin.to!, column: e.target.value } })}
                disabled={!newJoin.to?.table}
                className="flex-1"
              >
                <option value="">To column...</option>
                {newJoin.to?.table && getTableColumns(newJoin.to.table).map(col => (
                  <option key={col.name} value={col.name}>{col.name}</option>
                ))}
              </Select>
              <Button
                onClick={addJoin}
                size="sm"
                disabled={!newJoin.from?.table || !newJoin.from?.column || !newJoin.to?.table || !newJoin.to?.column}
              >
                <Plus className="h-4 w-4 mr-1" />
                Add
              </Button>
            </div>

            {joins.length === 0 && selectedTables.length > 1 && (
              <p className="text-sm text-muted-foreground text-center py-4">
                Add joins to connect multiple tables (optional if columns are from the same table).
              </p>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}


