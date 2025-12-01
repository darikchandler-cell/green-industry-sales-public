'use client';

import { signOut } from 'next-auth/react';
import { LogOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import { GlobalSearch } from '@/components/dashboard/GlobalSearch';
import { useSession } from 'next-auth/react';

export function Header() {
  const { data: session } = useSession();

  return (
    <header className="sticky top-0 z-40 bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80 border-b border-border">
      <div className="flex h-16 items-center justify-between pl-20 pr-4 sm:pl-6 sm:pr-6 lg:pl-64 lg:pr-8">
        <h1 className="text-xl font-bold bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent ml-2 lg:ml-0">
          Revenitic Light
        </h1>
        <div className="flex items-center gap-3">
          <div className="hidden md:block">
            <GlobalSearch />
          </div>
          <span className="text-sm text-muted-foreground hidden sm:inline">
            {session?.user?.email || 'Admin'}
          </span>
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

