'use client';

import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { DateRangePicker } from '@/components/dashboard/DateRangePicker';
import { Select } from '@/components/ui/select';
import { format, subDays, startOfToday } from 'date-fns';
import type { PaginatedResponse, APIResponse } from '@/lib/types';
import { ChevronDown, ChevronRight, Clock, CheckCircle2, AlertCircle, XCircle } from 'lucide-react';

interface LogEntry {
  id: number;
  runType: 'nightly_sync' | 'summary_email' | 'cogs_import';
  startedAt: string;
  finishedAt: string | null;
  status: 'success' | 'partial' | 'failed';
  details: Record<string, unknown> | null;
  duration: number | null; // Duration in seconds
}

async function fetchLogs(params: {
  type?: 'nightly_sync' | 'summary_email' | 'cogs_import';
  status?: 'success' | 'partial' | 'failed';
  from?: string;
  to?: string;
  limit?: number;
  offset?: number;
}): Promise<PaginatedResponse<LogEntry>> {
  const queryParams = new URLSearchParams();
  if (params.type) queryParams.set('type', params.type);
  if (params.status) queryParams.set('status', params.status);
  if (params.from) queryParams.set('from', params.from);
  if (params.to) queryParams.set('to', params.to);
  queryParams.set('limit', (params.limit || 50).toString());
  queryParams.set('offset', (params.offset || 0).toString());

  const response = await fetch(`/api/logs?${queryParams}`);
  const result: APIResponse<PaginatedResponse<LogEntry>> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch logs');
  }
  return result.data;
}

export function LogsClient() {
  const today = startOfToday();
  const defaultFrom = format(subDays(today, 30), 'yyyy-MM-dd');
  const defaultTo = format(today, 'yyyy-MM-dd');

  const [page, setPage] = useState(0);
  const [dateFrom, setDateFrom] = useState(defaultFrom);
  const [dateTo, setDateTo] = useState(defaultTo);
  const [typeFilter, setTypeFilter] = useState<'nightly_sync' | 'summary_email' | 'cogs_import' | ''>('');
  const [statusFilter, setStatusFilter] = useState<'success' | 'partial' | 'failed' | ''>('');
  const [expandedRows, setExpandedRows] = useState<Set<number>>(new Set());
  const limit = 50;

  const { data, isLoading, error } = useQuery({
    queryKey: ['logs', page, dateFrom, dateTo, typeFilter, statusFilter],
    queryFn: () => fetchLogs({
      type: typeFilter || undefined,
      status: statusFilter || undefined,
      from: dateFrom,
      to: dateTo,
      limit,
      offset: page * limit,
    }),
  });

  const toggleRow = (id: number) => {
    const newExpanded = new Set(expandedRows);
    if (newExpanded.has(id)) {
      newExpanded.delete(id);
    } else {
      newExpanded.add(id);
    }
    setExpandedRows(newExpanded);
  };

  const formatDuration = (seconds: number | null) => {
    if (seconds === null) return '—';
    if (seconds < 60) return `${seconds}s`;
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return `${hours}h ${minutes}m`;
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'success':
        return (
          <Badge variant="outline" className="bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20">
            <CheckCircle2 className="h-3 w-3 mr-1" />
            Success
          </Badge>
        );
      case 'partial':
        return (
          <Badge variant="outline" className="bg-yellow-500/10 text-yellow-700 dark:text-yellow-400 border-yellow-500/20">
            <AlertCircle className="h-3 w-3 mr-1" />
            Partial
          </Badge>
        );
      case 'failed':
        return (
          <Badge variant="outline" className="bg-red-500/10 text-red-700 dark:text-red-400 border-red-500/20">
            <XCircle className="h-3 w-3 mr-1" />
            Failed
          </Badge>
        );
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const getTypeLabel = (type: string) => {
    switch (type) {
      case 'nightly_sync':
        return 'Nightly Sync';
      case 'summary_email':
        return 'Summary Email';
      case 'cogs_import':
        return 'COGS Import';
      default:
        return type;
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-[24px] font-bold tracking-tight">Event Logs</h2>
      </div>

      <div className="space-y-4">
        <DateRangePicker
          from={dateFrom}
          to={dateTo}
          onChange={(from, to) => {
            setDateFrom(from);
            setDateTo(to);
            setPage(0);
          }}
        />
        
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Event Type</label>
            <Select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value as typeof typeFilter);
                setPage(0);
              }}
            >
              <option value="">All Types</option>
              <option value="nightly_sync">Nightly Sync</option>
              <option value="summary_email">Summary Email</option>
              <option value="cogs_import">COGS Import</option>
            </Select>
          </div>
          
          <div>
            <label className="block text-sm font-medium mb-1">Status</label>
            <Select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as typeof statusFilter);
                setPage(0);
              }}
            >
              <option value="">All Statuses</option>
              <option value="success">Success</option>
              <option value="partial">Partial</option>
              <option value="failed">Failed</option>
            </Select>
          </div>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Event Logs</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-4">
              {[...Array(5)].map((_, i) => (
                <Skeleton key={i} className="h-20 w-full" />
              ))}
            </div>
          ) : error ? (
            <div className="text-center py-8">
              <p className="text-destructive mb-2">Error loading logs</p>
              <p className="text-sm text-muted-foreground">
                {error instanceof Error ? error.message : 'Unknown error occurred'}
              </p>
            </div>
          ) : !data || data.items.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-muted-foreground mb-2">No logs found</p>
              <p className="text-sm text-muted-foreground">
                {dateFrom || dateTo || typeFilter || statusFilter
                  ? 'Try adjusting your filters or check back later.'
                  : 'Logs will appear here once sync operations are performed.'}
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Cards */}
              <div className="md:hidden space-y-3">
                {data.items.map((log) => (
                  <div key={log.id} className="border rounded-lg shadow-sm bg-card overflow-hidden">
                    <div 
                      className="p-4 space-y-3 cursor-pointer hover:bg-muted/50 transition-colors"
                      onClick={() => toggleRow(log.id)}
                    >
                      {/* Header with type and status */}
                      <div className="flex items-center justify-between gap-2 pb-2 border-b">
                        <div className="flex items-center gap-2">
                          {expandedRows.has(log.id) ? (
                            <ChevronDown className="h-4 w-4 text-muted-foreground" />
                          ) : (
                            <ChevronRight className="h-4 w-4 text-muted-foreground" />
                          )}
                          {getTypeLabel(log.runType)}
                        </div>
                        {getStatusBadge(log.status)}
                      </div>
                      {/* Times */}
                      <div className="space-y-1.5 text-sm">
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground text-xs">Started</span>
                          <span className="text-xs">{format(new Date(log.startedAt), 'MMM dd, HH:mm:ss')}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground text-xs">Duration</span>
                          <span className="text-xs">
                            {log.finishedAt ? (
                              <span className="flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                {formatDuration(log.duration)}
                              </span>
                            ) : (
                              <span className="text-yellow-600 dark:text-yellow-400">In Progress</span>
                            )}
                          </span>
                        </div>
                      </div>
                    </div>
                    {/* Expanded details */}
                    {expandedRows.has(log.id) && (
                      <div className="p-4 bg-muted/30 border-t space-y-2">
                        <div>
                          <strong className="text-sm">Details:</strong>
                          {log.details ? (
                            <pre className="mt-2 p-3 bg-background rounded border text-xs overflow-x-auto">
                              {JSON.stringify(log.details, null, 2)}
                            </pre>
                          ) : (
                            <p className="text-sm text-muted-foreground mt-1">No details available</p>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          <div>Log ID: {log.id}</div>
                          <div>Run Type: {log.runType}</div>
                          <div>Status: {log.status}</div>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b">
                      <th className="text-left p-2 w-8"></th>
                      <th className="text-left p-2 text-xs font-normal">Type</th>
                      <th className="text-left p-2 text-xs font-normal">Status</th>
                      <th className="text-left p-2 text-xs font-normal">Started</th>
                      <th className="text-left p-2 text-xs font-normal">Duration</th>
                      <th className="text-left p-2 text-xs font-normal">Finished</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((log) => (
                      <React.Fragment key={log.id}>
                        <tr
                          className="border-b hover:bg-muted/50 transition-colors cursor-pointer"
                          onClick={() => toggleRow(log.id)}
                        >
                          <td className="p-2">
                            {expandedRows.has(log.id) ? (
                              <ChevronDown className="h-4 w-4 text-muted-foreground" />
                            ) : (
                              <ChevronRight className="h-4 w-4 text-muted-foreground" />
                            )}
                          </td>
                          <td className="p-2 font-medium text-xs">{getTypeLabel(log.runType)}</td>
                          <td className="p-2">{getStatusBadge(log.status)}</td>
                          <td className="p-2 text-xs text-muted-foreground">
                            {format(new Date(log.startedAt), 'MMM dd, yyyy HH:mm:ss')}
                          </td>
                          <td className="p-2 text-xs text-muted-foreground">
                            {log.finishedAt ? (
                              <span className="flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                {formatDuration(log.duration)}
                              </span>
                            ) : (
                              <span className="text-yellow-600 dark:text-yellow-400">In Progress</span>
                            )}
                          </td>
                          <td className="p-2 text-xs text-muted-foreground">
                            {log.finishedAt
                              ? format(new Date(log.finishedAt), 'MMM dd, yyyy HH:mm:ss')
                              : '—'}
                          </td>
                        </tr>
                        {expandedRows.has(log.id) && (
                          <tr>
                            <td colSpan={6} className="p-4 bg-muted/30">
                              <div className="space-y-2">
                                <div>
                                  <strong className="text-sm">Details:</strong>
                                  {log.details ? (
                                    <pre className="mt-2 p-3 bg-background rounded border text-xs overflow-x-auto">
                                      {JSON.stringify(log.details, null, 2)}
                                    </pre>
                                  ) : (
                                    <p className="text-sm text-muted-foreground mt-1">No details available</p>
                                  )}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                  <div>Log ID: {log.id}</div>
                                  <div>Run Type: {log.runType}</div>
                                  <div>Status: {log.status}</div>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between mt-4">
                <div className="text-sm text-muted-foreground">
                  Showing {data.items.length} of {data.total} logs
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage(Math.max(0, page - 1))}
                    disabled={page === 0}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setPage(page + 1)}
                    disabled={!data || data.items.length < limit}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}


