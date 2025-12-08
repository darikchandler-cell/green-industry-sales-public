// Force dynamic rendering for this route
export const dynamic = 'force-dynamic';

import { InsightsClient } from './InsightsClient';

export default function InsightsPage() {
  return <InsightsClient />;
}

