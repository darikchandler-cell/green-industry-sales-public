'use client';

import dynamic from 'next/dynamic';
import { Header } from '@/components/layout/Header';
import { FloatingAiChat } from '@/components/layout/FloatingAiChat';
import { SidebarProvider, useSidebar } from '@/components/layout/SidebarContext';
import { cn } from '@/lib/utils';

// Dynamically import Sidebar with SSR disabled to prevent hydration mismatch
// caused by browser extensions/tools adding attributes like data-cursor-ref
const Sidebar = dynamic(() => import('@/components/layout/Sidebar').then(mod => ({ default: mod.Sidebar })), {
  ssr: false,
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

