'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { DollarSign, TrendingUp, Package, ShoppingCart } from 'lucide-react';

interface StatsCardsProps {
  revenue?: number;
  profit?: number;
  unitsSold?: number;
  orders?: number;
  loading?: boolean;
}

export function StatsCards({ revenue, profit, unitsSold, orders, loading }: StatsCardsProps) {
  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(value);
  };

  const formatNumber = (value: number) => {
    return new Intl.NumberFormat('en-US').format(value);
  };

  const stats = [
    {
      title: 'Total Revenue',
      value: revenue !== undefined ? formatCurrency(revenue) : '—',
      icon: DollarSign,
      color: 'text-green-600',
    },
    {
      title: 'Gross Profit',
      value: profit !== undefined ? formatCurrency(profit) : '—',
      icon: TrendingUp,
      color: 'text-blue-600',
    },
    {
      title: 'Units Sold',
      value: unitsSold !== undefined ? formatNumber(unitsSold) : '—',
      icon: Package,
      color: 'text-purple-600',
    },
    {
      title: 'Total Orders',
      value: orders !== undefined ? formatNumber(orders) : '—',
      icon: ShoppingCart,
      color: 'text-orange-600',
    },
  ];

  if (loading) {
    return (
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <Card key={stat.title}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">{stat.title}</CardTitle>
              <stat.icon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-8 w-24" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
      {stats.map((stat) => {
        const Icon = stat.icon;
        return (
          <Card key={stat.title}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">{stat.title}</CardTitle>
              <Icon className={`h-4 w-4 ${stat.color}`} />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stat.value}</div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

