'use client';

import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  Activity,
  Users,
  TrendingUp,
  ChevronDown,
  ChevronUp,
  Gauge,
  UserPlus,
  UserCheck,
  Calculator,
  Target,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface QuickInsightsProps {
  // Only unique metrics not shown elsewhere
  businessHealthScore?: number;
  ordersPerDay?: number;
  totalExpenses?: number;
  expenseRatio?: number;
  customerAcquisitionCost?: number;
  newCustomers?: number;
  returningCustomers?: number;
  loading?: boolean;
}

export function QuickInsights({
  businessHealthScore,
  ordersPerDay,
  totalExpenses,
  expenseRatio,
  customerAcquisitionCost,
  newCustomers,
  returningCustomers,
  loading,
}: QuickInsightsProps) {
  const [expanded, setExpanded] = useState(false);

  // #region agent log
  useEffect(() => {
    console.log('[DEBUG] QuickInsights rendered - Card classes: relative border-0 shadow-lg overflow-hidden, bg-card from Card component');
  }, []);
  // #endregion

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(value);
  };

  const getHealthColor = (score: number) => {
    if (score >= 80) return 'text-emerald-600 dark:text-emerald-400';
    if (score >= 60) return 'text-amber-600 dark:text-amber-400';
    return 'text-rose-600 dark:text-rose-400';
  };

  const getHealthBadge = (score: number) => {
    if (score >= 80) return <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">Excellent</Badge>;
    if (score >= 60) return <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">Good</Badge>;
    return <Badge className="bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300">Needs Attention</Badge>;
  };

  const getHealthGradient = (score: number) => {
    if (score >= 80) return 'from-emerald-500 to-teal-500';
    if (score >= 60) return 'from-amber-500 to-orange-500';
    return 'from-rose-500 to-red-500';
  };

  // Check if we have any data to show
  const hasData = businessHealthScore !== undefined || 
                  ordersPerDay !== undefined || 
                  totalExpenses !== undefined ||
                  customerAcquisitionCost !== undefined ||
                  newCustomers !== undefined;

  if (loading && !hasData) {
    return (
      <Card className="relative border-0 shadow-lg overflow-hidden hover:shadow-xl transition-shadow">
        <div className="absolute inset-0 bg-gradient-to-br from-teal-500/5 to-emerald-500/5 opacity-30 pointer-events-none" />
        <CardContent className="p-6">
          <Skeleton className="h-24 w-full" />
        </CardContent>
      </Card>
    );
  }

  if (!hasData) return null;

  return (
    <Card className="relative border-0 shadow-lg overflow-hidden hover:shadow-xl transition-shadow">
      <div className="absolute inset-0 bg-gradient-to-br from-cyan-500/5 to-blue-500/5 opacity-30 pointer-events-none" />
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Activity className="h-5 w-5 text-primary" />
            Quick Insights
          </CardTitle>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setExpanded(!expanded)}
            className="text-muted-foreground hover:text-foreground h-8 px-2"
          >
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </Button>
        </div>
      </CardHeader>
      
      <CardContent className="pt-0">
        {/* Always visible: Health Score + Key Stats */}
        <div className="flex flex-wrap items-center gap-4">
          {/* Health Score - Prominent */}
          {businessHealthScore !== undefined && (
            <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/50">
              <div className={cn(
                "p-2 rounded-full bg-gradient-to-br",
                getHealthGradient(businessHealthScore)
              )}>
                <Gauge className="h-4 w-4 text-white" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className={cn("text-2xl font-bold", getHealthColor(businessHealthScore))}>
                    {businessHealthScore.toFixed(0)}
                  </span>
                  <span className="text-sm text-muted-foreground">/100</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">Health Score</span>
                  {getHealthBadge(businessHealthScore)}
                </div>
              </div>
            </div>
          )}

          {/* Orders per Day */}
          {ordersPerDay !== undefined && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-muted/50">
              <TrendingUp className="h-4 w-4 text-emerald-500" />
              <div>
                <div className="text-lg font-bold">{ordersPerDay.toFixed(1)}</div>
                <div className="text-xs text-muted-foreground">Orders/Day</div>
              </div>
            </div>
          )}

          {/* Expense Ratio */}
          {expenseRatio !== undefined && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-muted/50">
              <Calculator className="h-4 w-4 text-orange-500" />
              <div>
                <div className="text-lg font-bold">{expenseRatio.toFixed(1)}%</div>
                <div className="text-xs text-muted-foreground">Expense Ratio</div>
              </div>
            </div>
          )}

          {/* Total Expenses - only if expanded or no other data */}
          {totalExpenses !== undefined && expanded && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-muted/50">
              <Target className="h-4 w-4 text-red-500" />
              <div>
                <div className="text-lg font-bold text-red-600">{formatCurrency(totalExpenses)}</div>
                <div className="text-xs text-muted-foreground">Total Expenses</div>
              </div>
            </div>
          )}
        </div>

        {/* Expanded: Customer Metrics */}
        {expanded && (
          <div className="mt-4 pt-4 border-t animate-in fade-in slide-in-from-top-2 duration-200">
            <div className="text-xs font-medium text-muted-foreground mb-3 flex items-center gap-1">
              <Users className="h-3 w-3" />
              Customer Metrics
            </div>
            <div className="flex flex-wrap gap-4">
              {customerAcquisitionCost !== undefined && customerAcquisitionCost > 0 && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-muted/50">
                  <Target className="h-4 w-4 text-purple-500" />
                  <div>
                    <div className="text-lg font-bold">{formatCurrency(customerAcquisitionCost)}</div>
                    <div className="text-xs text-muted-foreground">CAC</div>
                  </div>
                </div>
              )}

              {newCustomers !== undefined && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-muted/50">
                  <UserPlus className="h-4 w-4 text-green-500" />
                  <div>
                    <div className="text-lg font-bold">{newCustomers}</div>
                    <div className="text-xs text-muted-foreground">New Customers</div>
                  </div>
                </div>
              )}

              {returningCustomers !== undefined && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-muted/50">
                  <UserCheck className="h-4 w-4 text-emerald-500" />
                  <div>
                    <div className="text-lg font-bold">{returningCustomers}</div>
                    <div className="text-xs text-muted-foreground">Returning</div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

