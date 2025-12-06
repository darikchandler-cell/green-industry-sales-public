'use client';

import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ArrowLeft, TrendingUp, Package, DollarSign } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import type { APIResponse } from '@/lib/types';
import { CopyableText } from '@/components/ui/copyable-text';

interface SkuDetail {
  sku: string;
  title: string | null;
  category: string | null;
  totalRevenue: number;
  totalUnits: number;
  totalOrders: number;
  firstSale: Date | null;
  lastSale: Date | null;
  currentCogs: number | null;
  currentListPrice: number | null;
  avgPrice: number;
  grossProfit: number;
  marginPercent: number;
}

interface PriceHistory {
  sku: string;
  title: string | null;
  effectiveFrom: Date;
  effectiveTo: Date | null;
  cogs: number | null;
  listPrice: number | null;
  source: string | null;
  createdAt: Date;
}

interface DailySales {
  day: string;
  sku: string;
  unitsSold: number;
  revenue: number;
  cogs: number;
  grossProfit: number;
  marginPercent: number;
}

async function fetchSkuDetail(sku: string): Promise<SkuDetail> {
  const response = await fetch(`/api/metrics/catalog?limit=1000`);
  const result: APIResponse<{ catalog: SkuDetail[] }> = await response.json();
  if (!result.success || !result.data) {
    throw new Error(result.error || 'Failed to fetch SKU detail');
  }
  const skuData = result.data.catalog.find(s => s.sku === sku);
  if (!skuData) {
    throw new Error('SKU not found');
  }
  return skuData;
}

async function fetchPriceHistory(sku: string): Promise<PriceHistory[]> {
  const response = await fetch(`/api/metrics/price-history?sku=${encodeURIComponent(sku)}`);
  const result: APIResponse<PriceHistory[]> = await response.json();
  if (!result.success || !result.data) {
    return [];
  }
  return result.data;
}

async function fetchDailySales(sku: string): Promise<DailySales[]> {
  const today = new Date();
  const fromDate = new Date(today.getTime() - 90 * 24 * 60 * 60 * 1000);
  const response = await fetch(
    `/api/metrics/daily-sales?from=${fromDate.toISOString().split('T')[0]}&to=${today.toISOString().split('T')[0]}&sku=${encodeURIComponent(sku)}`
  );
  const result: APIResponse<{ daily: DailySales[] }> = await response.json();
  if (!result.success || !result.data) {
    return [];
  }
  return result.data.daily;
}

const formatCurrency = (value: number | null) => {
  if (value === null) return '—';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(value);
};

export function SkuDetailClient({ sku }: { sku: string }) {
  const { data: skuDetail, isLoading: detailLoading } = useQuery({
    queryKey: ['skuDetail', sku],
    queryFn: () => fetchSkuDetail(sku),
  });

  const { data: priceHistory, isLoading: historyLoading } = useQuery({
    queryKey: ['priceHistory', sku],
    queryFn: () => fetchPriceHistory(sku),
  });

  const { data: dailySales, isLoading: salesLoading } = useQuery({
    queryKey: ['dailySales', sku],
    queryFn: () => fetchDailySales(sku),
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Link href="/dashboard/analytics">
          <Button variant="ghost" size="sm">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Analytics
          </Button>
        </Link>
        <div>
          <h2 className="text-[24px] font-bold tracking-tight bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
            SKU: <CopyableText value={sku}>{sku}</CopyableText>
          </h2>
          {skuDetail && (
            <p className="text-muted-foreground mt-1">
              <CopyableText value={skuDetail.title || null}>
                {skuDetail.title || 'No title'}
              </CopyableText>
            </p>
          )}
        </div>
      </div>

      {detailLoading ? (
        <Skeleton className="h-32 w-full" />
      ) : skuDetail ? (
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <DollarSign className="h-4 w-4" />
                Total Revenue
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">
                <CopyableText value={skuDetail.totalRevenue} copyRawValue>
                  {formatCurrency(skuDetail.totalRevenue)}
                </CopyableText>
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                {skuDetail.totalOrders} orders
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <Package className="h-4 w-4" />
                Units Sold
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{skuDetail.totalUnits.toLocaleString()}</div>
              <div className="text-xs text-muted-foreground mt-1">
                Avg: <CopyableText value={skuDetail.avgPrice} copyRawValue>
                  {formatCurrency(skuDetail.avgPrice)}
                </CopyableText>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                <TrendingUp className="h-4 w-4" />
                Gross Profit
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-emerald-600">
                <CopyableText value={skuDetail.grossProfit} copyRawValue>
                  {formatCurrency(skuDetail.grossProfit)}
                </CopyableText>
              </div>
              <div className="text-xs text-muted-foreground mt-1">
                {skuDetail.marginPercent.toFixed(1)}% margin
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">Current Pricing</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-1">
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">List Price:</span>
                  <span className="font-semibold">
                    <CopyableText value={skuDetail.currentListPrice} copyRawValue>
                      {formatCurrency(skuDetail.currentListPrice)}
                    </CopyableText>
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-muted-foreground">COGS:</span>
                  <span className="font-semibold text-red-600">
                    <CopyableText value={skuDetail.currentCogs} copyRawValue>
                      {formatCurrency(skuDetail.currentCogs)}
                    </CopyableText>
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Price History</CardTitle>
          </CardHeader>
          <CardContent>
            {historyLoading ? (
              <Skeleton className="h-32 w-full" />
            ) : priceHistory && priceHistory.length > 0 ? (
              <div className="space-y-2">
                {priceHistory.map((price, index) => (
                  <div key={index} className="flex justify-between items-center p-2 rounded border text-sm">
                    <div>
                      <div className="font-medium">
                        {new Date(price.effectiveFrom).toLocaleDateString()}
                        {price.effectiveTo && (
                          <span className="text-muted-foreground">
                            {' '}- {new Date(price.effectiveTo).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                      {price.source && (
                        <div className="text-xs text-muted-foreground">Source: {price.source}</div>
                      )}
                    </div>
                    <div className="text-right">
                      <div className="font-semibold">
                        <CopyableText value={price.listPrice} copyRawValue>
                          {formatCurrency(price.listPrice)}
                        </CopyableText>
                      </div>
                      <div className="text-xs text-red-600">
                        COGS: <CopyableText value={price.cogs} copyRawValue>
                          {formatCurrency(price.cogs)}
                        </CopyableText>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-center py-8">No price history available</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent Sales (Last 90 Days)</CardTitle>
          </CardHeader>
          <CardContent>
            {salesLoading ? (
              <Skeleton className="h-32 w-full" />
            ) : dailySales && dailySales.length > 0 ? (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {dailySales.slice(0, 30).map((sale, index) => (
                  <div key={index} className="flex justify-between items-center p-2 rounded border text-sm">
                    <div>
                      <div className="font-medium">{new Date(sale.day).toLocaleDateString()}</div>
                      <div className="text-xs text-muted-foreground">{sale.unitsSold} units</div>
                    </div>
                    <div className="text-right">
                      <div className="font-semibold">
                        <CopyableText value={sale.revenue} copyRawValue>
                          {formatCurrency(sale.revenue)}
                        </CopyableText>
                      </div>
                      <div className="text-xs text-emerald-600">
                        Profit: <CopyableText value={sale.grossProfit} copyRawValue>
                          {formatCurrency(sale.grossProfit)}
                        </CopyableText>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-center py-8">No recent sales data</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

