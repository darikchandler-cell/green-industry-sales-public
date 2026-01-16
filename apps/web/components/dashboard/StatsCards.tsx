'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { DollarSign, TrendingUp, Package, ShoppingCart, Users, Percent, ArrowUpDown, Receipt, TrendingDown, AlertTriangle, ExternalLink, ArrowUp, ArrowDown } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';

interface YoYTrends {
  revenue?: number;
  profit?: number;
  netProfit?: number;
  unitsSold?: number;
  orders?: number;
  avgOrderValue?: number;
  marginPercent?: number;
  customerCount?: number;
}

interface StatsCardsProps {
  revenue?: number;
  profit?: number;
  netProfit?: number;
  unitsSold?: number;
  orders?: number;
  avgOrderValue?: number;
  marginPercent?: number;
  customerCount?: number;
  returnRate?: number;
  negativeMargins?: {
    count: number;
    totalNegativeMargin: number;
  };
  loading?: boolean;
  yoyTrends?: YoYTrends;
}

// Trend indicator component showing YoY comparison
function TrendIndicator({ value, inverse = false }: { value?: number; inverse?: boolean }) {
  if (value === undefined || value === null || isNaN(value)) return null;
  
  // For inverse metrics (like return rate), down is good
  const isPositive = inverse ? value < 0 : value > 0;
  const isNeutral = Math.abs(value) < 0.1;
  
  if (isNeutral) return null;
  
  const Icon = value > 0 ? ArrowUp : ArrowDown;
  const colorClass = isPositive 
    ? 'text-emerald-500' 
    : 'text-rose-500';
  const bgClass = isPositive 
    ? 'bg-emerald-500/10' 
    : 'bg-rose-500/10';
  
  return (
    <div 
      className={`flex items-center gap-0.5 text-[10px] font-semibold ${colorClass} ${bgClass} px-1.5 py-0.5 rounded-full`}
      title="Compared to same period last year"
    >
      <Icon className="h-2.5 w-2.5" strokeWidth={3} />
      <span>{Math.abs(value).toFixed(1)}%</span>
    </div>
  );
}

export function StatsCards({ 
  revenue, 
  profit, 
  netProfit,
  unitsSold, 
  orders, 
  avgOrderValue,
  marginPercent,
  customerCount,
  returnRate,
  negativeMargins,
  loading,
  yoyTrends,
}: StatsCardsProps) {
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

  const formatPercent = (value: number) => {
    return `${value.toFixed(1)}%`;
  };

  // Check if we have ANY data - if so, show it even while loading
  const hasData = revenue !== undefined || profit !== undefined || netProfit !== undefined ||
                  unitsSold !== undefined || orders !== undefined ||
                  avgOrderValue !== undefined || marginPercent !== undefined ||
                  customerCount !== undefined || returnRate !== undefined;

  const stats = [
    {
      title: 'Total Revenue',
      value: revenue !== undefined ? formatCurrency(revenue) : '—',
      hasValue: revenue !== undefined,
      icon: DollarSign,
      gradient: 'from-emerald-500 to-teal-600',
      bgGradient: 'from-emerald-500/10 to-teal-600/10',
      iconColor: 'text-emerald-600 dark:text-emerald-400',
      trendKey: 'revenue' as const,
    },
    {
      title: 'Gross Profit',
      value: profit !== undefined ? formatCurrency(profit) : '—',
      hasValue: profit !== undefined,
      icon: TrendingUp,
      gradient: 'from-green-500 to-emerald-600',
      bgGradient: 'from-green-500/10 to-emerald-600/10',
      iconColor: 'text-green-600 dark:text-green-400',
      trendKey: 'profit' as const,
    },
    {
      title: 'Net Profit',
      value: netProfit !== undefined ? formatCurrency(netProfit) : '—',
      hasValue: netProfit !== undefined,
      icon: TrendingDown,
      gradient: 'from-emerald-500 to-teal-600',
      bgGradient: 'from-emerald-500/10 to-teal-600/10',
      iconColor: 'text-emerald-600 dark:text-emerald-400',
      trendKey: 'netProfit' as const,
    },
    {
      title: 'Units Sold',
      value: unitsSold !== undefined ? formatNumber(unitsSold) : '—',
      hasValue: unitsSold !== undefined,
      icon: Package,
      gradient: 'from-teal-500 to-cyan-600',
      bgGradient: 'from-teal-500/10 to-cyan-600/10',
      iconColor: 'text-teal-600 dark:text-teal-400',
      trendKey: 'unitsSold' as const,
    },
    {
      title: 'Total Orders',
      value: orders !== undefined ? formatNumber(orders) : '—',
      hasValue: orders !== undefined,
      icon: ShoppingCart,
      gradient: 'from-lime-500 to-green-600',
      bgGradient: 'from-lime-500/10 to-green-600/10',
      iconColor: 'text-lime-600 dark:text-lime-400',
      trendKey: 'orders' as const,
    },
    {
      title: 'Avg Order Value',
      value: avgOrderValue !== undefined ? formatCurrency(avgOrderValue) : '—',
      hasValue: avgOrderValue !== undefined,
      icon: Receipt,
      gradient: 'from-teal-500 to-emerald-600',
      bgGradient: 'from-teal-500/10 to-emerald-600/10',
      iconColor: 'text-teal-600 dark:text-teal-400',
      trendKey: 'avgOrderValue' as const,
    },
    {
      title: 'Margin %',
      value: marginPercent !== undefined ? formatPercent(marginPercent) : '—',
      hasValue: marginPercent !== undefined,
      icon: Percent,
      gradient: 'from-purple-500 to-pink-600',
      bgGradient: 'from-purple-500/10 to-pink-600/10',
      iconColor: 'text-purple-600 dark:text-purple-400',
      trendKey: 'marginPercent' as const,
    },
    {
      title: 'Customers',
      value: customerCount !== undefined ? formatNumber(customerCount) : '—',
      hasValue: customerCount !== undefined,
      icon: Users,
      gradient: 'from-teal-500 to-emerald-600',
      bgGradient: 'from-teal-500/10 to-emerald-600/10',
      iconColor: 'text-teal-600 dark:text-teal-400',
      trendKey: 'customerCount' as const,
    },
    {
      title: 'Return Rate',
      value: returnRate !== undefined ? formatPercent(returnRate) : '—',
      hasValue: returnRate !== undefined,
      icon: ArrowUpDown,
      gradient: 'from-orange-500 to-red-600',
      bgGradient: 'from-orange-500/10 to-red-600/10',
      iconColor: 'text-orange-600 dark:text-orange-400',
      trendKey: null, // Return rate doesn't have YoY comparison
      inverse: true, // Lower is better
    },
  ];

  // Only show full skeleton state if loading AND we have NO data at all
  if (loading && !hasData) {
    return (
      <div className="grid grid-cols-2 gap-4 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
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
    <div className="grid grid-cols-2 gap-4 md:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
      {stats.map((stat) => {
        const Icon = stat.icon;
        // Show skeleton for individual cards that don't have data yet while loading
        const showSkeleton = loading && !stat.hasValue;
        
        return (
          <Card 
            key={stat.title}
            className="relative overflow-hidden border-0 shadow-lg hover:shadow-xl transition-all duration-300 bg-gradient-to-br bg-card"
          >
            <div className={`absolute inset-0 bg-gradient-to-br ${stat.bgGradient} opacity-50 pointer-events-none`} />
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 relative z-10">
              <CardTitle className="text-sm font-medium text-muted-foreground">{stat.title}</CardTitle>
              <div className={`p-2 rounded-lg bg-gradient-to-br ${stat.gradient}/30 flex items-center justify-center relative z-20 min-w-[36px] min-h-[36px] border ${stat.gradient.split(' ')[0]}/20 animate-float`}>
                <Icon className={`h-5 w-5 ${stat.iconColor} flex-shrink-0`} strokeWidth={2.5} fill="currentColor" fillOpacity={0.2} />
              </div>
            </CardHeader>
            <CardContent className="relative z-10">
              {showSkeleton ? (
                <Skeleton className="h-8 w-24" />
              ) : (
                <div className="flex items-center gap-2">
                  <div className={`text-[27px] font-bold bg-gradient-to-br ${stat.gradient} bg-clip-text text-transparent`}>
                    {stat.value}
                  </div>
                  {stat.trendKey && yoyTrends && (
                    <TrendIndicator 
                      value={yoyTrends[stat.trendKey]} 
                      inverse={'inverse' in stat && stat.inverse}
                    />
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
      
      {/* Negative Margin Card */}
      {negativeMargins && negativeMargins.count > 0 && (
        <Card className="relative overflow-hidden border-0 shadow-lg hover:shadow-xl transition-all duration-300 bg-gradient-to-br bg-card border-l-4 border-l-red-500">
          <div className="absolute inset-0 bg-gradient-to-br from-red-500/10 to-orange-600/10 opacity-50 pointer-events-none" />
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2 relative z-10">
            <CardTitle className="text-sm font-medium text-red-900 dark:text-red-200">Negative Margins</CardTitle>
            <div className="p-2 rounded-lg bg-gradient-to-br from-red-500/30 to-orange-600/30 flex items-center justify-center relative z-20 min-w-[36px] min-h-[36px] border border-red-500/20 animate-float">
              <AlertTriangle className="h-5 w-5 text-red-600 dark:text-red-400 flex-shrink-0" strokeWidth={2.5} fill="currentColor" fillOpacity={0.2} />
            </div>
          </CardHeader>
          <CardContent className="relative z-10">
            <div className="flex flex-col gap-1">
              <div className="text-[27px] font-bold bg-gradient-to-br from-red-500 to-orange-600 bg-clip-text text-transparent">
                {negativeMargins.count} {negativeMargins.count === 1 ? 'Order' : 'Orders'}
              </div>
              <div className="flex items-center justify-between mt-1">
                <span className="text-sm text-red-700 dark:text-red-300 font-medium">
                  {formatCurrency(Math.abs(negativeMargins.totalNegativeMargin))} Loss
                </span>
                <Link href="/dashboard/orders?marginFilter=negative">
                  <Button variant="ghost" size="sm" className="h-6 px-2 text-xs gap-1 text-red-700 hover:text-red-800 hover:bg-red-100 dark:text-red-300 dark:hover:bg-red-900/30">
                    View <ExternalLink className="h-3 w-3" />
                  </Button>
                </Link>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

