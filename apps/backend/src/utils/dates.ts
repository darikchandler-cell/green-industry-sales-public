/**
 * Date Utility Functions
 * 
 * Helper functions for date range calculations (MTD, QTD, YTD, etc.)
 */

export interface DateRange {
  from: Date;
  to: Date;
}

/**
 * Get start of day (00:00:00)
 */
export function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * Get end of day (23:59:59.999)
 */
export function endOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}

/**
 * Get yesterday's date range
 */
export function yesterday(): DateRange {
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  
  return {
    from: startOfDay(yesterday),
    to: endOfDay(yesterday),
  };
}

/**
 * Get last N days date range (including today)
 */
export function lastNDays(n: number): DateRange {
  const today = new Date();
  const from = new Date(today);
  from.setDate(from.getDate() - (n - 1));
  
  return {
    from: startOfDay(from),
    to: endOfDay(today),
  };
}

/**
 * Get last 7 days date range
 */
export function last7Days(): DateRange {
  return lastNDays(7);
}

/**
 * Get Month-to-Date (MTD) date range
 */
export function monthToDate(date: Date = new Date()): DateRange {
  const from = new Date(date.getFullYear(), date.getMonth(), 1);
  
  return {
    from: startOfDay(from),
    to: endOfDay(date),
  };
}

/**
 * Get Quarter-to-Date (QTD) date range
 */
export function quarterToDate(date: Date = new Date()): DateRange {
  const quarter = Math.floor(date.getMonth() / 3);
  const from = new Date(date.getFullYear(), quarter * 3, 1);
  
  return {
    from: startOfDay(from),
    to: endOfDay(date),
  };
}

/**
 * Get Year-to-Date (YTD) date range
 */
export function yearToDate(date: Date = new Date()): DateRange {
  const from = new Date(date.getFullYear(), 0, 1);
  
  return {
    from: startOfDay(from),
    to: endOfDay(date),
  };
}

/**
 * Format date as ISO string (YYYY-MM-DD)
 */
export function formatDateISO(date: Date): string {
  return date.toISOString().split('T')[0];
}

/**
 * Parse ISO date string (YYYY-MM-DD) to Date
 */
export function parseDateISO(iso: string): Date {
  return startOfDay(new Date(iso));
}

