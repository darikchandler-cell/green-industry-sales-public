'use client';

import { signOut } from 'next-auth/react';
import { LogOut, ChevronLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { GlobalSearch } from '@/components/dashboard/GlobalSearch';
import { useSession } from 'next-auth/react';
import { useSidebar } from './SidebarContext';
import { cn } from '@/lib/utils';

export function Header() {
  const { data: session } = useSession();
  const { isCollapsed, toggleCollapse } = useSidebar();

  return (
    <header className="sticky top-0 z-40 bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80 border-b border-border">
      <div
        className={cn(
          'flex h-16 items-center pr-4 sm:pl-6 sm:pr-6 transition-all duration-300',
          isCollapsed ? 'lg:pl-20' : 'lg:pl-64',
          'lg:pr-8'
        )}
      >
        {/* Collapse/Expand Button - Desktop only */}
        <button
          onClick={toggleCollapse}
          className={cn(
            'hidden lg:flex absolute left-4 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-card border border-border shadow-md hover:bg-accent transition-colors items-center justify-center z-10',
            isCollapsed ? 'rotate-180' : ''
          )}
          aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          <ChevronLeft className="h-4 w-4 text-muted-foreground" />
        </button>
        <h1 className="text-xl font-bold bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent ml-0 lg:ml-0 whitespace-nowrap lg:hidden">
          Revnitic Light
        </h1>
        <div className="absolute left-1/2 transform -translate-x-1/2 hidden md:block">
          <GlobalSearch />
        </div>
        <div className="flex items-center gap-3 ml-auto">
          <ThemeToggle />
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => signOut({ callbackUrl: '/login' })}
          >
            <LogOut className="h-4 w-4 mr-2" />
            <span className="hidden sm:inline">Sign Out</span>
          </Button>
        </div>
      </div>
    </header>
  );
}

