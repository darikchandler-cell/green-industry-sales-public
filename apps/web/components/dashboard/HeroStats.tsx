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
      "inline-flex items-center gap-0.5 px-2 py-0.5 rounded text-xs font-semibold transition-all animate-in fade-in slide-in-from-right-2 duration-300",
      isPositive 
        ? "bg-email-accent/10 text-email-accent" 
        : "bg-red-100 text-red-700"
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
      color: 'text-email-text-dark',
    },
    { 
      label: 'Net Profit', 
      value: formatCurrency(animatedNetProfit), 
      subValue: netProfitPercent !== undefined ? `${netProfitPercent.toFixed(1)}% margin` : undefined,
      change: yoyTrends?.netProfit,
      delta: profitDelta,
      icon: TrendingUp,
      color: 'text-email-accent',
      highlight: netProfit !== undefined && netProfit > 0,
    },
    { 
      label: 'Total Orders', 
      value: formatNumber(animatedOrders), 
      change: yoyTrends?.orders,
      delta: ordersDelta,
      icon: ShoppingCart,
      color: 'text-email-text-dark',
    },
    { 
      label: 'Avg Order Value', 
      value: formatCurrency(animatedAOV), 
      change: yoyTrends?.avgOrderValue,
      icon: Receipt,
      color: 'text-email-text-dark',
    },
  ];

  // Secondary stats - shown when expanded
  const secondaryStats = [
    { 
      label: 'Gross Profit', 
      value: formatCurrency(animatedGrossProfit),
      change: yoyTrends?.profit,
      icon: TrendingUp,
      color: 'text-email-text-dark',
    },
    { 
      label: 'Units Sold', 
      value: formatNumber(animatedUnits),
      change: yoyTrends?.unitsSold,
      icon: Package,
      color: 'text-email-text-dark',
    },
    { 
      label: 'Margin %', 
      value: marginPercent !== undefined ? formatPercent(marginPercent) : '—',
      change: yoyTrends?.marginPercent,
      icon: Percent,
      color: 'text-email-text-dark',
    },
    { 
      label: 'Customers', 
      value: formatNumber(animatedCustomers),
      change: yoyTrends?.customerCount,
      icon: Users,
      color: 'text-email-text-dark',
    },
    { 
      label: 'Return Rate', 
      value: returnRate !== undefined ? formatPercent(returnRate) : '—',
      icon: ArrowUpDown,
      color: 'text-email-text-dark',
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
      color: 'text-email-text-dark',
      inverse: true,
    },
    { 
      label: 'Shipping', 
      value: shippingProfit !== undefined ? formatCurrency(shippingProfit) : '—',
      change: yoyTrends?.shippingProfit,
      icon: Truck,
      color: 'text-email-text-dark',
    },
    { 
      label: 'Ad Spend', 
      value: adSpend !== undefined ? formatCurrency(adSpend) : '—',
      change: yoyTrends?.adSpend,
      icon: Megaphone,
      color: 'text-email-text-dark',
    },
    { 
      label: 'Fees', 
      value: platformFees !== undefined ? formatCurrency(platformFees) : '—',
      change: yoyTrends?.platformFees,
      icon: Building,
      color: 'text-email-text-dark',
      inverse: true,
    },
    { 
      label: 'ROAS', 
      value: roas !== undefined && adSpend && adSpend > 0 ? `${roas.toFixed(2)}x` : 'N/A',
      change: yoyTrends?.roas,
      icon: BarChart3,
      color: 'text-email-text-dark',
    },
  ];

  if (loading && revenue === undefined) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i} className="relative border border-email-border bg-white overflow-hidden">
              <CardContent className="p-5">
                <div className="h-4 w-24 bg-email-bg-light rounded animate-pulse mb-3" />
                <div className="h-8 w-32 bg-email-bg-light rounded animate-pulse" />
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
                "relative border border-email-border bg-white overflow-hidden transition-all duration-300 hover:border-email-accent",
                stat.highlight && "border-email-accent"
              )}
              style={{ animationDelay: `${idx * 50}ms` }}
            >
              <CardContent className="p-5 relative">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-email-text-medium uppercase tracking-wide">{stat.label}</span>
                  <div className="flex items-center gap-2">
                    <ChangePill percent={stat.change} />
                    <div className="p-1.5 rounded bg-email-accent opacity-90">
                      <Icon className="h-3.5 w-3.5 text-white" strokeWidth={2.5} />
                    </div>
                  </div>
                </div>
                <div className={cn(
                  "text-3xl font-bold tracking-tight",
                  stat.color || 'text-email-text-dark'
                )}>
                  {stat.value}
                </div>
                {stat.subValue && (
                  <p className="text-sm text-email-text-medium mt-1">
                    {stat.subValue}
                  </p>
                )}
                {stat.delta !== undefined && (
                  <p className="text-xs text-email-text-medium mt-1">
                    <span className={stat.delta >= 0 ? 'text-email-accent' : 'text-red-600'}>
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
                  className="relative border border-email-border bg-white overflow-hidden hover:border-email-accent transition-colors"
                >
                  <CardContent className="p-3 relative">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-semibold text-email-text-medium uppercase tracking-wide truncate">{stat.label}</span>
                      <div className="p-1 rounded bg-email-accent opacity-90 flex-shrink-0">
                        <Icon className="h-3 w-3 text-white" strokeWidth={2.5} />
                      </div>
                    </div>
                    <div className="flex items-center gap-1 flex-wrap">
                      <div className={cn(
                        "text-lg font-bold",
                        stat.color || 'text-email-text-dark'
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
                  className="relative border border-email-border bg-white overflow-hidden hover:border-email-accent transition-colors"
                >
                  <CardContent className="p-3 relative">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10px] font-semibold text-email-text-medium uppercase tracking-wide truncate">{stat.label}</span>
                      <div className="p-1 rounded bg-email-accent opacity-90 flex-shrink-0">
                        <Icon className="h-3 w-3 text-white" strokeWidth={2.5} />
                      </div>
                    </div>
                    <div className="flex items-center gap-1 flex-wrap">
                      <div className={cn(
                        "text-lg font-bold",
                        stat.color || 'text-email-text-dark'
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
              <Card className="relative border border-red-500 bg-white overflow-hidden hover:border-red-600 transition-colors">
                <CardContent className="p-3 relative">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[10px] font-semibold text-red-700 uppercase tracking-wide">Negative Margins</span>
                    <div className="p-1 rounded bg-red-600 opacity-90">
                      <AlertTriangle className="h-3 w-3 text-white" strokeWidth={2.5} />
                    </div>
                  </div>
                  <div className="text-lg font-bold text-red-600">
                    {negativeMargins.count}
                  </div>
                  <Link href="/dashboard/orders?marginFilter=negative" className="text-[10px] text-red-600 hover:text-red-800 flex items-center gap-0.5">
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

