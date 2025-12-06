import { Suspense } from 'react';
import { CredentialsClient } from './CredentialsClient';

export const dynamic = 'force-dynamic';

import { LoadingSpinner } from '@/components/ui/loading-spinner';

function LoadingFallback() {
  return (
    <LoadingSpinner text="Loading credentials..." />
  );
}

export default function CredentialsPage() {
  return (
    <Suspense fallback={<LoadingFallback />}>
      <CredentialsClient />
    </Suspense>
  );
}

