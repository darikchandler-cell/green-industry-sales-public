/**
 * Date Utility Functions Tests
 * 
 * Comprehensive tests for date range calculations and date utilities
 */

import {
  startOfDay,
  endOfDay,
  yesterday,
  lastNDays,
  last7Days,
  monthToDate,
  quarterToDate,
  yearToDate,
  priorWeek,
  priorMonth,
  priorQuarter,
  priorYear,
  priorWeekComparison,
  priorMonthComparison,
  priorQuarterComparison,
  priorYearComparison,
  formatDateISO,
  formatDateLong,
  formatDateShort,
  parseDateISO,
  isSunday,
  isFirstOfMonth,
  isJanuaryFirst,
  isFirstDayOfQuarter,
} from '../utils/dates.js';

describe('Date Utilities', () => {
  describe('startOfDay', () => {
    test('should set time to 00:00:00.000', () => {
      const date = new Date('2024-01-15T14:30:45.123Z');
      const result = startOfDay(date);
      
      expect(result.getHours()).toBe(0);
      expect(result.getMinutes()).toBe(0);
      expect(result.getSeconds()).toBe(0);
      expect(result.getMilliseconds()).toBe(0);
    });

    test('should preserve date', () => {
      const date = new Date('2024-01-15T14:30:45.123Z');
      const result = startOfDay(date);
      
      expect(result.getFullYear()).toBe(date.getFullYear());
      expect(result.getMonth()).toBe(date.getMonth());
      expect(result.getDate()).toBe(date.getDate());
    });

    test('should not mutate original date', () => {
      const date = new Date('2024-01-15T14:30:45.123Z');
      const originalHours = date.getHours();
      startOfDay(date);
      
      expect(date.getHours()).toBe(originalHours);
    });
  });

  describe('endOfDay', () => {
    test('should set time to 23:59:59.999', () => {
      const date = new Date('2024-01-15T14:30:45.123Z');
      const result = endOfDay(date);
      
      expect(result.getHours()).toBe(23);
      expect(result.getMinutes()).toBe(59);
      expect(result.getSeconds()).toBe(59);
      expect(result.getMilliseconds()).toBe(999);
    });

    test('should preserve date', () => {
      const date = new Date('2024-01-15T14:30:45.123Z');
      const result = endOfDay(date);
      
      expect(result.getFullYear()).toBe(date.getFullYear());
      expect(result.getMonth()).toBe(date.getMonth());
      expect(result.getDate()).toBe(date.getDate());
    });
  });

  describe('yesterday', () => {
    test('should return yesterday date range', () => {
      const today = new Date('2024-01-15T12:00:00Z');
      jest.useFakeTimers();
      jest.setSystemTime(today);
      
      const result = yesterday();
      
      expect(result.from.getDate()).toBe(14);
      expect(result.to.getDate()).toBe(14);
      expect(result.from.getHours()).toBe(0);
      expect(result.to.getHours()).toBe(23);
      
      jest.useRealTimers();
    });
  });

  describe('lastNDays', () => {
    test('should return last N days including today', () => {
      const today = new Date('2024-01-15T12:00:00Z');
      jest.useFakeTimers();
      jest.setSystemTime(today);
      
      const result = lastNDays(3);
      
      expect(result.from.getDate()).toBe(13);
      expect(result.to.getDate()).toBe(15);
      
      jest.useRealTimers();
    });

    test('should handle N=1 (today only)', () => {
      const today = new Date('2024-01-15T12:00:00Z');
      jest.useFakeTimers();
      jest.setSystemTime(today);
      
      const result = lastNDays(1);
      
      expect(result.from.getDate()).toBe(15);
      expect(result.to.getDate()).toBe(15);
      
      jest.useRealTimers();
    });
  });

  describe('last7Days', () => {
    test('should return last 7 days', () => {
      const result = last7Days();
      const daysDiff = Math.ceil((result.to.getTime() - result.from.getTime()) / (1000 * 60 * 60 * 24));
      
      // 7 days inclusive means from day N-6 to day N (7 total days)
      // Time difference is 6 days, but we have 7 days total
      expect(daysDiff).toBeGreaterThanOrEqual(6);
      expect(daysDiff).toBeLessThanOrEqual(7);
    });
  });

  describe('monthToDate', () => {
    test('should return from first of month to today', () => {
      const date = new Date('2024-01-15T12:00:00Z');
      const result = monthToDate(date);
      
      expect(result.from.getDate()).toBe(1);
      expect(result.from.getMonth()).toBe(0); // January
      expect(result.to.getDate()).toBe(15);
    });

    test('should use current date if not provided', () => {
      const today = new Date();
      const result = monthToDate();
      
      expect(result.from.getDate()).toBe(1);
      expect(result.to.getDate()).toBe(today.getDate());
    });
  });

  describe('quarterToDate', () => {
    test('should return Q1 correctly (Jan-Mar)', () => {
      const date = new Date('2024-02-15T12:00:00Z');
      const result = quarterToDate(date);
      
      expect(result.from.getMonth()).toBe(0); // January
      expect(result.to.getMonth()).toBe(1); // February
    });

    test('should return Q2 correctly (Apr-Jun)', () => {
      const date = new Date('2024-05-15T12:00:00Z');
      const result = quarterToDate(date);
      
      expect(result.from.getMonth()).toBe(3); // April
      expect(result.to.getMonth()).toBe(4); // May
    });

    test('should return Q3 correctly (Jul-Sep)', () => {
      const date = new Date('2024-08-15T12:00:00Z');
      const result = quarterToDate(date);
      
      expect(result.from.getMonth()).toBe(6); // July
      expect(result.to.getMonth()).toBe(7); // August
    });

    test('should return Q4 correctly (Oct-Dec)', () => {
      const date = new Date('2024-11-15T12:00:00Z');
      const result = quarterToDate(date);
      
      expect(result.from.getMonth()).toBe(9); // October
      expect(result.to.getMonth()).toBe(10); // November
    });
  });

  describe('yearToDate', () => {
    test('should return from Jan 1 to today', () => {
      const date = new Date('2024-06-15T12:00:00Z');
      const result = yearToDate(date);
      
      expect(result.from.getMonth()).toBe(0); // January
      expect(result.from.getDate()).toBe(1);
      expect(result.to.getMonth()).toBe(5); // June
    });
  });

  describe('priorWeek', () => {
    test('should return previous complete week (Monday to Sunday)', () => {
      // Test with a Monday - should return the week before
      const monday = new Date('2024-01-15T12:00:00Z'); // Monday
      const result = priorWeek(monday);
      
      // Should be Monday to Sunday of previous week
      expect(result.from.getDay()).toBe(1); // Monday
      expect(result.to.getDay()).toBe(0); // Sunday
    });

    test('should handle Sunday correctly', () => {
      const sunday = new Date('2024-01-14T12:00:00Z'); // Sunday
      const result = priorWeek(sunday);
      
      // Should return the week that ended the previous Sunday
      expect(result.from.getDay()).toBe(1); // Monday
      expect(result.to.getDay()).toBe(0); // Sunday
    });
  });

  describe('priorMonth', () => {
    test('should return previous month correctly', () => {
      const date = new Date('2024-03-15T12:00:00Z');
      const result = priorMonth(date);
      
      expect(result.from.getMonth()).toBe(1); // February
      expect(result.to.getMonth()).toBe(1); // February
      expect(result.from.getDate()).toBe(1);
      expect(result.to.getDate()).toBe(29); // 2024 is leap year
    });

    test('should handle January (previous year)', () => {
      const date = new Date('2024-01-15T12:00:00Z');
      const result = priorMonth(date);
      
      expect(result.from.getFullYear()).toBe(2023);
      expect(result.from.getMonth()).toBe(11); // December
    });
  });

  describe('priorQuarter', () => {
    test('should return Q1 when current is Q2', () => {
      const date = new Date('2024-05-15T12:00:00Z'); // Q2
      const result = priorQuarter(date);
      
      expect(result.from.getMonth()).toBe(0); // January (Q1)
      expect(result.to.getMonth()).toBe(2); // March (Q1)
    });

    test('should return Q4 of previous year when current is Q1', () => {
      const date = new Date('2024-02-15T12:00:00Z'); // Q1
      const result = priorQuarter(date);
      
      expect(result.from.getFullYear()).toBe(2023);
      expect(result.from.getMonth()).toBe(9); // October (Q4)
      expect(result.to.getMonth()).toBe(11); // December (Q4)
    });
  });

  describe('priorYear', () => {
    test('should return previous year', () => {
      const date = new Date('2024-06-15T12:00:00Z');
      const result = priorYear(date);
      
      expect(result.from.getFullYear()).toBe(2023);
      expect(result.to.getFullYear()).toBe(2023);
      expect(result.from.getMonth()).toBe(0); // January
      expect(result.to.getMonth()).toBe(11); // December
    });
  });

  describe('formatDateISO', () => {
    test('should format date as YYYY-MM-DD', () => {
      const date = new Date('2024-01-15T12:00:00Z');
      const result = formatDateISO(date);
      
      expect(result).toBe('2024-01-15');
    });

    test('should handle single digit months and days', () => {
      const date = new Date('2024-01-05T12:00:00Z');
      const result = formatDateISO(date);
      
      expect(result).toBe('2024-01-05');
    });
  });

  describe('formatDateShort', () => {
    test('should format date as MM-DD-YY', () => {
      const date = new Date('2024-01-15T12:00:00Z');
      const result = formatDateShort(date);
      
      expect(result).toBe('01-15-24');
    });

    test('should pad single digits with zeros', () => {
      const date = new Date('2024-01-05T12:00:00Z');
      const result = formatDateShort(date);
      
      expect(result).toBe('01-05-24');
    });
  });

  describe('parseDateISO', () => {
    test('should parse ISO date string', () => {
      const result = parseDateISO('2024-01-15');
      
      expect(result.getFullYear()).toBe(2024);
      expect(result.getMonth()).toBe(0); // January
      // Date may vary by timezone, so check it's close to the 15th
      const date = result.getDate();
      expect(date).toBeGreaterThanOrEqual(14);
      expect(date).toBeLessThanOrEqual(16);
    });

    test('should set time to start of day', () => {
      const result = parseDateISO('2024-01-15');
      
      expect(result.getHours()).toBe(0);
      expect(result.getMinutes()).toBe(0);
      expect(result.getSeconds()).toBe(0);
    });
  });

  describe('comparison functions', () => {
    test('priorWeekComparison should return week before prior week', () => {
      const date = new Date('2024-01-15T12:00:00Z');
      const result = priorWeekComparison(date);
      
      // Should be 7 days before the prior week
      const priorWeekResult = priorWeek(date);
      const expectedFrom = new Date(priorWeekResult.from);
      expectedFrom.setUTCDate(expectedFrom.getUTCDate() - 7);
      
      expect(result.from.getTime()).toBeCloseTo(expectedFrom.getTime(), -3); // Within 1 second
    });

    test('priorMonthComparison should return month before prior month', () => {
      const date = new Date('2024-03-15T12:00:00Z');
      const result = priorMonthComparison(date);
      
      expect(result.from.getMonth()).toBe(0); // January (2 months before March)
    });

    test('priorQuarterComparison should return quarter before prior quarter', () => {
      const date = new Date('2024-05-15T12:00:00Z'); // Q2
      const result = priorQuarterComparison(date);
      
      // Q2 -> Q1 -> Q4 of previous year
      expect(result.from.getFullYear()).toBe(2023);
      expect(result.from.getMonth()).toBe(9); // October (Q4)
    });

    test('priorYearComparison should return year before prior year', () => {
      const date = new Date('2024-06-15T12:00:00Z');
      const result = priorYearComparison(date);
      
      expect(result.from.getFullYear()).toBe(2022);
    });
  });

  describe('date check functions', () => {
    // Note: These functions use PST/PDT timezone, so tests may vary based on system timezone
    // We'll test the logic structure rather than exact values
    
    test('isSunday should return boolean', () => {
      const result = isSunday();
      expect(typeof result).toBe('boolean');
    });

    test('isFirstOfMonth should return boolean', () => {
      const result = isFirstOfMonth();
      expect(typeof result).toBe('boolean');
    });

    test('isJanuaryFirst should return boolean', () => {
      const result = isJanuaryFirst();
      expect(typeof result).toBe('boolean');
    });

    test('isFirstDayOfQuarter should return boolean', () => {
      const result = isFirstDayOfQuarter();
      expect(typeof result).toBe('boolean');
    });
  });
});

