// Force dynamic rendering for this route
export const dynamic = 'force-dynamic';

import { CustomerDetailClient } from './CustomerDetailClient';

export default function CustomerDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return <CustomerDetailClient params={params} />;
}

