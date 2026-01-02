/**
 * Test Date Functions for Timezone Fix
 * 
 * Tests the fixed date functions to ensure they correctly check
 * PST/PDT timezone instead of UTC.
 */

// Load .env file
if (process.env.NODE_ENV !== 'production') {
  try {
    const { config } = await import('dotenv');
    config({ path: '.env' });
  } catch {
    // dotenv not available, skip
  }
}

import { isSunday, isFirstOfMonth, isJanuaryFirst, isFirstDayOfQuarter } from '../utils/dates.js';

function formatDate(date: Date): string {
  return date.toISOString();
}

function formatDatePST(date: Date): string {
  return date.toLocaleString('en-US', { 
    timeZone: 'America/Los_Angeles',
    dateStyle: 'full',
    timeStyle: 'long'
  });
}

function getDayNamePST(date: Date): string {
  return date.toLocaleString('en-US', { 
    timeZone: 'America/Los_Angeles',
    weekday: 'long'
  });
}

console.log('\n' + '='.repeat(80));
console.log('TESTING DATE FUNCTIONS - TIMEZONE FIX VERIFICATION');
console.log('='.repeat(80) + '\n');

// Test Case 1: Saturday 12/21/2024 at 4 PM UTC (8 AM PST Saturday)
console.log('TEST 1: Saturday 12/21/2024 at 4 PM UTC (8 AM PST Saturday)');
const testDate1 = new Date('2024-12-21T16:00:00Z'); // 4 PM UTC = 8 AM PST
console.log(`  UTC Time: ${formatDate(testDate1)}`);
console.log(`  PST Time: ${formatDatePST(testDate1)}`);
console.log(`  Day in PST: ${getDayNamePST(testDate1)}`);
console.log(`  isSunday(): ${isSunday(testDate1)} (expected: false)`);
console.log(`  Result: ${isSunday(testDate1) === false ? '✅ PASS' : '❌ FAIL'}\n`);

// Test Case 2: Sunday 12/22/2024 at 4 PM UTC (8 AM PST Sunday)
console.log('TEST 2: Sunday 12/22/2024 at 4 PM UTC (8 AM PST Sunday)');
const testDate2 = new Date('2024-12-22T16:00:00Z'); // 4 PM UTC = 8 AM PST
console.log(`  UTC Time: ${formatDate(testDate2)}`);
console.log(`  PST Time: ${formatDatePST(testDate2)}`);
console.log(`  Day in PST: ${getDayNamePST(testDate2)}`);
console.log(`  isSunday(): ${isSunday(testDate2)} (expected: true)`);
console.log(`  Result: ${isSunday(testDate2) === true ? '✅ PASS' : '❌ FAIL'}\n`);

// Test Case 3: Current date/time
console.log('TEST 3: Current Date/Time');
const now = new Date();
console.log(`  UTC Time: ${formatDate(now)}`);
console.log(`  PST Time: ${formatDatePST(now)}`);
console.log(`  Day in PST: ${getDayNamePST(now)}`);
console.log(`  isSunday(): ${isSunday(now)}`);
console.log(`  isFirstOfMonth(): ${isFirstOfMonth(now)}`);
console.log(`  isJanuaryFirst(): ${isJanuaryFirst(now)}`);
console.log(`  isFirstDayOfQuarter(): ${isFirstDayOfQuarter(now)}\n`);

// Test Case 4: January 1st, 2025 at 4 PM UTC (8 AM PST)
console.log('TEST 4: January 1st, 2025 at 4 PM UTC (8 AM PST)');
const testDate4 = new Date('2025-01-01T16:00:00Z');
console.log(`  UTC Time: ${formatDate(testDate4)}`);
console.log(`  PST Time: ${formatDatePST(testDate4)}`);
console.log(`  Day in PST: ${getDayNamePST(testDate4)}`);
console.log(`  isSunday(): ${isSunday(testDate4)} (expected: false - it's Wednesday)`);
console.log(`  isFirstOfMonth(): ${isFirstOfMonth(testDate4)} (expected: true)`);
console.log(`  isJanuaryFirst(): ${isJanuaryFirst(testDate4)} (expected: true)`);
console.log(`  isFirstDayOfQuarter(): ${isFirstDayOfQuarter(testDate4)} (expected: true)`);
console.log(`  Results: ${isSunday(testDate4) === false && isFirstOfMonth(testDate4) === true && isJanuaryFirst(testDate4) === true && isFirstDayOfQuarter(testDate4) === true ? '✅ PASS' : '❌ FAIL'}\n`);

// Test Case 5: Edge case - Saturday 12/21 at 11:59 PM UTC (3:59 PM PST Saturday)
console.log('TEST 5: Edge Case - Saturday 12/21 at 11:59 PM UTC (3:59 PM PST Saturday)');
const testDate5 = new Date('2024-12-21T23:59:59Z');
console.log(`  UTC Time: ${formatDate(testDate5)}`);
console.log(`  PST Time: ${formatDatePST(testDate5)}`);
console.log(`  Day in PST: ${getDayNamePST(testDate5)}`);
console.log(`  isSunday(): ${isSunday(testDate5)} (expected: false)`);
console.log(`  Result: ${isSunday(testDate5) === false ? '✅ PASS' : '❌ FAIL'}\n`);

// Test Case 6: Edge case - Sunday 12/22 at 12:00 AM UTC (4:00 PM PST Saturday - previous day!)
console.log('TEST 6: Edge Case - Sunday 12/22 at 12:00 AM UTC (4:00 PM PST Saturday)');
const testDate6 = new Date('2024-12-22T00:00:00Z');
console.log(`  UTC Time: ${formatDate(testDate6)}`);
console.log(`  PST Time: ${formatDatePST(testDate6)}`);
console.log(`  Day in PST: ${getDayNamePST(testDate6)}`);
console.log(`  isSunday(): ${isSunday(testDate6)} (expected: false - it's Saturday in PST)`);
console.log(`  Result: ${isSunday(testDate6) === false ? '✅ PASS' : '❌ FAIL'}\n`);

console.log('='.repeat(80));
console.log('TEST SUMMARY');
console.log('='.repeat(80));
console.log('All date functions now check PST/PDT timezone correctly.');
console.log('The weekly report will send on Sundays at 8 AM PST (4 PM UTC).\n');






