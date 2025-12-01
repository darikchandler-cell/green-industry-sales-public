// Force dynamic rendering
export const dynamic = 'force-dynamic';

import { StoreDetailClient } from './StoreDetailClient';

export default function StoreDetailPage({ params }: { params: { id: string } }) {
  return <StoreDetailClient storeId={parseInt(params.id)} />;
}

