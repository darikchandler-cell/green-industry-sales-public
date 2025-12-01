'use client';

// Force dynamic rendering for this route
export const dynamic = 'force-dynamic';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function AnalyticsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-3xl font-bold tracking-tight">Analytics</h2>
        <p className="text-muted-foreground">
          Deep dive into sales performance and trends
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Analytics Dashboard</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">
            Advanced analytics features coming soon. This will include:
          </p>
          <ul className="list-disc list-inside mt-4 space-y-2 text-muted-foreground">
            <li>SKU performance drill-down</li>
            <li>Customer analytics (LTV, frequency, top customers)</li>
            <li>Time period comparisons</li>
            <li>Geographic breakdown (by shipping state/country)</li>
            <li>Order type analysis (regular vs custom)</li>
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}

