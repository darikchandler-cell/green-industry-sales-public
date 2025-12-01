// Force dynamic rendering for this route
export const dynamic = 'force-dynamic';

import { AnalyticsClient } from './AnalyticsClient';

export default function AnalyticsPage() {
  return <AnalyticsClient />;
}

