'use client';

import { useState, useEffect } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { DataSelector } from '@/components/reports/DataSelector';
import { FilterBuilder } from '@/components/reports/FilterBuilder';
import { VisualizationSelector } from '@/components/reports/VisualizationSelector';
import { BarChart } from '@/components/reports/BarChart';
import { PieChart } from '@/components/reports/PieChart';
import { AreaChart } from '@/components/reports/AreaChart';
import { RevenueChart } from '@/components/dashboard/RevenueChart';
import { Play, Save, Loader2, AlertCircle, Table as TableIcon, FolderOpen } from 'lucide-react';
import { SavedReportsList } from '@/components/reports/SavedReportsList';
import type { ReportConfig, ReportFilter, ReportColumn, ReportJoin, TableSchema, QueryResult } from '@/lib/reports/types';

interface ReportBuilderClientProps {
  initialReportId?: string;
}

export function ReportBuilderClient({ initialReportId }: ReportBuilderClientProps) {
  const [reportName, setReportName] = useState('');
  const [reportDescription, setReportDescription] = useState('');
  const [selectedTables, setSelectedTables] = useState<string[]>([]);
  const [columns, setColumns] = useState<ReportColumn[]>([]);
  const [joins, setJoins] = useState<ReportJoin[]>([]);
  const [filters, setFilters] = useState<ReportFilter[]>([]);
  const [visualization, setVisualization] = useState<ReportVisualization>({
    type: 'table',
  });
  const [queryResult, setQueryResult] = useState<QueryResult | null>(null);
  const [isExecuting, setIsExecuting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showSavedReports, setShowSavedReports] = useState(false);

  // Fetch schema
  const { data: schemaData, isLoading: schemaLoading } = useQuery({
    queryKey: ['report-schema'],
    queryFn: async () => {
      const response = await fetch('/api/reports/schema');
      if (!response.ok) throw new Error('Failed to fetch schema');
      const data = await response.json();
      return data.data as { tables: TableSchema[]; filterOptions: any };
    },
  });

  // Save report mutation
  const saveReport = useMutation<
    any,
    Error,
    { name: string; description?: string }
  >({
    mutationFn: async ({ name, description }) => {
      const config: ReportConfig = {
        name: name || 'Untitled Report',
        description,
        dataSource: {
          tables: selectedTables,
          columns,
          joins: joins.length > 0 ? joins : undefined,
          groupBy: undefined,
          orderBy: undefined,
          limit: 1000,
        },
        filters,
        visualization,
      };

      const response = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, description, config }),
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to save report');
      }
      return response.json();
    },
  });

  // Handle save report success/error
  useEffect(() => {
    if (saveReport.isSuccess) {
      alert('Report saved successfully!');
    }
    if (saveReport.isError && saveReport.error) {
      setError(saveReport.error.message);
    }
  }, [saveReport.isSuccess, saveReport.isError, saveReport.error]);

  // Execute query mutation
  const executeQuery = useMutation({
    mutationFn: async (config: ReportConfig) => {
      const response = await fetch('/api/reports/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config }),
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to execute query');
      }
      return response.json();
    },
  });

  // Handle execute query success/error
  useEffect(() => {
    if (executeQuery.isSuccess && executeQuery.data) {
      setQueryResult(executeQuery.data.data);
      setError(null);
    }
    if (executeQuery.isError && executeQuery.error) {
      setError(executeQuery.error.message);
      setQueryResult(null);
    }
  }, [executeQuery.isSuccess, executeQuery.isError, executeQuery.data, executeQuery.error]);

  const handleExecute = () => {
    if (selectedTables.length === 0 || columns.length === 0) {
      setError('Please select at least one table and one column');
      return;
    }

    const config: ReportConfig = {
      name: reportName || 'Untitled Report',
      description: reportDescription,
      dataSource: {
        tables: selectedTables,
        columns,
        joins: joins.length > 0 ? joins : undefined,
        groupBy: undefined, // TODO: Add UI for group by
        orderBy: undefined, // TODO: Add UI for order by
        limit: 1000, // Default limit
      },
      filters,
      visualization,
    };

    setIsExecuting(true);
    executeQuery.mutate(config);
    setTimeout(() => setIsExecuting(false), 100);
  };

  const renderVisualization = () => {
    if (!queryResult || !queryResult.rows || queryResult.rows.length === 0) {
      return (
        <Card>
          <CardContent className="py-8">
            <p className="text-center text-muted-foreground">
              Execute a query to see results
            </p>
          </CardContent>
        </Card>
      );
    }

    if (visualization.type === 'table') {
      return (
        <Card>
          <CardHeader>
            <CardTitle>Results ({queryResult.rowCount} rows)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="border-b">
                    {queryResult.columns.map(col => (
                      <th key={col} className="text-left p-2 font-semibold">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {queryResult.rows.slice(0, 100).map((row, i) => (
                    <tr key={i} className="border-b hover:bg-muted/50">
                      {queryResult.columns.map(col => (
                        <td key={col} className="p-2 text-sm">
                          {(row as Record<string, unknown>)[col]?.toString() || '—'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {queryResult.rows.length > 100 && (
                <p className="text-sm text-muted-foreground mt-2 text-center">
                  Showing first 100 of {queryResult.rowCount} rows
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      );
    }

    if (visualization.type === 'bar') {
      if (!visualization.xAxis || !visualization.yAxis || visualization.yAxis.length === 0) {
        return (
          <Card>
            <CardContent className="py-8">
              <p className="text-center text-muted-foreground">
                Please configure X and Y axes for bar chart
              </p>
            </CardContent>
          </Card>
        );
      }
      return (
        <BarChart
          data={queryResult.rows}
          xAxis={visualization.xAxis}
          yAxis={visualization.yAxis}
          title={visualization.options?.title as string}
        />
      );
    }

    if (visualization.type === 'pie') {
      if (!visualization.xAxis || !visualization.yAxis || visualization.yAxis.length === 0) {
        return (
          <Card>
            <CardContent className="py-8">
              <p className="text-center text-muted-foreground">
                Please configure category and value columns for pie chart
              </p>
            </CardContent>
          </Card>
        );
      }
      return (
        <PieChart
          data={queryResult.rows}
          nameKey={visualization.xAxis}
          valueKey={visualization.yAxis[0]}
          title={visualization.options?.title as string}
        />
      );
    }

    if (visualization.type === 'area') {
      if (!visualization.xAxis || !visualization.yAxis || visualization.yAxis.length === 0) {
        return (
          <Card>
            <CardContent className="py-8">
              <p className="text-center text-muted-foreground">
                Please configure X and Y axes for area chart
              </p>
            </CardContent>
          </Card>
        );
      }
      return (
        <AreaChart
          data={queryResult.rows}
          xAxis={visualization.xAxis}
          yAxis={visualization.yAxis}
          title={visualization.options?.title as string}
        />
      );
    }

    if (visualization.type === 'line') {
      if (!visualization.xAxis || !visualization.yAxis || visualization.yAxis.length === 0) {
        return (
          <Card>
            <CardContent className="py-8">
              <p className="text-center text-muted-foreground">
                Please configure X and Y axes for line chart
              </p>
            </CardContent>
          </Card>
        );
      }
      // Use RevenueChart as line chart (it supports line mode)
      return (
        <RevenueChart
          data={queryResult.rows.map(row => ({
            date: row[visualization.xAxis!] as string,
            revenue: parseFloat(row[visualization.yAxis![0]]?.toString() || '0'),
          }))}
        />
      );
    }

    return (
      <Card>
        <CardContent className="py-8">
          <p className="text-center text-muted-foreground">
            Visualization type "{visualization.type}" not yet implemented
          </p>
        </CardContent>
      </Card>
    );
  };

  const availableColumns = columns.map(col => col.alias || `${col.table}.${col.column}`);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Custom Report Builder</h1>
          <p className="text-muted-foreground mt-1">
            Build custom reports by selecting tables, columns, filters, and visualizations
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => setShowSavedReports(!showSavedReports)}
          >
            <FolderOpen className="h-4 w-4 mr-2" />
            Saved Reports
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              if (!reportName.trim()) {
                const name = prompt('Enter a name for this report:');
                if (name) {
                  saveReport.mutate({ name, description: reportDescription || undefined });
                }
              } else {
                saveReport.mutate({ name: reportName, description: reportDescription || undefined });
              }
            }}
            disabled={saveReport.isPending || selectedTables.length === 0 || columns.length === 0}
          >
            {saveReport.isPending ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save className="h-4 w-4 mr-2" />
                Save Report
              </>
            )}
          </Button>
          <Button onClick={handleExecute} disabled={isExecuting || selectedTables.length === 0 || columns.length === 0}>
            {isExecuting ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Executing...
              </>
            ) : (
              <>
                <Play className="h-4 w-4 mr-2" />
                Execute Query
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Saved Reports */}
      {showSavedReports && (
        <Card>
          <CardHeader>
            <CardTitle>Saved Reports</CardTitle>
          </CardHeader>
          <CardContent>
            <SavedReportsList
              onLoadReport={(report) => {
                setReportName(report.name);
                setReportDescription(report.description || '');
                setSelectedTables(report.config.dataSource.tables);
                setColumns(report.config.dataSource.columns);
                setJoins(report.config.dataSource.joins || []);
                setFilters(report.config.filters || []);
                setVisualization(report.config.visualization);
                setShowSavedReports(false);
              }}
            />
          </CardContent>
        </Card>
      )}

      {/* Report Metadata */}
      <Card>
        <CardHeader>
          <CardTitle>Report Information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="text-sm font-medium mb-2 block">Report Name</label>
            <Input
              placeholder="Enter report name"
              value={reportName}
              onChange={(e) => setReportName(e.target.value)}
            />
          </div>
          <div>
            <label className="text-sm font-medium mb-2 block">Description (optional)</label>
            <Input
              placeholder="Enter report description"
              value={reportDescription}
              onChange={(e) => setReportDescription(e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      {/* Error Display */}
      {error && (
        <Card className="border-destructive">
          <CardContent className="pt-6">
            <div className="flex items-center gap-2 text-destructive">
              <AlertCircle className="h-5 w-5" />
              <span>{error}</span>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Main Builder */}
      {schemaLoading ? (
        <Skeleton className="h-96 w-full" />
      ) : schemaData ? (
        <Tabs defaultValue="data" className="space-y-4">
          <TabsList>
            <TabsTrigger value="data">Data Selection</TabsTrigger>
            <TabsTrigger value="filters">Filters</TabsTrigger>
            <TabsTrigger value="visualization">Visualization</TabsTrigger>
            <TabsTrigger value="preview">Preview</TabsTrigger>
          </TabsList>

          <TabsContent value="data" className="space-y-4">
            <DataSelector
              tables={schemaData.tables}
              selectedTables={selectedTables}
              columns={columns}
              joins={joins}
              onTablesChange={setSelectedTables}
              onColumnsChange={setColumns}
              onJoinsChange={setJoins}
            />
          </TabsContent>

          <TabsContent value="filters" className="space-y-4">
            <FilterBuilder
              filters={filters}
              onFiltersChange={setFilters}
              availableColumns={schemaData.tables.flatMap(t => 
                t.columns.map(c => ({ table: t.name, column: c.name, type: c.type }))
              )}
              filterOptions={schemaData.filterOptions}
            />
          </TabsContent>

          <TabsContent value="visualization" className="space-y-4">
            <VisualizationSelector
              visualization={visualization}
              onVisualizationChange={setVisualization}
              availableColumns={availableColumns}
            />
          </TabsContent>

          <TabsContent value="preview" className="space-y-4">
            {renderVisualization()}
            {queryResult && (
              <Card>
                <CardHeader>
                  <CardTitle>Query Information</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2 text-sm">
                    <div>
                      <span className="font-medium">Rows:</span> {queryResult.rowCount}
                    </div>
                    <div>
                      <span className="font-medium">Columns:</span> {queryResult.columns.join(', ')}
                    </div>
                    <div>
                      <span className="font-medium">Execution Time:</span> {queryResult.executionTime}ms
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}
          </TabsContent>
        </Tabs>
      ) : (
        <Card>
          <CardContent className="py-8">
            <p className="text-center text-muted-foreground">
              Failed to load schema. Please refresh the page.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

import type { ReportVisualization } from '@/lib/reports/types';

