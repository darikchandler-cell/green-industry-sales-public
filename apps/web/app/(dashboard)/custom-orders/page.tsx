// Force dynamic rendering for this route
export const dynamic = 'force-dynamic';

import { CustomOrdersClient } from './CustomOrdersClient';

export default function CustomOrdersPage() {
  return <CustomOrdersClient />;
}

