'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { RefreshCw, Pause } from 'lucide-react';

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
        title={enabled ? 'Auto-refresh enabled' : 'Auto-refresh paused'}
      >
        {enabled ? (
          <RefreshCw className="h-4 w-4 animate-spin" />
        ) : (
          <Pause className="h-4 w-4" />
        )}
      </Button>
    </div>
  );
}

