'use client';

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { format, parseISO } from 'date-fns';
import type { TimeSeriesDataPoint } from '@/lib/types';

interface RevenueChartProps {
  data: TimeSeriesDataPoint[];
  comparisonData?: TimeSeriesDataPoint[];
  loading?: boolean;
}

import { LoadingSpinner } from '@/components/ui/loading-spinner';

export function RevenueChart({ data, comparisonData, loading }: RevenueChartProps) {
  // #region agent log
  React.useEffect(() => {
    console.log('[DEBUG] RevenueChart rendered - Card classes: relative border-0 shadow-lg overflow-hidden, bg-card from Card component');
  }, []);
  // #endregion

  if (loading || !data || data.length === 0) {
    return (
      <Card className="relative border-0 shadow-lg overflow-hidden hover:shadow-xl transition-shadow">
        <div className="absolute inset-0 bg-gradient-to-br from-violet-500/5 to-purple-500/5 opacity-30 pointer-events-none" />
        <CardHeader>
          <CardTitle>Revenue Trend</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-[300px] flex items-center justify-center text-muted-foreground">
            {loading ? <LoadingSpinner centered={false} /> : 'No data available'}
          </div>
        </CardContent>
      </Card>
    );
  }

  const chartData = data
    .filter(point => point.date) // Filter out invalid dates
    .map((point, index) => {
      try {
        const date = point.date.includes('T') ? parseISO(point.date) : new Date(point.date);
        const comparisonPoint = comparisonData?.[index];
        return {
          date: format(date, 'MMM dd'),
          Revenue: point.revenue || 0,
          'Regular Orders': point.regularRevenue || 0,
          'Custom Orders': point.customRevenue || 0,
          Profit: point.grossProfit || 0,
          'Previous Period': comparisonPoint?.revenue || null,
        };
      } catch (error) {
        console.warn('Invalid date in revenue chart:', point.date, error);
        return null;
      }
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  return (
    <Card className="relative border-0 shadow-lg overflow-hidden hover:shadow-xl transition-shadow">
      <div className="absolute inset-0 bg-gradient-to-br from-violet-500/5 to-purple-500/5 opacity-30 pointer-events-none" />
      <CardHeader>
        <CardTitle className="text-lg font-semibold">Revenue Trend</CardTitle>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={chartData}>
            <defs>
              <linearGradient id="revenueGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.3}/>
                <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0}/>
              </linearGradient>
              <linearGradient id="regularGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10b981" stopOpacity={0.3}/>
                <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
              </linearGradient>
              <linearGradient id="customGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#ec4899" stopOpacity={0.3}/>
                <stop offset="95%" stopColor="#ec4899" stopOpacity={0}/>
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
            <XAxis 
              dataKey="date" 
              className="text-xs"
              tick={{ fill: 'hsl(var(--muted-foreground))' }}
            />
            <YAxis 
              className="text-xs"
              tick={{ fill: 'hsl(var(--muted-foreground))' }}
            />
            <Tooltip 
              formatter={(value: number, name: string) => {
                if (name === 'Previous Period' || name === 'Profit') {
                  return value !== null ? `$${value.toLocaleString()}` : 'N/A';
                }
                return `$${value.toLocaleString()}`;
              }}
              contentStyle={{
                backgroundColor: 'hsl(var(--card))',
                border: '1px solid hsl(var(--border))',
                borderRadius: '0.5rem',
                color: 'hsl(var(--foreground))',
              }}
              labelStyle={{
                color: 'hsl(var(--foreground))',
              }}
              itemStyle={{
                color: 'hsl(var(--foreground))',
              }}
            />
            <Legend 
              wrapperStyle={{ paddingTop: '20px' }}
            />
            <Line
              type="monotone"
              dataKey="Revenue"
              stroke="#8b5cf6"
              strokeWidth={3}
              dot={{ fill: '#8b5cf6', r: 4 }}
              activeDot={{ r: 6 }}
            />
            {chartData.some((d) => d.Profit > 0) && (
              <Line
                type="monotone"
                dataKey="Profit"
                stroke="#10b981"
                strokeWidth={2}
                strokeDasharray="5 5"
                dot={{ fill: '#10b981', r: 3 }}
                activeDot={{ r: 5 }}
              />
            )}
            {comparisonData && chartData.some((d) => d['Previous Period'] !== null) && (
              <Line
                type="monotone"
                dataKey="Previous Period"
                stroke="#94a3b8"
                strokeWidth={2}
                strokeDasharray="3 3"
                dot={{ fill: '#94a3b8', r: 3 }}
                activeDot={{ r: 5 }}
              />
            )}
            {chartData.some((d) => d['Regular Orders'] > 0 || d['Custom Orders'] > 0) && (
              <>
                <Line
                  type="monotone"
                  dataKey="Regular Orders"
                  stroke="#10b981"
                  strokeWidth={2}
                  dot={{ fill: '#10b981', r: 3 }}
                  activeDot={{ r: 5 }}
                />
                <Line
                  type="monotone"
                  dataKey="Custom Orders"
                  stroke="#ec4899"
                  strokeWidth={2}
                  dot={{ fill: '#ec4899', r: 3 }}
                  activeDot={{ r: 5 }}
                />
              </>
            )}
          </LineChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}

