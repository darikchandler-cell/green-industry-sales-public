'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { BarChart3, PieChart as PieChartIcon, LineChart, AreaChart as AreaChartIcon, Table, ScatterChart, Grid3x3 } from 'lucide-react';
import type { ReportVisualization, VisualizationType } from '@/lib/reports/types';

interface VisualizationSelectorProps {
  visualization: ReportVisualization;
  onVisualizationChange: (visualization: ReportVisualization) => void;
  availableColumns: string[];
}

const VISUALIZATION_TYPES: Array<{ value: VisualizationType; label: string; icon: React.ReactNode }> = [
  { value: 'table', label: 'Table', icon: <Table className="h-4 w-4" /> },
  { value: 'line', label: 'Line Chart', icon: <LineChart className="h-4 w-4" /> },
  { value: 'bar', label: 'Bar Chart', icon: <BarChart3 className="h-4 w-4" /> },
  { value: 'pie', label: 'Pie Chart', icon: <PieChartIcon className="h-4 w-4" /> },
  { value: 'area', label: 'Area Chart', icon: <AreaChartIcon className="h-4 w-4" /> },
  { value: 'scatter', label: 'Scatter Plot', icon: <ScatterChart className="h-4 w-4" /> },
  { value: 'heatmap', label: 'Heatmap', icon: <Grid3x3 className="h-4 w-4" /> },
];

export function VisualizationSelector({
  visualization,
  onVisualizationChange,
  availableColumns,
}: VisualizationSelectorProps) {
  const updateVisualization = (updates: Partial<ReportVisualization>) => {
    onVisualizationChange({ ...visualization, ...updates });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Visualization</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Chart Type */}
        <div>
          <label className="text-sm font-medium mb-2 block">Chart Type</label>
          <Select
            value={visualization.type}
            onChange={(e) => {
              const newType = e.target.value as VisualizationType;
              // Reset axis settings when changing type
              updateVisualization({
                type: newType,
                xAxis: newType === 'table' ? undefined : visualization.xAxis,
                yAxis: newType === 'table' ? undefined : visualization.yAxis,
                series: newType === 'table' ? undefined : visualization.series,
              });
            }}
          >
            {VISUALIZATION_TYPES.map(type => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </Select>
        </div>

        {/* Chart-specific configuration */}
        {visualization.type !== 'table' && (
          <>
            {/* X Axis (for most chart types) */}
            {visualization.type !== 'pie' && (
              <div>
                <label className="text-sm font-medium mb-2 block">X Axis</label>
                <Select
                  value={visualization.xAxis || ''}
                  onChange={(e) => updateVisualization({ xAxis: e.target.value || undefined })}
                >
                  <option value="">Select column...</option>
                  {availableColumns.map(col => (
                    <option key={col} value={col}>{col}</option>
                  ))}
                </Select>
              </div>
            )}

            {/* Y Axis (for charts that need it) */}
            {visualization.type !== 'pie' && visualization.type !== 'scatter' && (
              <div>
                <label className="text-sm font-medium mb-2 block">Y Axis (values)</label>
                <div className="text-xs text-muted-foreground mb-2">
                  Select one or more columns to display
                </div>
                <Select
                  value={visualization.yAxis?.[0] || ''}
                  onChange={(e) => {
                    const value = e.target.value;
                    updateVisualization({
                      yAxis: value ? [value] : undefined,
                    });
                  }}
                >
                  <option value="">Select column...</option>
                  {availableColumns.map(col => (
                    <option key={col} value={col}>{col}</option>
                  ))}
                </Select>
                {visualization.yAxis && visualization.yAxis.length > 0 && (
                  <div className="mt-2 text-xs text-muted-foreground">
                    Selected: {visualization.yAxis.join(', ')}
                  </div>
                )}
              </div>
            )}

            {/* Name Key (for pie charts) */}
            {visualization.type === 'pie' && (
              <div>
                <label className="text-sm font-medium mb-2 block">Category Column</label>
                <Select
                  value={visualization.xAxis || ''}
                  onChange={(e) => updateVisualization({ xAxis: e.target.value || undefined })}
                >
                  <option value="">Select column...</option>
                  {availableColumns.map(col => (
                    <option key={col} value={col}>{col}</option>
                  ))}
                </Select>
              </div>
            )}

            {/* Value Key (for pie charts) */}
            {visualization.type === 'pie' && (
              <div>
                <label className="text-sm font-medium mb-2 block">Value Column</label>
                <Select
                  value={visualization.yAxis?.[0] || ''}
                  onChange={(e) => {
                    const value = e.target.value;
                    updateVisualization({
                      yAxis: value ? [value] : undefined,
                    });
                  }}
                >
                  <option value="">Select column...</option>
                  {availableColumns.map(col => (
                    <option key={col} value={col}>{col}</option>
                  ))}
                </Select>
              </div>
            )}

            {/* Series (for multi-series charts) */}
            {(visualization.type === 'line' || visualization.type === 'bar' || visualization.type === 'area') && (
              <div>
                <label className="text-sm font-medium mb-2 block">Series Column (optional)</label>
                <div className="text-xs text-muted-foreground mb-2">
                  Group data by this column to create multiple series
                </div>
                <Select
                  value={visualization.series || ''}
                  onChange={(e) => updateVisualization({ series: e.target.value || undefined })}
                >
                  <option value="">No grouping</option>
                  {availableColumns.map(col => (
                    <option key={col} value={col}>{col}</option>
                  ))}
                </Select>
              </div>
            )}

            {/* Scatter plot needs X and Y */}
            {visualization.type === 'scatter' && (
              <>
                <div>
                  <label className="text-sm font-medium mb-2 block">X Axis</label>
                  <Select
                    value={visualization.xAxis || ''}
                    onChange={(e) => updateVisualization({ xAxis: e.target.value || undefined })}
                  >
                    <option value="">Select column...</option>
                    {availableColumns.map(col => (
                      <option key={col} value={col}>{col}</option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="text-sm font-medium mb-2 block">Y Axis</label>
                  <Select
                    value={visualization.yAxis?.[0] || ''}
                    onChange={(e) => {
                      const value = e.target.value;
                      updateVisualization({
                        yAxis: value ? [value] : undefined,
                      });
                    }}
                  >
                    <option value="">Select column...</option>
                    {availableColumns.map(col => (
                      <option key={col} value={col}>{col}</option>
                    ))}
                  </Select>
                </div>
              </>
            )}
          </>
        )}

        {/* Chart Options */}
        {visualization.type !== 'table' && (
          <div>
            <label className="text-sm font-medium mb-2 block">Chart Title (optional)</label>
            <Input
              placeholder="Enter chart title"
              value={(visualization.options?.title as string) || ''}
              onChange={(e) => updateVisualization({
                options: { ...visualization.options, title: e.target.value || undefined },
              })}
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}


