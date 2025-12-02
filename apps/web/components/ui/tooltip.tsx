'use client';

import { useState, ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface TooltipProps {
  content: string | ReactNode;
  children: ReactNode;
  side?: 'top' | 'bottom' | 'left' | 'right';
  className?: string;
}

export function Tooltip({ content, children, side = 'right', className }: TooltipProps) {
  const [isVisible, setIsVisible] = useState(false);

  return (
    <div
      className="relative inline-block"
      onMouseEnter={() => setIsVisible(true)}
      onMouseLeave={() => setIsVisible(false)}
    >
      {children}
      {isVisible && (
        <div
          className={cn(
            'absolute z-50 px-2 py-1.5 text-xs font-medium text-popover-foreground bg-popover border border-border rounded-md shadow-lg whitespace-nowrap pointer-events-none',
            side === 'right' && 'left-full ml-2 top-1/2 -translate-y-1/2',
            side === 'left' && 'right-full mr-2 top-1/2 -translate-y-1/2',
            side === 'top' && 'bottom-full mb-2 left-1/2 -translate-x-1/2',
            side === 'bottom' && 'top-full mt-2 left-1/2 -translate-x-1/2',
            className
          )}
        >
          {content}
          {/* Arrow */}
          <div
            className={cn(
              'absolute w-0 h-0 border-4 border-transparent',
              side === 'right' && 'right-full top-1/2 -translate-y-1/2 border-r-popover border-r-border',
              side === 'left' && 'left-full top-1/2 -translate-y-1/2 border-l-popover border-l-border',
              side === 'top' && 'bottom-full left-1/2 -translate-x-1/2 border-t-popover border-t-border',
              side === 'bottom' && 'top-full left-1/2 -translate-x-1/2 border-b-popover border-b-border'
            )}
          />
        </div>
      )}
    </div>
  );
}

