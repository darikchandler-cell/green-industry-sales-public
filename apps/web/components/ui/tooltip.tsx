'use client';

import { useState, useRef, useEffect, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/utils';

interface TooltipProps {
  content: string | ReactNode;
  children: ReactNode;
  side?: 'top' | 'bottom' | 'left' | 'right';
  className?: string;
}

export function Tooltip({ content, children, side = 'right', className }: TooltipProps) {
  const [isVisible, setIsVisible] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0, height: 0 });
  const triggerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isVisible && triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      if (side === 'right') {
        setPosition({
          top: rect.top,
          left: rect.right, // Start exactly at button's right edge
          height: rect.height,
        });
      } else if (side === 'left') {
        setPosition({
          top: rect.top,
          left: rect.left,
          height: rect.height,
        });
      } else {
        setPosition({
          top: rect.top,
          left: rect.left,
          height: rect.height,
        });
      }
    }
  }, [isVisible, side]);

  return (
    <>
      <div
        ref={triggerRef}
        className={cn(
          'relative inline-block w-full group',
          isVisible && 'tooltip-visible'
        )}
        onMouseEnter={() => setIsVisible(true)}
        onMouseLeave={() => setIsVisible(false)}
      >
        {children}
      </div>
      {isVisible && typeof window !== 'undefined' && createPortal(
        <div
          className={cn(
            'fixed z-[9999] font-medium shadow-lg whitespace-nowrap pointer-events-auto',
            className
          )}
          style={{
            top: `${position.top}px`,
            left: side === 'right' ? `${position.left}px` : undefined,
            right: side === 'left' ? `${window.innerWidth - position.left}px` : undefined,
            height: `${position.height}px`,
            marginLeft: side === 'right' ? '0' : undefined,
            marginRight: side === 'left' ? '0' : undefined,
          }}
          onMouseEnter={() => setIsVisible(true)}
          onMouseLeave={() => setIsVisible(false)}
        >
          {content}
        </div>,
        document.body
      )}
    </>
  );
}

