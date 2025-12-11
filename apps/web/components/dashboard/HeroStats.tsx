'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { 
  DollarSign, 
  TrendingUp, 
  ShoppingCart, 
  Receipt, 
  ChevronDown, 
  ChevronUp,
  Package,
  Percent,
  Users,
  ArrowUpDown,
  AlertTriangle,
  ExternalLink,
  Truck,
  Megaphone,
  Building,
  BarChart3
} from 'lucide-react';
import { cn } from '@/lib/utils';
import Link from 'next/link';

// Animated counter hook with easing
function useCountUp(end: number, duration = 800, decimals = 0) {
  const [count, setCount] = useState(0);
  const prevEndRef = useRef<number | null>(null);
  const animationRef = useRef<number | null>(null);

  useEffect(() => {
    // Skip if end is undefined/NaN or same as before
    if (end === undefined || isNaN(end)) {
      setCount(0);
      return;
    }
    
    if (prevEndRef.current === end) return;
    
    const startValue = prevEndRef.current ?? 0;
    prevEndRef.current = end;
    
    const startTime = performance.now();
    
    const animate = (currentTime: number) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      
      // Ease-out cubic for smooth deceleration
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = startValue + (end - startValue) * eased;
      
      setCount(Number(current.toFixed(decimals)));
      
      if (progress < 1) {
        animationRef.current = requestAnimationFrame(animate);
      }
    };
    
    animationRef.current = requestAnimationFrame(animate);
    
    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [end, duration, decimals]);

  return count;
}

// Change indicator pill with animation
function ChangePill({ percent, inverse = false }: { percent?: number; inverse?: boolean }) {
  if (percent === undefined || isNaN(percent) || Math.abs(percent) < 0.1) return null;
  
  const isPositive = inverse ? percent < 0 : percent > 0;
  
  return (
    <span className={cn(
      "inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-xs font-semibold transition-all animate-in fade-in slide-in-from-right-2 duration-300",
      isPositive 
        ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300" 
        : "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300"
    )}>
      {percent > 0 ? '↑' : '↓'} {Math.abs(percent).toFixed(1)}%
    </span>
  );
}

interface YoYTrends {
  revenue?: number;
  profit?: number;
  netProfit?: number;
  unitsSold?: number;
  orders?: number;
  avgOrderValue?: number;
  marginPercent?: number;
  customerCount?: number;
  cogs?: number;
  shippingProfit?: number;
  adSpend?: number;
  platformFees?: number;
  roas?: number;
}

interface HeroStatsProps {
  revenue?: number;
  grossProfit?: number;
  netProfit?: number;
  netProfitPercent?: number;
  orders?: number;
  avgOrderValue?: number;
  unitsSold?: number;
  marginPercent?: number;
  customerCount?: number;
  returnRate?: number;
  negativeMargins?: {
    count: number;
    totalNegativeMargin: number;
  };
  // Cost breakdown
  cogs?: number;
  shippingProfit?: number;
  adSpend?: number;
  platformFees?: number;
  roas?: number;
  loading?: boolean;
  yoyTrends?: YoYTrends;
  priorPeriod?: {
    revenue?: number;
    grossProfit?: number;
    netProfit?: number;
    orders?: number;
  };
}

export function HeroStats({ 
  revenue, 
  grossProfit,
  netProfit,
  netProfitPercent,
  orders, 
  avgOrderValue,
  unitsSold,
  marginPercent,
  customerCount,
  returnRate,
  negativeMargins,
  cogs,
  shippingProfit,
  adSpend,
  platformFees,
  roas,
  loading,
  yoyTrends,
  priorPeriod,
}: HeroStatsProps) {
  const [expanded, setExpanded] = useState(false);
  
  // Animated values for hero cards
  const animatedRevenue = useCountUp(revenue ?? 0, 800);
  const animatedNetProfit = useCountUp(netProfit ?? 0, 800);
  const animatedOrders = useCountUp(orders ?? 0, 600);
  const animatedAOV = useCountUp(avgOrderValue ?? 0, 700);
  
  // Animated values for expanded section
  const animatedGrossProfit = useCountUp(grossProfit ?? 0, 700);
  const animatedUnits = useCountUp(unitsSold ?? 0, 600);
  const animatedCustomers = useCountUp(customerCount ?? 0, 600);

  // #region agent log
  React.useEffect(() => {
    console.log('[DEBUG] HeroStats rendered - Card classes: relative border-0 shadow-lg overflow-hidden, bg-card from Card component');
  }, []);
  // #endregion

  const formatCurrency = (v: number) => 
    new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(v);

  const formatNumber = (v: number) => 
    new Intl.NumberFormat('en-US').format(v);

  const formatPercent = (v: number) => 
    `${v.toFixed(1)}%`;

  // Calculate deltas from prior period
  const revenueDelta = priorPeriod?.revenue !== undefined && revenue !== undefined 
    ? revenue - priorPeriod.revenue 
    : undefined;
  const profitDelta = priorPeriod?.netProfit !== undefined && netProfit !== undefined 
    ? netProfit - priorPeriod.netProfit 
    : undefined;
  const ordersDelta = priorPeriod?.orders !== undefined && orders !== undefined 
    ? orders - priorPeriod.orders 
    : undefined;

  // Hero stats - the 4 most important
  const heroStats = [
    { 
      label: 'Total Revenue', 
      value: formatCurrency(animatedRevenue), 
      change: yoyTrends?.revenue,
      delta: revenueDelta,
      icon: DollarSign,
      gradient: 'from-emerald-500 to-teal-500',
      bgGradient: 'from-emerald-500/5 to-teal-500/5',
    },
    { 
      label: 'Net Profit', 
      value: formatCurrency(animatedNetProfit), 
      subValue: netProfitPercent !== undefined ? `${netProfitPercent.toFixed(1)}% margin` : undefined,
      change: yoyTrends?.netProfit,
      delta: profitDelta,
      icon: TrendingUp,
      gradient: 'from-green-500 to-emerald-600',
      bgGradient: 'from-green-500/5 to-emerald-600/5',
      highlight: netProfit !== undefined && netProfit > 0,
    },
    { 
      label: 'Total Orders', 
      value: formatNumber(animatedOrders), 
      change: yoyTrends?.orders,
      delta: ordersDelta,
      icon: ShoppingCart,
      gradient: 'from-blue-500 to-indigo-500',
      bgGradient: 'from-blue-500/5 to-indigo-500/5',
    },
    { 
      label: 'Avg Order Value', 
      value: formatCurrency(animatedAOV), 
      change: yoyTrends?.avgOrderValue,
      icon: Receipt,
      gradient: 'from-violet-500 to-purple-500',
      bgGradient: 'from-violet-500/5 to-purple-500/5',
    },
  ];

  // Secondary stats - shown when expanded
  const secondaryStats = [
    { 
      label: 'Gross Profit', 
      value: formatCurrency(animatedGrossProfit),
      change: yoyTrends?.profit,
      icon: TrendingUp,
      gradient: 'from-lime-500 to-green-500',
      bgGradient: 'from-lime-500/5 to-green-500/5',
    },
    { 
      label: 'Units Sold', 
      value: formatNumber(animatedUnits),
      change: yoyTrends?.unitsSold,
      icon: Package,
      gradient: 'from-teal-500 to-cyan-500',
      bgGradient: 'from-teal-500/5 to-cyan-500/5',
    },
    { 
      label: 'Margin %', 
      value: marginPercent !== undefined ? formatPercent(marginPercent) : '—',
      change: yoyTrends?.marginPercent,
      icon: Percent,
      gradient: 'from-purple-500 to-pink-500',
      bgGradient: 'from-purple-500/5 to-pink-500/5',
    },
    { 
      label: 'Customers', 
      value: formatNumber(animatedCustomers),
      change: yoyTrends?.customerCount,
      icon: Users,
      gradient: 'from-cyan-500 to-blue-500',
      bgGradient: 'from-cyan-500/5 to-blue-500/5',
    },
    { 
      label: 'Return Rate', 
      value: returnRate !== undefined ? formatPercent(returnRate) : '—',
      icon: ArrowUpDown,
      gradient: 'from-orange-500 to-red-500',
      bgGradient: 'from-orange-500/5 to-red-500/5',
      inverse: true,
    },
  ];

  // Cost breakdown stats - shown in expanded section
  const costStats = [
    { 
      label: 'COGS', 
      value: cogs !== undefined ? formatCurrency(cogs) : '—',
      change: yoyTrends?.cogs,
      icon: Receipt,
      gradient: 'from-orange-500 to-red-500',
      bgGradient: 'from-orange-500/5 to-red-500/5',
      inverse: true,
    },
    { 
      label: 'Shipping', 
      value: shippingProfit !== undefined ? formatCurrency(shippingProfit) : '—',
      change: yoyTrends?.shippingProfit,
      icon: Truck,
      gradient: 'from-teal-500 to-cyan-500',
      bgGradient: 'from-teal-500/5 to-cyan-500/5',
    },
    { 
      label: 'Ad Spend', 
      value: adSpend !== undefined ? formatCurrency(adSpend) : '—',
      change: yoyTrends?.adSpend,
      icon: Megaphone,
      gradient: 'from-blue-500 to-indigo-500',
      bgGradient: 'from-blue-500/5 to-indigo-500/5',
    },
    { 
      label: 'Fees', 
      value: platformFees !== undefined ? formatCurrency(platformFees) : '—',
      change: yoyTrends?.platformFees,
      icon: Building,
      gradient: 'from-purple-500 to-pink-500',
      bgGradient: 'from-purple-500/5 to-pink-500/5',
      inverse: true,
    },
    { 
      label: 'ROAS', 
      value: roas !== undefined && adSpend && adSpend > 0 ? `${roas.toFixed(2)}x` : 'N/A',
      change: yoyTrends?.roas,
      icon: BarChart3,
      gradient: 'from-amber-500 to-orange-500',
      bgGradient: 'from-amber-500/5 to-orange-500/5',
    },
  ];

  if (loading && revenue === undefined) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i} className="relative border-0 shadow-lg overflow-hidden">
              <CardContent className="p-5">
                <div className="h-4 w-24 bg-muted rounded animate-pulse mb-3" />
                <div className="h-8 w-32 bg-muted rounded animate-pulse" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Hero Stats - Always Visible */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {heroStats.map((stat, idx) => {
          const Icon = stat.icon;
          return (
            <Card 
              key={stat.label} 
              className={cn(
                "relative border-0 shadow-lg overflow-hidden transition-all duration-300 hover:shadow-xl hover:-translate-y-0.5",
                stat.highlight && "ring-2 ring-emerald-500/20"
              )}
              style={{ animationDelay: `${idx * 50}ms` }}
            >
              <div className={cn("absolute inset-0 bg-gradient-to-br opacity-30 pointer-events-none", stat.bgGradient)} />
              <CardContent className="p-5 relative">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-muted-foreground">{stat.label}</span>
                  <div className="flex items-center gap-2">
                    <ChangePill percent={stat.change} />
                    <div className={cn(
                      "p-1.5 rounded-lg bg-gradient-to-br opacity-80",
                      stat.gradient
                    )}>
                      <Icon className="h-3.5 w-3.5 text-white" strokeWidth={2.5} />
                    </div>
                  </div>
                </div>
                <div className={cn(
                  "text-3xl font-bold bg-gradient-to-r bg-clip-text text-transparent tracking-tight",
                  stat.gradient
                )}>
                  {stat.value}
                </div>
                {stat.subValue && (
                  <p className="text-xs text-muted-foreground mt-1 font-medium">
                    {stat.subValue}
                  </p>
                )}
                {stat.delta !== undefined && (
                  <p className="text-xs text-muted-foreground mt-1">
                    <span className={stat.delta >= 0 ? 'text-emerald-600' : 'text-rose-600'}>
                      {stat.delta >= 0 ? '+' : ''}{typeof stat.delta === 'number' && stat.label.includes('Order') && !stat.label.includes('Value') 
                        ? formatNumber(stat.delta) 
                        : formatCurrency(stat.delta)}
                    </span>
                    {' '}vs prior period
                  </p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Expand/Collapse Button */}
      <div className="flex justify-center">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setExpanded(!expanded)}
          className="text-muted-foreground hover:text-foreground gap-1.5 group"
        >
          {expanded ? (
            <>
              <ChevronUp className="h-4 w-4" />
              Show Less
            </>
          ) : (
            <>
              <ChevronDown className="h-4 w-4" />
              Show More Metrics
            </>
          )}
        </Button>
      </div>

      {/* Secondary Stats - Expandable with cleaner animation */}
      {expanded && (
        <div className="space-y-2 animate-in fade-in slide-in-from-top-2 duration-300">
          {/* Row 1: Secondary Stats */}
          <div className="grid grid-cols-5 gap-2">
            {secondaryStats.map((stat) => {
              const Icon = stat.icon;
              return (
                <Card 
                  key={stat.label} 
                  className="relative border-0 shadow-lg overflow-hidden hover:shadow-xl transition-shadow"
                >
                  <div className={cn("absolute inset-0 bg-gradient-to-br opacity-30 pointer-events-none", stat.bgGradient)} />
                  <CardContent className="p-3 relative">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-medium text-muted-foreground truncate">{stat.label}</span>
                      <div className={cn(
                        "p-1 rounded-md bg-gradient-to-br opacity-70 flex-shrink-0",
                        stat.gradient
                      )}>
                        <Icon className="h-3 w-3 text-white" strokeWidth={2.5} />
                      </div>
                    </div>
                    <div className="flex items-center gap-1 flex-wrap">
                      <div className={cn(
                        "text-lg font-bold bg-gradient-to-r bg-clip-text text-transparent",
                        stat.gradient
                      )}>
                        {stat.value}
                      </div>
                      <ChangePill percent={stat.change} inverse={'inverse' in stat && stat.inverse} />
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Row 2: Cost & Performance Breakdown */}
          <div className="grid grid-cols-5 gap-2">
            {costStats.map((stat) => {
              const Icon = stat.icon;
              return (
                <Card 
                  key={stat.label} 
                  className="relative border-0 shadow-lg overflow-hidden hover:shadow-xl transition-shadow"
                >
                  <div className={cn("absolute inset-0 bg-gradient-to-br opacity-30 pointer-events-none", stat.bgGradient)} />
                  <CardContent className="p-3 relative">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-medium text-muted-foreground truncate">{stat.label}</span>
                      <div className={cn(
                        "p-1 rounded-md bg-gradient-to-br opacity-70 flex-shrink-0",
                        stat.gradient
                      )}>
                        <Icon className="h-3 w-3 text-white" strokeWidth={2.5} />
                      </div>
                    </div>
                    <div className="flex items-center gap-1 flex-wrap">
                      <div className={cn(
                        "text-lg font-bold bg-gradient-to-r bg-clip-text text-transparent",
                        stat.gradient
                      )}>
                        {stat.value}
                      </div>
                      <ChangePill percent={stat.change} inverse={'inverse' in stat && stat.inverse} />
                    </div>
                  </CardContent>
                </Card>
              );
            })}
            
            {/* Negative Margins Alert Card - Only if there are negative margins */}
            {negativeMargins && negativeMargins.count > 0 && (
              <Card className="relative border-0 shadow-lg overflow-hidden hover:shadow-xl transition-shadow border-l-2 border-l-red-500">
                <CardContent className="p-3 relative">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-medium text-red-700 dark:text-red-300">Negative Margins</span>
                    <div className="p-1 rounded-md bg-gradient-to-br from-red-500 to-orange-500 opacity-80">
                      <AlertTriangle className="h-3 w-3 text-white" strokeWidth={2.5} />
                    </div>
                  </div>
                  <div className="text-lg font-bold text-red-600 dark:text-red-400">
                    {negativeMargins.count}
                  </div>
                  <Link href="/dashboard/orders?marginFilter=negative" className="text-[10px] text-red-600 hover:text-red-800 dark:text-red-400 flex items-center gap-0.5">
                    {formatCurrency(Math.abs(negativeMargins.totalNegativeMargin))} <ExternalLink className="h-2.5 w-2.5" />
                  </Link>
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

