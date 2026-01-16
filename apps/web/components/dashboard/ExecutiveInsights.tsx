'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  TrendingUp, 
  TrendingDown, 
  DollarSign, 
  Target, 
  Users, 
  BarChart3,
  Building2,
  ShoppingBag,
  Megaphone,
  Activity,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react';

interface ExecutiveInsightsProps {
  // CEO Metrics
  revenueGrowth?: number;
  profitGrowth?: number;
  orderGrowth?: number;
  businessHealthScore?: number;
  revenuePerOrder?: number;
  
  // CFO Metrics
  netProfit?: number;
  netProfitPercent?: number;
  totalExpenses?: number;
  expenseRatio?: number;
  cashFlow?: number;
  
  // COO Metrics
  avgOrderValue?: number;
  ordersPerDay?: number;
  shippingEfficiency?: number;
  returnRate?: number;
  
  // CMO Metrics
  roas?: number;
  roi?: number;
  customerAcquisitionCost?: number;
  newCustomers?: number;
  returningCustomers?: number;
  
  loading?: boolean;
}

export function ExecutiveInsights({
  revenueGrowth,
  profitGrowth,
  orderGrowth,
  businessHealthScore,
  revenuePerOrder,
  netProfit,
  netProfitPercent,
  totalExpenses,
  expenseRatio,
  cashFlow,
  avgOrderValue,
  ordersPerDay,
  shippingEfficiency,
  returnRate,
  roas,
  roi,
  customerAcquisitionCost,
  newCustomers,
  returningCustomers,
  loading,
}: ExecutiveInsightsProps) {
  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(value);
  };

  const formatPercent = (value: number) => {
    return `${value >= 0 ? '+' : ''}${value.toFixed(1)}%`;
  };

  const getHealthColor = (score: number) => {
    if (score >= 80) return 'text-green-600';
    if (score >= 60) return 'text-yellow-600';
    return 'text-red-600';
  };

  const getHealthBadge = (score: number) => {
    if (score >= 80) return <Badge className="bg-green-100 text-green-800">Excellent</Badge>;
    if (score >= 60) return <Badge className="bg-yellow-100 text-yellow-800">Good</Badge>;
    return <Badge className="bg-red-100 text-red-800">Needs Attention</Badge>;
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* CEO Perspective */}
      <Card className="border-0 shadow-lg">
        <CardHeader>
        <CardTitle className="text-lg font-semibold flex items-center gap-2">
          <Building2 className="h-6 w-6 text-emerald-600" />
          Business Health & Growth
        </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 grid-cols-2">
            {businessHealthScore !== undefined && (
              <div className="col-span-full p-4 rounded-lg bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-950/20 dark:to-teal-950/20 border border-emerald-200 dark:border-emerald-800">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-medium text-muted-foreground">Business Health Score</span>
                  {getHealthBadge(businessHealthScore)}
                </div>
                <div className={`text-3xl font-bold ${getHealthColor(businessHealthScore)}`}>
                  {businessHealthScore.toFixed(0)}/100
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Based on revenue growth, profitability, and order volume
                </p>
              </div>
            )}
            
            <div className="col-span-full grid gap-4 grid-cols-2">
              {revenueGrowth !== undefined && (
                <div className="p-4 rounded-lg border">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-muted-foreground">Revenue Growth</span>
                    {revenueGrowth >= 0 ? (
                      <TrendingUp className="h-4 w-4 text-green-600" />
                    ) : (
                      <TrendingDown className="h-4 w-4 text-red-600" />
                    )}
                  </div>
                  <div className={`text-2xl font-bold ${revenueGrowth >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {formatPercent(revenueGrowth)}
                  </div>
                </div>
              )}
              
              {profitGrowth !== undefined && (
                <div className="p-4 rounded-lg border">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-muted-foreground">Profit Growth</span>
                    {profitGrowth >= 0 ? (
                      <TrendingUp className="h-4 w-4 text-green-600" />
                    ) : (
                      <TrendingDown className="h-4 w-4 text-red-600" />
                    )}
                  </div>
                  <div className={`text-2xl font-bold ${profitGrowth >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {formatPercent(profitGrowth)}
                  </div>
                </div>
              )}
              
              {orderGrowth !== undefined && (
                <div className="p-4 rounded-lg border">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-muted-foreground">Order Growth</span>
                    {orderGrowth >= 0 ? (
                      <ArrowUpRight className="h-4 w-4 text-green-600" />
                    ) : (
                      <ArrowDownRight className="h-4 w-4 text-red-600" />
                    )}
                  </div>
                  <div className={`text-2xl font-bold ${orderGrowth >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {formatPercent(orderGrowth)}
                  </div>
                </div>
              )}
              
              {revenuePerOrder !== undefined && (
                <div className="p-4 rounded-lg border">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-muted-foreground">Revenue per Order</span>
                    <Target className="h-4 w-4 text-emerald-600" />
                  </div>
                  <div className="text-2xl font-bold">{formatCurrency(revenuePerOrder)}</div>
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        {/* COO Perspective */}
        <Card className="border-0 shadow-lg">
          <CardHeader>
            <CardTitle className="text-lg font-semibold flex items-center gap-2">
              <Activity className="h-6 w-6 text-orange-600" />
              Operational Efficiency
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 grid-cols-2">
              {avgOrderValue !== undefined && (
                <div className="p-4 rounded-lg border">
                  <div className="text-sm font-medium text-muted-foreground mb-2">Avg Order Value</div>
                  <div className="text-2xl font-bold">{formatCurrency(avgOrderValue)}</div>
                </div>
              )}
              
              {ordersPerDay !== undefined && (
                <div className="p-4 rounded-lg border">
                  <div className="text-sm font-medium text-muted-foreground mb-2">Orders per Day</div>
                  <div className="text-2xl font-bold">{ordersPerDay.toFixed(1)}</div>
                </div>
              )}
              
              {shippingEfficiency !== undefined && (
                <div className="p-4 rounded-lg border">
                  <div className="text-sm font-medium text-muted-foreground mb-2">Shipping Efficiency</div>
                  <div className="text-2xl font-bold">{shippingEfficiency.toFixed(1)}%</div>
                  <p className="text-xs text-muted-foreground mt-1">Shipping profit margin</p>
                </div>
              )}
              
              {returnRate !== undefined && (
                <div className="p-4 rounded-lg border">
                  <div className="text-sm font-medium text-muted-foreground mb-2">Return Rate</div>
                  <div className={`text-2xl font-bold ${returnRate < 5 ? 'text-green-600' : returnRate < 10 ? 'text-yellow-600' : 'text-red-600'}`}>
                    {returnRate.toFixed(1)}%
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* CFO Perspective */}
        <Card className="border-0 shadow-lg">
          <CardHeader>
          <CardTitle className="text-lg font-semibold flex items-center gap-2">
            <DollarSign className="h-6 w-6 text-green-600" />
            Financial Performance
          </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 grid-cols-2">
              {netProfit !== undefined && (
                <div className="p-4 rounded-lg bg-gradient-to-br from-green-50 to-emerald-50 dark:from-green-950/20 dark:to-emerald-950/20 border border-green-200 dark:border-green-800">
                  <div className="text-sm font-medium text-muted-foreground mb-2">Net Profit</div>
                  <div className={`text-2xl font-bold ${netProfit >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {formatCurrency(netProfit)}
                  </div>
                  {netProfitPercent !== undefined && (
                    <div className="text-xs text-muted-foreground mt-1">
                      {netProfitPercent.toFixed(1)}% of revenue
                    </div>
                  )}
                </div>
              )}
              
              {totalExpenses !== undefined && (
                <div className="p-4 rounded-lg border">
                  <div className="text-sm font-medium text-muted-foreground mb-2">Total Expenses</div>
                  <div className="text-2xl font-bold text-red-600">{formatCurrency(totalExpenses)}</div>
                </div>
              )}
              
              {expenseRatio !== undefined && (
                <div className="p-4 rounded-lg border">
                  <div className="text-sm font-medium text-muted-foreground mb-2">Expense Ratio</div>
                  <div className="text-2xl font-bold">{expenseRatio.toFixed(1)}%</div>
                  <p className="text-xs text-muted-foreground mt-1">Expenses as % of revenue</p>
                </div>
              )}
              
              {cashFlow !== undefined && (
                <div className="p-4 rounded-lg border">
                  <div className="text-sm font-medium text-muted-foreground mb-2">Cash Flow</div>
                  <div className={`text-2xl font-bold ${cashFlow >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {formatCurrency(cashFlow)}
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* CMO Perspective */}
      <Card className="border-0 shadow-lg">
        <CardHeader>
        <CardTitle className="text-lg font-semibold flex items-center gap-2">
            <Megaphone className="h-6 w-6 text-purple-600" />
            Marketing & Customer Metrics
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 grid-cols-2">
            {roas !== undefined && roas > 0 && (
              <div className="p-4 rounded-lg bg-gradient-to-br from-purple-50 to-pink-50 dark:from-purple-950/20 dark:to-pink-950/20 border border-purple-200 dark:border-purple-800">
                <div className="text-sm font-medium text-muted-foreground mb-2">ROAS</div>
                <div className={`text-2xl font-bold ${roas >= 3 ? 'text-green-600' : roas >= 2 ? 'text-yellow-600' : 'text-red-600'}`}>
                  {roas.toFixed(2)}x
                </div>
                <p className="text-xs text-muted-foreground mt-1">Return on Ad Spend</p>
              </div>
            )}
            
            {roi !== undefined && roi !== 0 && (
              <div className="p-4 rounded-lg border">
                <div className="text-sm font-medium text-muted-foreground mb-2">ROI</div>
                <div className={`text-2xl font-bold ${roi >= 100 ? 'text-green-600' : roi >= 50 ? 'text-yellow-600' : 'text-red-600'}`}>
                  {roi.toFixed(1)}%
                </div>
                <p className="text-xs text-muted-foreground mt-1">Return on Investment</p>
              </div>
            )}
            
            {customerAcquisitionCost !== undefined && customerAcquisitionCost > 0 && (
              <div className="p-4 rounded-lg border">
                <div className="text-sm font-medium text-muted-foreground mb-2">CAC</div>
                <div className="text-2xl font-bold">{formatCurrency(customerAcquisitionCost)}</div>
                <p className="text-xs text-muted-foreground mt-1">Customer Acquisition Cost</p>
              </div>
            )}
            
            {newCustomers !== undefined && (
              <div className="p-4 rounded-lg border">
                <div className="text-sm font-medium text-muted-foreground mb-2">New Customers</div>
                <div className="text-2xl font-bold">{newCustomers}</div>
              </div>
            )}
            
            {returningCustomers !== undefined && (
              <div className="p-4 rounded-lg border">
                <div className="text-sm font-medium text-muted-foreground mb-2">Returning Customers</div>
                <div className="text-2xl font-bold">{returningCustomers}</div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

