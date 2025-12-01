// Force dynamic rendering
export const dynamic = 'force-dynamic';

import { OrderDetailClient } from './OrderDetailClient';

export default function OrderDetailPage({ params }: { params: { id: string } }) {
  return <OrderDetailClient orderId={parseInt(params.id)} />;
}

