'use client';

import { useState } from 'react';
import { MessageSquare, X } from 'lucide-react';
import { AiChatSidebar } from './AiChatSidebar';
import { cn } from '@/lib/utils';

export function FloatingAiChat() {
  const [isOpen, setIsOpen] = useState(false);

  const toggleSidebar = () => {
    setIsOpen(!isOpen);
  };

  const closeSidebar = () => {
    setIsOpen(false);
  };

  return (
    <>
      {/* Floating Button */}
      <button
        onClick={toggleSidebar}
        className={cn(
          'fixed bottom-6 right-6 z-40',
          'w-14 h-14 rounded-full',
          'bg-gradient-to-r from-primary to-secondary',
          'text-primary-foreground',
          'shadow-lg hover:shadow-xl',
          'flex items-center justify-center',
          'transition-all duration-300',
          'hover:scale-110 active:scale-95',
          'focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
          isOpen && 'opacity-0 pointer-events-none'
        )}
        aria-label="Open AI Chat"
      >
        {isOpen ? (
          <X className="h-6 w-6" />
        ) : (
          <MessageSquare className="h-6 w-6" />
        )}
      </button>

      {/* Sidebar */}
      <AiChatSidebar isOpen={isOpen} onClose={closeSidebar} />
    </>
  );
}

