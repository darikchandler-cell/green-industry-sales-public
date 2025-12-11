'use client';

import { useState } from 'react';
import { Copy, Check } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

interface CopyableTextProps {
  value: string | number | null | undefined;
  children: React.ReactNode;
  className?: string;
  copyRawValue?: boolean; // If true, copy the raw numeric value instead of formatted display
  mobileIconRight?: boolean; // If true, show copy icon on right side on mobile
}

export function CopyableText({ value, children, className, copyRawValue = false, mobileIconRight = false }: CopyableTextProps) {
  const [copied, setCopied] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  // Don't show copy functionality for empty/null values
  if (value === null || value === undefined || value === '' || value === '—') {
    return <span className={className}>{children}</span>;
  }

  const handleCopy = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    let textToCopy = '';
    if (copyRawValue) {
      // For raw values (like numbers), convert to string
      textToCopy = String(value);
    } else {
      // For formatted values, extract the text from children
      // If children is a string, use it directly
      if (typeof children === 'string') {
        textToCopy = children;
      } else if (typeof children === 'number') {
        textToCopy = String(children);
      } else {
        // For React nodes, try to extract text content
        // Fallback to string value
        textToCopy = String(value);
      }
    }

    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      
      // Show friendly toast notification
      const displayText = textToCopy.length > 50 
        ? `${textToCopy.substring(0, 50)}...` 
        : textToCopy;
      
      toast.success('Copied to clipboard!', {
        description: displayText,
        duration: 2000,
      });
      
      setTimeout(() => setCopied(false), 500);
    } catch (err) {
      console.error('Failed to copy text:', err);
      toast.error('Failed to copy', {
        description: 'Please try again',
        duration: 2000,
      });
    }
  };

  return (
    <span
      className={cn(
        'relative inline-flex items-center gap-1 group',
        mobileIconRight && 'flex-row-reverse lg:flex-row',
        className
      )}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <button
        onClick={handleCopy}
        className="w-4 h-4 flex-shrink-0 inline-flex items-center justify-center opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity"
        aria-label="Copy to clipboard"
        type="button"
      >
        {copied ? (
          <Check className="h-3 w-3 text-green-600 dark:text-green-400" />
        ) : (
          <Copy className="h-3 w-3 text-muted-foreground hover:text-foreground" />
        )}
      </button>
      {children}
    </span>
  );
}

