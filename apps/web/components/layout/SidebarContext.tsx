'use client';

import { createContext, useContext, useState, useEffect, ReactNode } from 'react';

const SIDEBAR_COLLAPSED_KEY = 'sidebar-collapsed';

interface SidebarContextType {
  isCollapsed: boolean;
  toggleCollapse: () => void;
}

const SidebarContext = createContext<SidebarContextType | undefined>(undefined);

export function SidebarProvider({ children }: { children: ReactNode }) {
  // Sidebar always starts expanded on page refresh - initialize to false and never read from localStorage
  const [isCollapsed, setIsCollapsed] = useState(() => {
    // Clear localStorage on initialization to ensure clean state
    if (typeof window !== 'undefined') {
      localStorage.removeItem(SIDEBAR_COLLAPSED_KEY);
    }
    // Always return false (expanded) regardless of any saved state
    return false;
  });

  // Clear localStorage on mount as well (belt and suspenders approach)
  useEffect(() => {
    if (typeof window !== 'undefined') {
      localStorage.removeItem(SIDEBAR_COLLAPSED_KEY);
    }
  }, []);

  // Toggle collapsed state (only persists during current session, not across page refreshes)
  const toggleCollapse = () => {
    setIsCollapsed((prev) => !prev);
  };

  return (
    <SidebarContext.Provider value={{ isCollapsed, toggleCollapse }}>
      {children}
    </SidebarContext.Provider>
  );
}

export function useSidebar() {
  const context = useContext(SidebarContext);
  if (context === undefined) {
    throw new Error('useSidebar must be used within a SidebarProvider');
  }
  return context;
}

