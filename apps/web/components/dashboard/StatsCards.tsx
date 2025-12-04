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

  // Check if we have ANY data - if so, show it even while loading
  const hasData = revenue !== undefined || profit !== undefined || 
                  unitsSold !== undefined || orders !== undefined;

  const stats = [
    {
      title: 'Total Revenue',
      value: revenue !== undefined ? formatCurrency(revenue) : '—',
      hasValue: revenue !== undefined,
      icon: DollarSign,
      gradient: 'from-emerald-500 to-teal-600',
      bgGradient: 'from-emerald-500/10 to-teal-600/10',
      iconColor: 'text-emerald-300',
    },
    {
      title: 'Gross Profit',
      value: profit !== undefined ? formatCurrency(profit) : '—',
      hasValue: profit !== undefined,
      icon: TrendingUp,
      gradient: 'from-green-500 to-emerald-600',
      bgGradient: 'from-green-500/10 to-emerald-600/10',
      iconColor: 'text-green-300',
    },
    {
      title: 'Units Sold',
      value: unitsSold !== undefined ? formatNumber(unitsSold) : '—',
      hasValue: unitsSold !== undefined,
      icon: Package,
      gradient: 'from-teal-500 to-cyan-600',
      bgGradient: 'from-teal-500/10 to-cyan-600/10',
      iconColor: 'text-teal-300',
    },
    {
      title: 'Total Orders',
      value: orders !== undefined ? formatNumber(orders) : '—',
      hasValue: orders !== undefined,
      icon: ShoppingCart,
      gradient: 'from-lime-500 to-green-600',
      bgGradient: 'from-lime-500/10 to-green-600/10',
      iconColor: 'text-lime-300',
    },
  ];

  // Only show full skeleton state if loading AND we have NO data at all
  if (loading && !hasData) {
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
          <Card 
            key={stat.title}
            className="relative overflow-hidden border-0 shadow-lg hover:shadow-xl transition-all duration-300 bg-gradient-to-br bg-card"
          >
            <div className={`absolute inset-0 bg-gradient-to-br ${stat.bgGradient} opacity-50`} />
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 relative z-10">
              <CardTitle className="text-sm font-medium text-muted-foreground">{stat.title}</CardTitle>
              <div className={`p-2 rounded-lg bg-gradient-to-br ${stat.gradient} bg-opacity-20 flex items-center justify-center relative z-20`} style={{ minWidth: '36px', minHeight: '36px' }}>
                <Icon className={`h-5 w-5 ${stat.iconColor} flex-shrink-0`} strokeWidth={3} style={{ display: 'block', opacity: 1 }} />
              </div>
            </CardHeader>
            <CardContent className="relative z-10">
              <div className={`text-3xl font-bold bg-gradient-to-br ${stat.gradient} bg-clip-text text-transparent`}>
                {stat.value}
              </div>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

