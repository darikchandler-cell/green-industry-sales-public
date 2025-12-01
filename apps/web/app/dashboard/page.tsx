// Force dynamic rendering for this route
export const dynamic = 'force-dynamic';

import { DashboardClient } from './DashboardClient';

export default function DashboardPage() {
  return <DashboardClient />;
}
