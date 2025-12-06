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
  const savedQueryKeys = useRef(queryKeys);

  // Update saved keys on each render
  useEffect(() => {
    savedQueryKeys.current = queryKeys;
  }, [queryKeys]);

  useEffect(() => {
    if (!enabled) {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      return;
    }

    // Set up polling
    intervalRef.current = setInterval(() => {
      savedQueryKeys.current.forEach((key) => {
        queryClient.invalidateQueries({ queryKey: key });
      });
    }, interval);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [enabled, interval, queryClient]);
}

