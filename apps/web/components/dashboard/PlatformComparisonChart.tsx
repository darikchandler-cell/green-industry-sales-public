'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { Skeleton } from '@/components/ui/skeleton';

interface PlatformData {
  platform: string;
  revenue: number;
  profit: number;
  orders: number;
  marginPercent: number;
}

interface PlatformComparisonChartProps {
  data: PlatformData[];
  loading?: boolean;
}

export function PlatformComparisonChart({ data, loading }: PlatformComparisonChartProps) {
  if (loading) {
    return (
      <Card className="relative border-0 shadow-lg overflow-hidden hover:shadow-xl transition-shadow">
        <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/5 to-teal-500/5 opacity-30 pointer-events-none" />
        <CardHeader>
          <CardTitle className="text-lg font-semibold">Platform Performance</CardTitle>
        </CardHeader>
        <CardContent>
          <Skeleton className="h-[300px] w-full" />
        </CardContent>
      </Card>
    );
  }

  if (!data || data.length === 0) {
    return (
      <Card className="relative border-0 shadow-lg overflow-hidden hover:shadow-xl transition-shadow">
        <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/5 to-teal-500/5 opacity-30 pointer-events-none" />
        <CardHeader>
          <CardTitle className="text-lg font-semibold">Platform Performance</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-[300px] flex items-center justify-center text-muted-foreground">
            No data available
          </div>
        </CardContent>
      </Card>
    );
  }

  const chartData = data.map((p) => ({
    platform: p.platform.charAt(0).toUpperCase() + p.platform.slice(1),
    Revenue: p.revenue,
    Profit: p.profit,
    Orders: p.orders,
    'Margin %': p.marginPercent,
  }));

  return (
    <Card className="relative border-0 shadow-lg overflow-hidden hover:shadow-xl transition-shadow">
      <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-indigo-500/5 opacity-30 pointer-events-none" />
      <CardHeader>
        <CardTitle className="text-lg font-semibold">Platform Performance</CardTitle>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={chartData}>
            <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
            <XAxis 
              dataKey="platform" 
              className="text-xs"
              tick={{ fill: 'hsl(var(--muted-foreground))' }}
            />
            <YAxis 
              yAxisId="left"
              className="text-xs"
              tick={{ fill: 'hsl(var(--muted-foreground))' }}
              tickFormatter={(value) => `$${(value / 1000).toFixed(0)}k`}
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
                } else if (name === 'Orders') {
                  return [value.toLocaleString(), name];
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
            <Bar yAxisId="left" dataKey="Revenue" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
            <Bar yAxisId="left" dataKey="Profit" fill="#10b981" radius={[4, 4, 0, 0]} />
            <Bar yAxisId="right" dataKey="Margin %" fill="#f59e0b" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  );
}

