'use client';

import { useEffect } from 'react';
import { X, Sparkles } from 'lucide-react';
import { AiChatClient } from '@/app/dashboard/ai-chat/AiChatClient';
import { cn } from '@/lib/utils';

interface AiChatSidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AiChatSidebar({ isOpen, onClose }: AiChatSidebarProps) {
  // Prevent body scroll when sidebar is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  // Handle escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose]);

  return (
    <>
      {/* Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-background/80 backdrop-blur-sm z-40 transition-opacity duration-300"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <div
        data-sidebar
        className={cn(
          'fixed top-0 right-0 h-full z-50',
          'bg-card border-l border-border',
          'shadow-2xl',
          'transition-transform duration-300 ease-in-out',
          'flex flex-col',
          isOpen ? 'translate-x-0' : 'translate-x-full',
          'w-full sm:w-[480px]'
        )}
      >
        {/* Header - matches main sidebar styling */}
        <div className="flex items-center justify-between h-16 px-4 border-b border-border shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-md bg-gradient-to-r from-primary to-secondary flex items-center justify-center shadow-md">
              <Sparkles className="h-5 w-5 text-primary-foreground" />
            </div>
            <div className="flex flex-col">
              <h2 className="text-base font-semibold bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">
                AI Assistant
              </h2>
              <span className="text-xs text-muted-foreground">Ask about your data</span>
            </div>
          </div>
          <button
            onClick={onClose}
            className={cn(
              'w-8 h-8 rounded-md',
              'bg-muted hover:bg-muted/80',
              'text-muted-foreground hover:text-foreground',
              'flex items-center justify-center',
              'transition-colors',
              'focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2'
            )}
            aria-label="Close AI Chat"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Chat Content */}
        <div className="flex-1 overflow-hidden p-0 scrollbar-thin scrollbar-track-transparent scrollbar-thumb-border hover:scrollbar-thumb-muted-foreground/50">
          <AiChatClient compact={true} />
        </div>
      </div>
    </>
  );
}

