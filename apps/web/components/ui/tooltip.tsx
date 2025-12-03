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
      className="relative inline-block w-full"
      onMouseEnter={() => setIsVisible(true)}
      onMouseLeave={() => setIsVisible(false)}
    >
      {children}
      {isVisible && (
        <div
          className={cn(
            'absolute z-50 font-medium text-popover-foreground bg-popover border border-border rounded-md shadow-lg whitespace-nowrap pointer-events-none',
            side === 'right' && 'left-full ml-1 top-0',
            side === 'left' && 'right-full mr-1 top-0',
            side === 'top' && 'bottom-full mb-1 left-1/2 -translate-x-1/2',
            side === 'bottom' && 'top-full mt-1 left-1/2 -translate-x-1/2',
            className
          )}
        >
          {content}
          {/* Arrow - only show when side is right or left, positioned at vertical center */}
          {(side === 'right' || side === 'left') && (
            <div
              className={cn(
                'absolute w-0 h-0 border-4 border-transparent',
                side === 'right' && 'right-full top-1/2 -translate-y-1/2 border-r-popover',
                side === 'left' && 'left-full top-1/2 -translate-y-1/2 border-l-popover'
              )}
            />
          )}
        </div>
      )}
    </div>
  );
}

