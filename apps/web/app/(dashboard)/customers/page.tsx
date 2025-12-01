// Force dynamic rendering for this route
export const dynamic = 'force-dynamic';

import { CustomersClient } from './CustomersClient';

export default function CustomersPage() {
  return <CustomersClient />;
}

