'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SessionProvider } from 'next-auth/react';
import { useState } from 'react';
import { ScrollToTop } from './ScrollToTop';

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: process.env.NODE_ENV === 'development' 
          ? 5 * 60 * 1000 // 5 minutes in development for better performance
          : 60 * 1000, // 1 minute in production
        gcTime: 10 * 60 * 1000, // Keep in cache for 10 minutes (React Query v5 renamed cacheTime to gcTime)
        refetchOnWindowFocus: false,
        refetchOnMount: false, // Don't refetch on mount if data is fresh
        retry: (failureCount, error) => {
          // Don't retry on 4xx errors (client errors)
          if (error && typeof error === 'object' && 'status' in error) {
            const status = (error as { status: number }).status;
            if (status >= 400 && status < 500) {
              return false;
            }
          }
          // Retry up to 2 times for other errors
          return failureCount < 2;
        },
        retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),
      },
    },
  }));

  return (
    <SessionProvider>
      <QueryClientProvider client={queryClient}>
        <ScrollToTop />
        {children}
      </QueryClientProvider>
    </SessionProvider>
  );
}

