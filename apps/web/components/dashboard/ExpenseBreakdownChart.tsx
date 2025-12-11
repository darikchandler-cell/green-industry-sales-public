'use client';

import React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
  Legend,
} from 'recharts';
import { Skeleton } from '@/components/ui/skeleton';

interface ExpenseBreakdownChartProps {
  cogs: number;
  shippingCost: number;
  platformFees: number;
  paymentProcessingFees: number;
  adSpend: number;
  operationalCosts: number;
  infrastructureCosts: number;
  loading?: boolean;
}

const COLORS = ['#ef4444', '#f97316', '#f59e0b', '#eab308', '#84cc16', '#22c55e', '#06b6d4'];

export function ExpenseBreakdownChart({
  cogs,
  shippingCost,
  platformFees,
  paymentProcessingFees,
  adSpend,
  operationalCosts,
  infrastructureCosts,
  loading,
}: ExpenseBreakdownChartProps) {
  // #region agent log
  React.useEffect(() => {
    console.log('[DEBUG] ExpenseBreakdownChart rendered - Card classes: relative border-0 shadow-lg overflow-hidden, bg-card from Card component');
  }, []);
  // #endregion

  if (loading) {
    return (
      <Card className="relative border-0 shadow-lg overflow-hidden hover:shadow-xl transition-shadow">
        <div className="absolute inset-0 bg-gradient-to-br from-red-500/5 to-orange-500/5 opacity-30 pointer-events-none" />
        <CardHeader>
          <CardTitle className="text-lg font-semibold">Expense Breakdown</CardTitle>
        </CardHeader>
        <CardContent>
          <Skeleton className="h-[300px] w-full" />
        </CardContent>
      </Card>
    );
  }

  const data = [
    { name: 'COGS', value: cogs },
    { name: 'Shipping', value: shippingCost },
    { name: 'Platform Fees', value: platformFees },
    { name: 'Payment Processing', value: paymentProcessingFees },
    { name: 'Ad Spend', value: adSpend },
    { name: 'Operational Costs', value: operationalCosts },
    { name: 'Infrastructure', value: infrastructureCosts },
  ].filter(item => item.value > 0);

  const total = data.reduce((sum, item) => sum + item.value, 0);

  if (total === 0) {
    return (
      <Card className="relative border-0 shadow-lg overflow-hidden hover:shadow-xl transition-shadow">
        <div className="absolute inset-0 bg-gradient-to-br from-red-500/5 to-orange-500/5 opacity-30 pointer-events-none" />
        <CardHeader>
          <CardTitle className="text-lg font-semibold">Expense Breakdown</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-[300px] flex items-center justify-center text-muted-foreground">
            No expense data available
          </div>
        </CardContent>
      </Card>
    );
  }

  const chartData = data.map(item => ({
    ...item,
    percentage: ((item.value / total) * 100).toFixed(1),
  }));

  return (
    <Card className="relative border-0 shadow-lg overflow-hidden hover:shadow-xl transition-shadow ring-2 ring-cyan-500" data-debug="expense-v3">
      <div className="absolute inset-0 bg-gradient-to-br from-red-500/5 to-orange-500/5 opacity-30 pointer-events-none" />
      <CardHeader className="pb-2">
        <CardTitle className="text-lg font-semibold">Expense Breakdown</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col md:flex-row items-center md:items-center gap-0">
          <div className="flex-1 w-full h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chartData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ cx, cy, midAngle, innerRadius, outerRadius, percent }) => {
                    const RADIAN = Math.PI / 180;
                    const radius = innerRadius + (outerRadius - innerRadius) * 0.5;
                    const x = cx + radius * Math.cos(-midAngle * RADIAN);
                    const y = cy + radius * Math.sin(-midAngle * RADIAN);
                    return null; // Don't show labels on the pie itself if we have a detailed key
                  }}
                  outerRadius={100}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {chartData.map((entry, index) => (
                    <Cell 
                      key={`cell-${index}`} 
                      fill={COLORS[index % COLORS.length]} 
                      stroke="hsl(var(--card))"
                      strokeWidth={2}
                    />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: number) => `$${value.toLocaleString()}`}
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
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex-1 w-full pt-4 md:pt-0">
            <div className="grid grid-cols-1 gap-2 text-sm">
              {chartData.map((item, index) => (
                <div key={item.name} className="flex items-center justify-between p-2 rounded-lg hover:bg-muted/50 transition-colors">
                  <div className="flex items-center gap-2">
                    <div
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: COLORS[index % COLORS.length] }}
                    />
                    <span className="text-muted-foreground">{item.name}</span>
                  </div>
                  <div className="text-right">
                    <div className="font-medium">${item.value.toLocaleString()}</div>
                    <div className="text-xs text-muted-foreground">({item.percentage}%)</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

