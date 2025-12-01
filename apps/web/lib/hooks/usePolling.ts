/**
 * Polling Hook for Real-time Updates
 * Automatically refetches data at specified intervals
 */

import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';

export interface PollingOptions {
  enabled?: boolean;
  interval?: number; // milliseconds
  queryKeys: string[][]; // Array of query keys to invalidate
}

export function usePolling({ enabled = true, interval = 30000, queryKeys }: PollingOptions) {
  const queryClient = useQueryClient();
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (!enabled) {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      return;
    }

    // Initial fetch
    queryKeys.forEach((key) => {
      queryClient.invalidateQueries({ queryKey: key });
    });

    // Set up polling
    intervalRef.current = setInterval(() => {
      queryKeys.forEach((key) => {
        queryClient.invalidateQueries({ queryKey: key });
      });
    }, interval);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [enabled, interval, queryKeys, queryClient]);
}

