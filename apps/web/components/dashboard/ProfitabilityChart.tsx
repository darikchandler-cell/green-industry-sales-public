'use client';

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

interface ProfitabilityChartProps {
  data: TimeSeriesDataPoint[];
  loading?: boolean;
}

import { LoadingSpinner } from '@/components/ui/loading-spinner';

export function ProfitabilityChart({ data, loading }: ProfitabilityChartProps) {
  if (loading || !data || data.length === 0) {
    return (
      <Card className="relative border-0 shadow-lg overflow-hidden hover:shadow-xl transition-shadow">
        <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/5 to-teal-500/5 opacity-30 pointer-events-none" />
        <CardHeader>
          <CardTitle className="text-lg font-semibold">Profitability Trend</CardTitle>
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
    .map((point) => {
      try {
        const date = point.date.includes('T') ? parseISO(point.date) : new Date(point.date);
        return {
          date: format(date, 'MMM dd'),
          'Gross Profit': point.grossProfit || 0,
          'Net Profit': point.netProfit || 0,
          'Margin %': point.marginPercent || 0,
        };
      } catch (error) {
        console.warn('Invalid date in profitability chart:', point.date, error);
        return null;
      }
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  return (
    <Card className="relative border-0 shadow-lg overflow-hidden hover:shadow-xl transition-shadow">
      <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/5 to-teal-500/5 opacity-30 pointer-events-none" />
      <CardHeader>
        <CardTitle className="text-lg font-semibold">Profitability Trend</CardTitle>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={chartData}>
            <defs>
              <linearGradient id="grossProfitGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#10b981" stopOpacity={0.3}/>
                <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
              </linearGradient>
              <linearGradient id="netProfitGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
            <XAxis 
              dataKey="date" 
              className="text-xs"
              tick={{ fill: 'hsl(var(--muted-foreground))' }}
            />
            <YAxis 
              yAxisId="left"
              className="text-xs"
              tick={{ fill: 'hsl(var(--muted-foreground))' }}
              tickFormatter={(value) => `$${value.toLocaleString()}`}
            />
            <YAxis 
              yAxisId="right"
              orientation="right"
              className="text-xs"
              tick={{ fill: 'hsl(var(--muted-foreground))' }}
              tickFormatter={(value) => `${value}%`}
            />
            <Tooltip 
              formatter={(value: number, name: string) => {
                if (name === 'Margin %') {
                  return [`${value.toFixed(1)}%`, name];
                }
                return [`$${value.toLocaleString()}`, name];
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
              yAxisId="left"
              type="monotone"
              dataKey="Gross Profit"
              stroke="#10b981"
              strokeWidth={3}
              dot={{ fill: '#10b981', r: 4 }}
              activeDot={{ r: 6 }}
            />
            <Line
              yAxisId="left"
              type="monotone"
              dataKey="Net Profit"
              stroke="#3b82f6"
              strokeWidth={3}
              dot={{ fill: '#3b82f6', r: 4 }}
              activeDot={{ r: 6 }}
            />
            <Line
              yAxisId="right"
              type="monotone"
              dataKey="Margin %"
              stroke="#f59e0b"
              strokeWidth={2}
              strokeDasharray="5 5"
              dot={{ fill: '#f59e0b', r: 3 }}
              activeDot={{ r: 5 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}

