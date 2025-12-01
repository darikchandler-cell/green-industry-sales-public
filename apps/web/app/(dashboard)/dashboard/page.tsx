'use client';

export const dynamic = 'force-dynamic';

import { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { StatsCards } from '@/components/dashboard/StatsCards';
import { DateRangePicker } from '@/components/dashboard/DateRangePicker';
import { RevenueChart } from '@/components/dashboard/RevenueChart';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { format, subDays, startOfToday } from 'date-fns';
import type { APIResponse } from '@/lib/types';

interface SummaryData {
  revenue: number;
  grossProfit: number;
  unitsSold: number;
  orders: number;
  regularOrders: number;
  customOrders: number;
  regularRevenue: number;
  customRevenue: number;
}

async function fetchSummary(from: string, to: string): Promise<SummaryData> {
  const response = await fetch(`/api/metrics/summary?from=${from}&to=${to}`);
  const result: APIResponse<SummaryData> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch summary');
  }
  return result.data;
}

async function fetchRevenueTrend(from: string, to: string) {
  // Simplified - in production, you'd have a dedicated endpoint for this
  const response = await fetch(`/api/metrics/summary?from=${from}&to=${to}`);
  const result: APIResponse<SummaryData> = await response.json();
  if (!result.success || !result.data) {
    return [];
  }
  // Return mock daily data - in production, fetch from a daily metrics endpoint
  return [
    { date: from, revenue: result.data.revenue * 0.3, regularRevenue: result.data.regularRevenue * 0.3, customRevenue: result.data.customRevenue * 0.3 },
    { date: to, revenue: result.data.revenue * 0.7, regularRevenue: result.data.regularRevenue * 0.7, customRevenue: result.data.customRevenue * 0.7 },
  ];
}

export default function DashboardPage() {
  const today = startOfToday();
  const defaultFrom = format(subDays(today, 30), 'yyyy-MM-dd');
  const defaultTo = format(today, 'yyyy-MM-dd');

  const [dateFrom, setDateFrom] = useState(defaultFrom);
  const [dateTo, setDateTo] = useState(defaultTo);

  const { data: summary, isLoading: summaryLoading } = useQuery({
    queryKey: ['summary', dateFrom, dateTo],
    queryFn: () => fetchSummary(dateFrom, dateTo),
  });

  const { data: revenueTrend, isLoading: trendLoading } = useQuery({
    queryKey: ['revenueTrend', dateFrom, dateTo],
    queryFn: () => fetchRevenueTrend(dateFrom, dateTo),
  });

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold tracking-tight bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
          Dashboard
        </h2>
        <p className="text-muted-foreground mt-1">
          Business intelligence overview for sales, finance, and operations
        </p>
      </div>

      <DateRangePicker
        from={dateFrom}
        to={dateTo}
        onChange={(from, to) => {
          setDateFrom(from);
          setDateTo(to);
        }}
      />

      <StatsCards
        revenue={summary?.revenue}
        profit={summary?.grossProfit}
        unitsSold={summary?.unitsSold}
        orders={summary?.orders}
        loading={summaryLoading}
      />

      <div className="grid gap-4 md:grid-cols-2">
        <RevenueChart data={revenueTrend || []} loading={trendLoading} />
        <Card className="border-0 shadow-lg">
          <CardHeader>
            <CardTitle className="text-lg font-semibold">Order Breakdown</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex justify-between items-center p-3 rounded-lg bg-gradient-to-r from-blue-500/10 to-cyan-500/10 border border-blue-500/20">
                <span className="text-muted-foreground font-medium">Regular Orders</span>
                <span className="font-bold text-lg bg-gradient-to-r from-blue-500 to-cyan-500 bg-clip-text text-transparent">
                  {summary?.regularOrders || 0}
                </span>
              </div>
              <div className="flex justify-between items-center p-3 rounded-lg bg-gradient-to-r from-purple-500/10 to-pink-500/10 border border-purple-500/20">
                <span className="text-muted-foreground font-medium">Custom Orders</span>
                <span className="font-bold text-lg bg-gradient-to-r from-purple-500 to-pink-500 bg-clip-text text-transparent">
                  {summary?.customOrders || 0}
                </span>
              </div>
              <div className="flex justify-between items-center p-3 rounded-lg bg-gradient-to-r from-emerald-500/10 to-teal-500/10 border border-emerald-500/20">
                <span className="text-muted-foreground font-medium">Regular Revenue</span>
                <span className="font-bold text-lg bg-gradient-to-r from-emerald-500 to-teal-500 bg-clip-text text-transparent">
                  ${summary?.regularRevenue?.toLocaleString() || '0'}
                </span>
              </div>
              <div className="flex justify-between items-center p-3 rounded-lg bg-gradient-to-r from-violet-500/10 to-purple-500/10 border border-violet-500/20">
                <span className="text-muted-foreground font-medium">Custom Revenue</span>
                <span className="font-bold text-lg bg-gradient-to-r from-violet-500 to-purple-500 bg-clip-text text-transparent">
                  ${summary?.customRevenue?.toLocaleString() || '0'}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
