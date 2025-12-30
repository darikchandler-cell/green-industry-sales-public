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
 * Get day-over-day comparison period (same day previous week)
 * Compares yesterday to the same day of the week from the previous week
 */
export function yesterdayComparison(): DateRange {
  const yesterdayRange = yesterday();
  const from = new Date(yesterdayRange.from);
  from.setUTCDate(from.getUTCDate() - 7);
  const to = new Date(yesterdayRange.to);
  to.setUTCDate(to.getUTCDate() - 7);
  
  return {
    from: startOfDay(from),
    to: endOfDay(to),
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
 * Returns the week that just ended (the previous complete week)
 * When run on Sunday, returns the week that ended the previous Sunday
 */
export function priorWeek(date: Date = new Date()): DateRange {
  const d = new Date(date);
  // Use UTC methods for consistency (Lambda runs in UTC)
  const day = d.getUTCDay(); // 0 = Sunday, 1 = Monday, etc.
  
  // Calculate days to subtract to get to the most recent Sunday that has COMPLETED
  // If today is Sunday, we want last Sunday (7 days ago)
  // If today is Monday-Saturday, we want the most recent Sunday (0-6 days ago)
  const daysToSubtract = day === 0 ? 7 : day;
  
  // Get the Sunday that ended the prior week (using UTC)
  const priorSunday = new Date(d);
  priorSunday.setUTCDate(d.getUTCDate() - daysToSubtract);
  priorSunday.setUTCHours(23, 59, 59, 999);
  
  // Get Monday of that week (6 days before Sunday, using UTC)
  const monday = new Date(priorSunday);
  monday.setUTCDate(priorSunday.getUTCDate() - 6);
  monday.setUTCHours(0, 0, 0, 0);
  
  return {
    from: monday,
    to: priorSunday,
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
  from.setUTCDate(from.getUTCDate() - 7);
  const to = new Date(priorWeekRange.to);
  to.setUTCDate(to.getUTCDate() - 7);
  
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
 * Check if today is Sunday in PST/PDT timezone
 * 
 * Lambda runs in UTC, but we need to check the day in PST/PDT
 * since reports are scheduled for 8 AM PST (4 PM UTC).
 * 
 * When it's 4 PM UTC on Saturday, it's 8 AM PST on Saturday,
 * so we need to check the day in PST, not UTC.
 */
export function isSunday(date: Date = new Date()): boolean {
  // Get the day of week directly in PST/PDT timezone using Intl.DateTimeFormat
  // This is the correct way to check day of week in a specific timezone
  const weekday = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    weekday: 'long'
  }).format(date);
  
  return weekday === 'Sunday';
}

/**
 * Check if today is the 1st of the month in PST/PDT timezone
 */
export function isFirstOfMonth(date: Date = new Date()): boolean {
  const pstDay = parseInt(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Los_Angeles',
      day: 'numeric'
    }).format(date)
  );
  return pstDay === 1;
}

/**
 * Check if today is January 1st in PST/PDT timezone
 */
export function isJanuaryFirst(date: Date = new Date()): boolean {
  const pstDay = parseInt(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Los_Angeles',
      day: 'numeric'
    }).format(date)
  );
  const pstMonth = parseInt(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Los_Angeles',
      month: 'numeric'
    }).format(date)
  );
  return pstMonth === 1 && pstDay === 1;
}

/**
 * Check if today is the first day of a quarter in PST/PDT timezone
 */
export function isFirstDayOfQuarter(date: Date = new Date()): boolean {
  const pstDay = parseInt(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Los_Angeles',
      day: 'numeric'
    }).format(date)
  );
  const pstMonth = parseInt(
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Los_Angeles',
      month: 'numeric'
    }).format(date)
  );
  return pstDay === 1 && (pstMonth === 1 || pstMonth === 4 || pstMonth === 7 || pstMonth === 10);
}
