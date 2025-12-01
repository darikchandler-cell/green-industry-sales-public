// Force dynamic rendering
export const dynamic = 'force-dynamic';

import { SkuDetailClient } from './SkuDetailClient';

export default function SkuDetailPage({ params }: { params: { sku: string } }) {
  return <SkuDetailClient sku={decodeURIComponent(params.sku)} />;
}

