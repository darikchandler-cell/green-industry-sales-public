// Force dynamic rendering
export const dynamic = 'force-dynamic';

import { CustomerDetailClient } from './CustomerDetailClient';

export default function CustomerDetailPage({ params }: { params: { id: string } }) {
  return <CustomerDetailClient customerId={parseInt(params.id)} />;
}
