'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

/**
 * Component that scrolls to the top of the page on route change.
 * Must be placed inside a client component tree.
 */
export function ScrollToTop() {
  const pathname = usePathname();

  useEffect(() => {
    // Scroll to top on route change
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [pathname]);

  return null;
}



