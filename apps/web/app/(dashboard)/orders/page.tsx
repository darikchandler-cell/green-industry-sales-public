// Force dynamic rendering for this route
export const dynamic = 'force-dynamic';

import { OrdersClient } from './OrdersClient';

export default function OrdersPage() {
  return <OrdersClient />;
}

