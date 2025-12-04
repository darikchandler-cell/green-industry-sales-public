'use client';

import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Loader2, Trash2, Edit, Play, FileText } from 'lucide-react';
import type { CustomReport } from '@/lib/reports/types';

interface SavedReportsListProps {
  onLoadReport: (report: CustomReport) => void;
  onEditReport?: (report: CustomReport) => void;
}

export function SavedReportsList({ onLoadReport, onEditReport }: SavedReportsListProps) {
  const queryClient = useQueryClient();
  const [loadingReportId, setLoadingReportId] = useState<string | null>(null);

  const { data: reports, isLoading } = useQuery({
    queryKey: ['custom-reports'],
    queryFn: async () => {
      const response = await fetch('/api/reports');
      if (!response.ok) throw new Error('Failed to fetch reports');
      const data = await response.json();
      return data.data as CustomReport[];
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await fetch(`/api/reports/${id}`, {
        method: 'DELETE',
      });
      if (!response.ok) throw new Error('Failed to delete report');
      return response.json();
    },
  });

  // Invalidate queries when deletion succeeds
  useEffect(() => {
    if (deleteMutation.isSuccess) {
      queryClient.invalidateQueries({ queryKey: ['custom-reports'] });
    }
  }, [deleteMutation.isSuccess, queryClient]);

  if (isLoading) {
    return (
      <div className="space-y-4">
        {[1, 2, 3].map(i => (
          <Skeleton key={i} className="h-32 w-full" />
        ))}
      </div>
    );
  }

  if (!reports || reports.length === 0) {
    return (
      <Card>
        <CardContent className="py-8">
          <div className="text-center text-muted-foreground">
            <FileText className="h-12 w-12 mx-auto mb-4 opacity-50" />
            <p>No saved reports yet</p>
            <p className="text-sm mt-2">Create and save your first custom report</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {reports.map(report => (
        <Card key={report.id}>
          <CardHeader>
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <CardTitle className="text-lg">{report.name}</CardTitle>
                {report.description && (
                  <p className="text-sm text-muted-foreground mt-1">{report.description}</p>
                )}
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setLoadingReportId(String(report.id));
                    try {
                      onLoadReport(report);
                    } finally {
                      // Reset loading state after a brief delay to allow UI to update
                      setTimeout(() => setLoadingReportId(null), 100);
                    }
                  }}
                  disabled={loadingReportId === String(report.id)}
                >
                  {loadingReportId === String(report.id) ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                      Loading...
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4 mr-1" />
                      Load
                    </>
                  )}
                </Button>
                {onEditReport && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onEditReport(report)}
                  >
                    <Edit className="h-4 w-4 mr-1" />
                    Edit
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    if (confirm(`Are you sure you want to delete "${report.name}"?`)) {
                      deleteMutation.mutate(report.uuid);
                    }
                  }}
                  disabled={deleteMutation.isPending}
                >
                  {deleteMutation.isPending ? (
                    <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                  ) : (
                    <Trash2 className="h-4 w-4 mr-1" />
                  )}
                  Delete
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2 text-sm">
              <Badge variant="secondary">
                {report.config.dataSource.tables.length} table{report.config.dataSource.tables.length !== 1 ? 's' : ''}
              </Badge>
              <Badge variant="secondary">
                {report.config.dataSource.columns.length} column{report.config.dataSource.columns.length !== 1 ? 's' : ''}
              </Badge>
              {report.config.filters && report.config.filters.length > 0 && (
                <Badge variant="secondary">
                  {report.config.filters.length} filter{report.config.filters.length !== 1 ? 's' : ''}
                </Badge>
              )}
              <Badge variant="secondary">
                {report.config.visualization.type}
              </Badge>
            </div>
            <div className="text-xs text-muted-foreground mt-2">
              Created {new Date(report.createdAt).toLocaleDateString()} • 
              Updated {new Date(report.updatedAt).toLocaleDateString()}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

