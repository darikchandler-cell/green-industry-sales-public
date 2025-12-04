import { Suspense } from 'react';
import { CredentialsClient } from './CredentialsClient';

export const dynamic = 'force-dynamic';

function LoadingFallback() {
  return (
    <div className="flex items-center justify-center h-64">
      <div className="text-muted-foreground">Loading credentials...</div>
    </div>
  );
}

export default function CredentialsPage() {
  return (
    <Suspense fallback={<LoadingFallback />}>
      <CredentialsClient />
    </Suspense>
  );
}

