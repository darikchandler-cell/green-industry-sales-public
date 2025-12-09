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
  DollarSign,
  LineChart,
  PenTool,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { useSidebar } from './SidebarContext';
import { ThemeToggle } from '@/components/ui/theme-toggle';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';

const navigation = [
  { name: 'Dashboard', href: '/dashboard', icon: LayoutDashboard },
  { name: 'Orders', href: '/dashboard/orders', icon: ShoppingCart },
  { name: 'Custom Orders', href: '/dashboard/custom-orders', icon: CreditCard },
  { name: 'Customers', href: '/dashboard/customers', icon: Users },
  { name: 'COGS', href: '/dashboard/cogs', icon: DollarSign },
  { name: 'Insights', href: '/dashboard/insights', icon: LineChart },
  { name: 'Report Builder', href: '/dashboard/reports/builder', icon: PenTool },
  { name: 'Logs', href: '/dashboard/logs', icon: Activity },
  { name: 'AI Chat', href: '/dashboard/ai-chat', icon: MessageSquare },
  { name: 'Account', href: '/dashboard/settings', icon: UserCircle },
  { name: 'Settings', href: '/dashboard/credentials', icon: Settings },
];

export function Sidebar() {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [techStackOpen, setTechStackOpen] = useState(false);
  const { isCollapsed, toggleCollapse } = useSidebar();

  const techStack = {
    frontend: [
      { name: 'Next.js', version: '14.1.0+' },
      { name: 'React', version: '18.2.0' },
      { name: 'TypeScript', version: '5.3.3' },
      { name: 'Tailwind CSS', version: '3.4.0' },
    ],
    backend: [
      { name: 'Node.js', version: '18.0.0+' },
      { name: 'Express', version: '4.18.2' },
      { name: 'TypeScript', version: '5.3.3' },
    ],
    database: [
      { name: 'Neon', version: 'Postgres (Serverless)' },
      { name: '@neondatabase/serverless', version: '0.9.0' },
    ],
    deployment: [
      { name: 'AWS Lambda', version: 'Serverless Functions' },
      { name: 'API Gateway', version: 'REST API' },
      { name: 'Vercel', version: 'Frontend Hosting' },
    ],
    auth: [
      { name: 'NextAuth', version: '5.0.0-beta.25' },
    ],
    ui: [
      { name: 'Lucide React', version: '0.344.0' },
      { name: 'Recharts', version: '2.10.0' },
      { name: 'Sonner', version: '2.0.7' },
      { name: 'React Markdown', version: '10.1.0' },
    ],
    integrations: [
      { name: 'AWS SDK', version: '3.x' },
      { name: 'Shopify API', version: 'REST/GraphQL' },
      { name: 'Amazon SP-API', version: 'REST' },
      { name: 'Walmart Marketplace', version: 'REST' },
      { name: 'WooCommerce API', version: 'REST v3' },
      { name: 'Shippo API', version: 'Shipping' },
      { name: 'Stripe API', version: 'Payments' },
      { name: 'Google Ads API', version: 'Marketing' },
      { name: 'OpenAI API', version: 'GPT-4/3.5' },
      { name: 'Ollama', version: 'Local AI' },
      { name: 'Sentry', version: 'Monitoring' },
      { name: 'HuggingFace', version: 'Inference' },
      { name: 'MJML', version: 'Email Templates' },
      { name: 'Zod', version: 'Validation' },
    ],
  };

  return (
    <>
      {/* Mobile menu button */}
      <div className="lg:hidden fixed top-3 left-4 z-50 w-10 h-10">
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
          <div className="fixed inset-y-0 left-0 w-64 bg-card border-r border-border shadow-lg flex flex-col" data-sidebar onClick={(e) => e.stopPropagation()}>
            <nav className="mt-16 px-4 py-6 space-y-2 flex-1 overflow-y-auto scrollbar-thin scrollbar-track-transparent scrollbar-thumb-border hover:scrollbar-thumb-muted-foreground/50">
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
            <div className="px-4 py-4 border-t border-border space-y-4">
              <button
                onClick={() => setTechStackOpen(true)}
                className="w-full text-xs text-muted-foreground hover:text-foreground transition-colors text-center cursor-pointer"
                type="button"
              >
                v{process.env.NEXT_PUBLIC_GIT_VERSION || 'dev'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Desktop sidebar */}
      <aside
        data-sidebar
        className={cn(
          'hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 lg:border-r lg:border-border lg:bg-card transition-all duration-300',
          isCollapsed ? 'lg:w-16' : 'lg:w-64'
        )}
      >
        {/* Logo Section */}
        <div className="flex items-center justify-start h-16 border-b border-border relative shrink-0">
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
              <span className="text-lg font-logo font-bold bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent whitespace-nowrap">
                Revnitic Light
              </span>
            )}
          </Link>
        </div>
        {/* Collapse/Expand Button - positioned on the border, below nav items */}
        <button
          onClick={toggleCollapse}
          className={cn(
            'absolute right-[-12px] top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-card border border-border shadow-md hover:bg-muted transition-colors flex items-center justify-center hidden lg:flex',
            isCollapsed ? 'rotate-180' : ''
          )}
          aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          <ChevronLeft className="h-4 w-4 text-muted-foreground" />
        </button>
        <div className="flex flex-col flex-grow overflow-y-auto scrollbar-thin scrollbar-track-transparent scrollbar-thumb-border hover:scrollbar-thumb-muted-foreground/50">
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
                setTechStackOpen(true);
              }}
              className="w-full flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors cursor-pointer py-1"
              aria-label="Show tech stack"
              type="button"
            >
              <Info className="h-5 w-5" />
            </button>
          ) : (
            <button
              onClick={() => setTechStackOpen(true)}
              className="w-full text-xs text-muted-foreground hover:text-foreground transition-colors text-center cursor-pointer"
              type="button"
            >
              v{process.env.NEXT_PUBLIC_GIT_VERSION || 'dev'}
            </button>
          )}
        </div>
      </aside>

      {/* Tech Stack Dialog */}
      <Dialog open={techStackOpen} onOpenChange={setTechStackOpen}>
        <DialogContent onClose={() => setTechStackOpen(false)} className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Tech Stack</DialogTitle>
            <DialogDescription>
              Technologies and frameworks powering this application
            </DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-4">
            <div>
              <h3 className="font-semibold text-sm mb-2 text-primary">Frontend</h3>
              <ul className="space-y-1 text-sm">
                {techStack.frontend.map((tech) => (
                  <li key={tech.name} className="flex justify-between">
                    <span className="text-muted-foreground">{tech.name}</span>
                    <span className="text-xs text-muted-foreground">{tech.version}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="font-semibold text-sm mb-2 text-primary">Backend</h3>
              <ul className="space-y-1 text-sm">
                {techStack.backend.map((tech) => (
                  <li key={tech.name} className="flex justify-between">
                    <span className="text-muted-foreground">{tech.name}</span>
                    <span className="text-xs text-muted-foreground">{tech.version}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="font-semibold text-sm mb-2 text-primary">Database</h3>
              <ul className="space-y-1 text-sm">
                {techStack.database.map((tech) => (
                  <li key={tech.name} className="flex justify-between">
                    <span className="text-muted-foreground">{tech.name}</span>
                    <span className="text-xs text-muted-foreground">{tech.version}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="font-semibold text-sm mb-2 text-primary">Deployment</h3>
              <ul className="space-y-1 text-sm">
                {techStack.deployment.map((tech) => (
                  <li key={tech.name} className="flex justify-between">
                    <span className="text-muted-foreground">{tech.name}</span>
                    <span className="text-xs text-muted-foreground">{tech.version}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="font-semibold text-sm mb-2 text-primary">Authentication</h3>
              <ul className="space-y-1 text-sm">
                {techStack.auth.map((tech) => (
                  <li key={tech.name} className="flex justify-between">
                    <span className="text-muted-foreground">{tech.name}</span>
                    <span className="text-xs text-muted-foreground">{tech.version}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="font-semibold text-sm mb-2 text-primary">UI Libraries</h3>
              <ul className="space-y-1 text-sm">
                {techStack.ui.map((tech) => (
                  <li key={tech.name} className="flex justify-between">
                    <span className="text-muted-foreground">{tech.name}</span>
                    <span className="text-xs text-muted-foreground">{tech.version}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="md:col-span-2">
              <h3 className="font-semibold text-sm mb-2 text-primary">Integrations</h3>
              <ul className="space-y-1 text-sm">
                {techStack.integrations.map((tech) => (
                  <li key={tech.name} className="flex justify-between">
                    <span className="text-muted-foreground">{tech.name}</span>
                    <span className="text-xs text-muted-foreground">{tech.version}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

