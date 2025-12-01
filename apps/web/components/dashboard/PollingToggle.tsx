'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { RefreshCw, Pause } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

interface PollingToggleProps {
  enabled: boolean;
  onToggle: (enabled: boolean) => void;
  interval?: number; // in seconds
}

export function PollingToggle({ enabled, onToggle, interval = 30 }: PollingToggleProps) {
  return (
    <div className="flex items-center gap-2">
      <Button
        variant={enabled ? 'default' : 'outline'}
        size="sm"
        onClick={() => onToggle(!enabled)}
        className="gap-2"
      >
        {enabled ? (
          <>
            <RefreshCw className="h-4 w-4 animate-spin" />
            Auto-refresh
          </>
        ) : (
          <>
            <Pause className="h-4 w-4" />
            Paused
          </>
        )}
      </Button>
      {enabled && (
        <Badge variant="secondary" className="text-xs">
          Every {interval}s
        </Badge>
      )}
    </div>
  );
}

