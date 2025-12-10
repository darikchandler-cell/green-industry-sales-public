'use client';

import dynamic from 'next/dynamic';
import { Header } from '@/components/layout/Header';
import { FloatingAiChat } from '@/components/layout/FloatingAiChat';
import { SidebarProvider, useSidebar } from '@/components/layout/SidebarContext';
import { cn } from '@/lib/utils';

// Sidebar loading skeleton to prevent layout flash during dynamic import
function SidebarSkeleton() {
  return (
    <aside className="hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 lg:w-64 lg:border-r lg:border-border lg:bg-card">
      <div className="flex items-center justify-start h-16 border-b border-border px-8">
        <div className="w-8 h-8 rounded bg-muted animate-pulse" />
        <div className="ml-3 h-5 w-28 rounded bg-muted animate-pulse" />
      </div>
      <nav className="flex-1 py-6 px-4 space-y-2">
        {Array.from({ length: 11 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3">
            <div className="w-5 h-5 rounded bg-muted animate-pulse" />
            <div className="h-4 w-24 rounded bg-muted animate-pulse" />
          </div>
        ))}
      </nav>
    </aside>
  );
}

// Dynamically import Sidebar with SSR disabled to prevent hydration mismatch
// caused by browser extensions/tools adding attributes like data-cursor-ref
const Sidebar = dynamic(() => import('@/components/layout/Sidebar').then(mod => ({ default: mod.Sidebar })), {
  ssr: false,
  loading: () => <SidebarSkeleton />,
});

function DashboardContent({ children }: { children: React.ReactNode }) {
  const { isCollapsed } = useSidebar();

  return (
    <div className="min-h-screen bg-background">
      <Sidebar />
      <div className={cn('transition-all duration-300', isCollapsed ? 'lg:pl-16' : 'lg:pl-64')}>
        <Header />
        <main className="p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
      <FloatingAiChat />
    </div>
  );
}

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <SidebarProvider>
      <DashboardContent>{children}</DashboardContent>
    </SidebarProvider>
  );
}

