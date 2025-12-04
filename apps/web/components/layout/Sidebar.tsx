'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { Tooltip } from '@/components/ui/tooltip';
import {
  LayoutDashboard,
  ShoppingCart,
  CreditCard,
  Users,
  BarChart3,
  FileText,
  MessageSquare,
  Settings,
  Menu,
  X,
  Key,
  Activity,
  ChevronLeft,
  ChevronRight,
  Info,
  UserCircle,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { useSidebar } from './SidebarContext';

const navigation = [
  { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { name: 'Orders', href: '/dashboard/orders', icon: ShoppingCart },
  { name: 'Custom Orders', href: '/dashboard/custom-orders', icon: CreditCard },
  { name: 'Customers', href: '/dashboard/customers', icon: Users },
  { name: 'Analytics', href: '/dashboard/analytics', icon: BarChart3 },
  { name: 'Reports', href: '/dashboard/reports', icon: FileText },
  { name: 'Custom Reports', href: '/dashboard/reports/builder', icon: BarChart3 },
  { name: 'Logs', href: '/dashboard/logs', icon: Activity },
  { name: 'AI Chat', href: '/dashboard/ai-chat', icon: MessageSquare },
  { name: 'SKU Aliases', href: '/dashboard/sku-aliases', icon: FileText },
  { name: 'Account', href: '/dashboard/settings', icon: UserCircle },
  { name: 'Settings', href: '/dashboard/credentials', icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { isCollapsed, toggleCollapse } = useSidebar();

  return (
    <>
      {/* Mobile menu button */}
      <div className="lg:hidden fixed top-4 left-4 z-50 w-10 h-10">
        <button
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="w-full h-full p-2 rounded-md bg-card border border-border shadow-md hover:bg-muted transition-colors z-50 flex items-center justify-center"
          aria-label="Toggle menu"
        >
          {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile sidebar */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-40 bg-black/50" onClick={() => setMobileMenuOpen(false)}>
          <div className="fixed inset-y-0 left-0 w-64 bg-card border-r border-border shadow-lg flex flex-col" onClick={(e) => e.stopPropagation()}>
            <nav className="mt-16 px-4 py-6 space-y-2 flex-1 overflow-y-auto">
              {navigation.map((item) => {
                const Icon = item.icon;
                const isActive = pathname === item.href;
                return (
                  <Link
                    key={item.name}
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      'flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all',
                      isActive
                        ? 'bg-gradient-to-r from-primary to-secondary text-primary-foreground shadow-md'
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                    )}
                  >
                    <Icon className="h-5 w-5" />
                    {item.name}
                  </Link>
                );
              })}
            </nav>
            {/* Footer with version */}
            <div className="px-4 py-4 border-t border-border">
              <p className="text-xs text-muted-foreground text-center">
                v{process.env.NEXT_PUBLIC_GIT_VERSION || 'dev'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Desktop sidebar */}
      <aside
        className={cn(
          'hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 lg:border-r lg:border-border lg:bg-card transition-all duration-300',
          isCollapsed ? 'lg:w-16' : 'lg:w-64'
        )}
      >
        {/* Logo Section */}
        <div className="flex items-center justify-start h-16 border-b border-border relative">
          <Link
            href="/dashboard"
            className={cn(
              'flex items-center gap-3 hover:opacity-80 transition-opacity w-full',
              isCollapsed ? 'justify-center px-2' : 'px-8'
            )}
          >
            <Image
              src="/logo.svg"
              alt="Revnitic Light Logo"
              width={32}
              height={32}
              className="flex-shrink-0"
              priority
            />
            {!isCollapsed && (
              <span className="text-lg font-bold bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent whitespace-nowrap">
                Revnitic Light
              </span>
            )}
          </Link>
        </div>
        {/* Collapse/Expand Button - positioned on the border */}
        <button
          onClick={toggleCollapse}
          className={cn(
            'absolute right-[-12px] top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-card border border-border shadow-md hover:bg-muted transition-colors flex items-center justify-center z-10 hidden lg:flex',
            isCollapsed ? 'rotate-180' : ''
          )}
          aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          <ChevronLeft className="h-4 w-4 text-muted-foreground" />
        </button>
        <div className="flex flex-col flex-grow overflow-y-auto">
          <nav className={cn('flex-1 py-6 space-y-2', isCollapsed ? 'px-2' : 'px-4')}>
            {navigation.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;
              const linkContent = (
                <Link
                  href={item.href}
                  className={cn(
                    'flex items-center gap-3 text-sm font-medium transition-all w-full',
                    // When collapsed: fully rounded normally, only left rounded when hovered (tooltip visible)
                    isCollapsed 
                      ? 'rounded-lg group-hover:rounded-l-lg group-hover:rounded-r-none group-[.tooltip-visible]:rounded-l-lg group-[.tooltip-visible]:rounded-r-none justify-center px-2 py-3' 
                      : 'rounded-lg justify-start px-4 py-3',
                    isActive
                      ? 'bg-gradient-to-r from-primary to-secondary text-primary-foreground shadow-md'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground group-[.tooltip-visible]:bg-muted group-[.tooltip-visible]:text-foreground'
                  )}
                >
                  <Icon className={cn('h-5 w-5 flex-shrink-0', isCollapsed && 'mx-auto')} />
                  {!isCollapsed && <span>{item.name}</span>}
                </Link>
              );

              // Tooltip content - full button that matches the link styling exactly, connected seamlessly (no icon, just text)
              const tooltipContent = (
                <div className={cn(
                  'flex items-center gap-3 text-sm font-medium transition-all h-full',
                  // Remove left border radius to connect seamlessly with button
                  'rounded-r-lg rounded-l-none',
                  isActive
                    ? 'bg-gradient-to-r from-primary to-secondary text-primary-foreground shadow-md px-4 py-3'
                    : 'bg-muted text-foreground px-4 py-3 group-hover/link:bg-muted'
                )}>
                  <span>{item.name}</span>
                </div>
              );

              // Only show tooltip when sidebar is collapsed
              if (isCollapsed) {
                return (
                  <div key={item.name} className="group relative">
                    <Tooltip content={tooltipContent} side="right">
                      {linkContent}
                    </Tooltip>
                  </div>
                );
              }

              return <div key={item.name}>{linkContent}</div>;
            })}
          </nav>
        </div>
        {/* Footer with version */}
        <div className={cn('px-4 py-4 border-t border-border', isCollapsed && 'px-2')}>
          {isCollapsed ? (
            <button
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                const version = process.env.NEXT_PUBLIC_GIT_VERSION || 'dev';
                console.log('Version button clicked:', version);
                toast.success(`Version: ${version}`, {
                  duration: 3000,
                });
              }}
              className="w-full flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors cursor-pointer py-1"
              aria-label="Show version"
              type="button"
            >
              <Info className="h-5 w-5" />
            </button>
          ) : (
            <p className="text-xs text-muted-foreground text-center">
              v{process.env.NEXT_PUBLIC_GIT_VERSION || 'dev'}
            </p>
          )}
        </div>
      </aside>
    </>
  );
}

