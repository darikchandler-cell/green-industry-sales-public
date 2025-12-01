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
 * Get prior week (Monday to Sunday)
 */
export function priorWeek(date: Date = new Date()): DateRange {
  const d = new Date(date);
  // Get last Sunday
  const day = d.getDay();
  const diff = d.getDate() - day; // days since last Sunday
  const lastSunday = new Date(d.setDate(diff));
  lastSunday.setHours(23, 59, 59, 999);
  
  // Get Monday of that week (7 days before Sunday)
  const monday = new Date(lastSunday);
  monday.setDate(monday.getDate() - 6);
  monday.setHours(0, 0, 0, 0);
  
  return {
    from: monday,
    to: lastSunday,
  };
}

/**
 * Get prior month
 */
export function priorMonth(date: Date = new Date()): DateRange {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = d.getMonth();
  
  // First day of current month
  const firstDayCurrent = new Date(year, month, 1);
  // Last day of prior month (day before first day of current)
  const lastDayPrior = new Date(firstDayCurrent);
  lastDayPrior.setDate(0);
  
  // First day of prior month
  const firstDayPrior = new Date(year, month - 1, 1);
  
  return {
    from: startOfDay(firstDayPrior),
    to: endOfDay(lastDayPrior),
  };
}

/**
 * Get prior quarter
 */
export function priorQuarter(date: Date = new Date()): DateRange {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = d.getMonth();
  const currentQuarter = Math.floor(month / 3);
  
  let priorQuarterNum: number;
  let priorYear = year;
  
  if (currentQuarter === 0) {
    priorQuarterNum = 3;
    priorYear = year - 1;
  } else {
    priorQuarterNum = currentQuarter - 1;
  }
  
  const startMonth = priorQuarterNum * 3;
  const endMonth = startMonth + 2;
  
  const from = new Date(priorYear, startMonth, 1);
  const to = new Date(priorYear, endMonth + 1, 0); // Last day of end month
  
  return {
    from: startOfDay(from),
    to: endOfDay(to),
  };
}

/**
 * Get prior year
 */
export function priorYear(date: Date = new Date()): DateRange {
  const year = date.getFullYear() - 1;
  
  return {
    from: startOfDay(new Date(year, 0, 1)),
    to: endOfDay(new Date(year, 11, 31)),
  };
}

/**
 * Get week-over-week comparison period (prior week before that)
 */
export function priorWeekComparison(date: Date = new Date()): DateRange {
  const priorWeekRange = priorWeek(date);
  const from = new Date(priorWeekRange.from);
  from.setDate(from.getDate() - 7);
  const to = new Date(priorWeekRange.to);
  to.setDate(to.getDate() - 7);
  
  return {
    from: startOfDay(from),
    to: endOfDay(to),
  };
}

/**
 * Get month-over-month comparison period (prior month before that)
 */
export function priorMonthComparison(date: Date = new Date()): DateRange {
  const priorMonthRange = priorMonth(date);
  const from = new Date(priorMonthRange.from);
  from.setMonth(from.getMonth() - 1);
  const to = new Date(priorMonthRange.to);
  to.setMonth(to.getMonth() - 1);
  
  return {
    from: startOfDay(from),
    to: endOfDay(to),
  };
}

/**
 * Get quarter-over-quarter comparison period
 */
export function priorQuarterComparison(date: Date = new Date()): DateRange {
  const priorQuarterRange = priorQuarter(date);
  const from = new Date(priorQuarterRange.from);
  from.setMonth(from.getMonth() - 3);
  const to = new Date(priorQuarterRange.to);
  to.setMonth(to.getMonth() - 3);
  
  return {
    from: startOfDay(from),
    to: endOfDay(to),
  };
}

/**
 * Get year-over-year comparison period
 */
export function priorYearComparison(date: Date = new Date()): DateRange {
  const priorYearRange = priorYear(date);
  const from = new Date(priorYearRange.from);
  from.setFullYear(from.getFullYear() - 1);
  const to = new Date(priorYearRange.to);
  to.setFullYear(to.getFullYear() - 1);
  
  return {
    from: startOfDay(from),
    to: endOfDay(to),
  };
}

/**
 * Format date as ISO string (YYYY-MM-DD)
 */
export function formatDateISO(date: Date): string {
  return date.toISOString().split('T')[0];
}

/**
 * Format date as "Month Day, Year" (e.g., "Nov 4, 2025")
 */
export function formatDateLong(date: Date): string {
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Format date as MM-DD-YY (e.g., "11-04-25")
 */
export function formatDateShort(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const year = String(date.getFullYear()).slice(-2);
  return `${month}-${day}-${year}`;
}

/**
 * Parse ISO date string (YYYY-MM-DD) to Date
 */
export function parseDateISO(iso: string): Date {
  return startOfDay(new Date(iso));
}

/**
 * Check if today is Sunday
 */
export function isSunday(date: Date = new Date()): boolean {
  return date.getDay() === 0;
}

/**
 * Check if today is the 1st of the month
 */
export function isFirstOfMonth(date: Date = new Date()): boolean {
  return date.getDate() === 1;
}

/**
 * Check if today is January 1st
 */
export function isJanuaryFirst(date: Date = new Date()): boolean {
  return date.getMonth() === 0 && date.getDate() === 1;
}

/**
 * Check if today is the first day of a quarter
 */
export function isFirstDayOfQuarter(date: Date = new Date()): boolean {
  const month = date.getMonth();
  return date.getDate() === 1 && (month === 0 || month === 3 || month === 6 || month === 9);
}
