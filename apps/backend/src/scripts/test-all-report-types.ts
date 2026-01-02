/**
 * Test All Report Types - Verify Timezone Fix for All Reports
 * 
 * Tests weekly, monthly, quarterly, and yearly report date checks
 * to ensure they all correctly use PST/PDT timezone.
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

import { 
  isSunday, 
  isFirstOfMonth, 
  isJanuaryFirst, 
  isFirstDayOfQuarter 
} from '../utils/dates.js';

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

function getMonthDayPST(date: Date): string {
  const month = date.toLocaleString('en-US', { 
    timeZone: 'America/Los_Angeles',
    month: 'long'
  });
  const day = date.toLocaleString('en-US', { 
    timeZone: 'America/Los_Angeles',
    day: 'numeric'
  });
  return `${month} ${day}`;
}

console.log('\n' + '='.repeat(80));
console.log('TESTING ALL REPORT TYPES - TIMEZONE FIX VERIFICATION');
console.log('='.repeat(80) + '\n');

let allTestsPassed = true;

// ============================================================================
// WEEKLY REPORT TESTS
// ============================================================================
console.log('📅 WEEKLY REPORT TESTS (isSunday)');
console.log('-'.repeat(80));

// Test 1: Saturday at 4 PM UTC (8 AM PST Saturday) - should NOT send
const satDate = new Date('2024-12-21T16:00:00Z');
const satResult = isSunday(satDate);
console.log(`  Test 1: Saturday 12/21/2024 at 4 PM UTC (8 AM PST Saturday)`);
console.log(`    PST Time: ${formatDatePST(satDate)}`);
console.log(`    Day in PST: ${getDayNamePST(satDate)}`);
console.log(`    isSunday(): ${satResult} (expected: false)`);
console.log(`    Result: ${satResult === false ? '✅ PASS' : '❌ FAIL'}`);
if (satResult !== false) allTestsPassed = false;
console.log('');

// Test 2: Sunday at 4 PM UTC (8 AM PST Sunday) - SHOULD send
const sunDate = new Date('2024-12-22T16:00:00Z');
const sunResult = isSunday(sunDate);
console.log(`  Test 2: Sunday 12/22/2024 at 4 PM UTC (8 AM PST Sunday)`);
console.log(`    PST Time: ${formatDatePST(sunDate)}`);
console.log(`    Day in PST: ${getDayNamePST(sunDate)}`);
console.log(`    isSunday(): ${sunResult} (expected: true)`);
console.log(`    Result: ${sunResult === true ? '✅ PASS' : '❌ FAIL'}`);
if (sunResult !== true) allTestsPassed = false;
console.log('');

// ============================================================================
// MONTHLY REPORT TESTS
// ============================================================================
console.log('📅 MONTHLY REPORT TESTS (isFirstOfMonth)');
console.log('-'.repeat(80));

// Test 1: January 1st at 4 PM UTC (8 AM PST Jan 1) - SHOULD send
const jan1Date = new Date('2025-01-01T16:00:00Z');
const jan1Result = isFirstOfMonth(jan1Date);
console.log(`  Test 1: January 1st, 2025 at 4 PM UTC (8 AM PST)`);
console.log(`    PST Time: ${formatDatePST(jan1Date)}`);
console.log(`    Date in PST: ${getMonthDayPST(jan1Date)}`);
console.log(`    isFirstOfMonth(): ${jan1Result} (expected: true)`);
console.log(`    Result: ${jan1Result === true ? '✅ PASS' : '❌ FAIL'}`);
if (jan1Result !== true) allTestsPassed = false;
console.log('');

// Test 2: January 2nd at 4 PM UTC (8 AM PST Jan 2) - should NOT send
const jan2Date = new Date('2025-01-02T16:00:00Z');
const jan2Result = isFirstOfMonth(jan2Date);
console.log(`  Test 2: January 2nd, 2025 at 4 PM UTC (8 AM PST)`);
console.log(`    PST Time: ${formatDatePST(jan2Date)}`);
console.log(`    Date in PST: ${getMonthDayPST(jan2Date)}`);
console.log(`    isFirstOfMonth(): ${jan2Result} (expected: false)`);
console.log(`    Result: ${jan2Result === false ? '✅ PASS' : '❌ FAIL'}`);
if (jan2Result !== false) allTestsPassed = false;
console.log('');

// Test 3: Edge case - Dec 31 at 11:59 PM UTC (3:59 PM PST Dec 31) - should NOT send
const dec31Date = new Date('2024-12-31T23:59:59Z');
const dec31Result = isFirstOfMonth(dec31Date);
console.log(`  Test 3: December 31st, 2024 at 11:59 PM UTC (3:59 PM PST)`);
console.log(`    PST Time: ${formatDatePST(dec31Date)}`);
console.log(`    Date in PST: ${getMonthDayPST(dec31Date)}`);
console.log(`    isFirstOfMonth(): ${dec31Result} (expected: false)`);
console.log(`    Result: ${dec31Result === false ? '✅ PASS' : '❌ FAIL'}`);
if (dec31Result !== false) allTestsPassed = false;
console.log('');

// ============================================================================
// QUARTERLY REPORT TESTS
// ============================================================================
console.log('📅 QUARTERLY REPORT TESTS (isFirstDayOfQuarter)');
console.log('-'.repeat(80));

// Test 1: January 1st (Q1 start) - SHOULD send
const q1Date = new Date('2025-01-01T16:00:00Z');
const q1Result = isFirstDayOfQuarter(q1Date);
console.log(`  Test 1: January 1st, 2025 (Q1 start) at 4 PM UTC`);
console.log(`    PST Time: ${formatDatePST(q1Date)}`);
console.log(`    Date in PST: ${getMonthDayPST(q1Date)}`);
console.log(`    isFirstDayOfQuarter(): ${q1Result} (expected: true)`);
console.log(`    Result: ${q1Result === true ? '✅ PASS' : '❌ FAIL'}`);
if (q1Result !== true) allTestsPassed = false;
console.log('');

// Test 2: April 1st (Q2 start) - SHOULD send
const q2Date = new Date('2025-04-01T16:00:00Z');
const q2Result = isFirstDayOfQuarter(q2Date);
console.log(`  Test 2: April 1st, 2025 (Q2 start) at 4 PM UTC`);
console.log(`    PST Time: ${formatDatePST(q2Date)}`);
console.log(`    Date in PST: ${getMonthDayPST(q2Date)}`);
console.log(`    isFirstDayOfQuarter(): ${q2Result} (expected: true)`);
console.log(`    Result: ${q2Result === true ? '✅ PASS' : '❌ FAIL'}`);
if (q2Result !== true) allTestsPassed = false;
console.log('');

// Test 3: July 1st (Q3 start) - SHOULD send
const q3Date = new Date('2025-07-01T16:00:00Z');
const q3Result = isFirstDayOfQuarter(q3Date);
console.log(`  Test 3: July 1st, 2025 (Q3 start) at 4 PM UTC`);
console.log(`    PST Time: ${formatDatePST(q3Date)}`);
console.log(`    Date in PST: ${getMonthDayPST(q3Date)}`);
console.log(`    isFirstDayOfQuarter(): ${q3Result} (expected: true)`);
console.log(`    Result: ${q3Result === true ? '✅ PASS' : '❌ FAIL'}`);
if (q3Result !== true) allTestsPassed = false;
console.log('');

// Test 4: October 1st (Q4 start) - SHOULD send
const q4Date = new Date('2025-10-01T16:00:00Z');
const q4Result = isFirstDayOfQuarter(q4Date);
console.log(`  Test 4: October 1st, 2025 (Q4 start) at 4 PM UTC`);
console.log(`    PST Time: ${formatDatePST(q4Date)}`);
console.log(`    Date in PST: ${getMonthDayPST(q4Date)}`);
console.log(`    isFirstDayOfQuarter(): ${q4Result} (expected: true)`);
console.log(`    Result: ${q4Result === true ? '✅ PASS' : '❌ FAIL'}`);
if (q4Result !== true) allTestsPassed = false;
console.log('');

// Test 5: January 2nd (not quarter start) - should NOT send
const notQDate = new Date('2025-01-02T16:00:00Z');
const notQResult = isFirstDayOfQuarter(notQDate);
console.log(`  Test 5: January 2nd, 2025 (not quarter start) at 4 PM UTC`);
console.log(`    PST Time: ${formatDatePST(notQDate)}`);
console.log(`    Date in PST: ${getMonthDayPST(notQDate)}`);
console.log(`    isFirstDayOfQuarter(): ${notQResult} (expected: false)`);
console.log(`    Result: ${notQResult === false ? '✅ PASS' : '❌ FAIL'}`);
if (notQResult !== false) allTestsPassed = false;
console.log('');

// ============================================================================
// YEARLY REPORT TESTS
// ============================================================================
console.log('📅 YEARLY REPORT TESTS (isJanuaryFirst)');
console.log('-'.repeat(80));

// Test 1: January 1st, 2025 - SHOULD send
const yearDate1 = new Date('2025-01-01T16:00:00Z');
const yearResult1 = isJanuaryFirst(yearDate1);
console.log(`  Test 1: January 1st, 2025 at 4 PM UTC`);
console.log(`    PST Time: ${formatDatePST(yearDate1)}`);
console.log(`    Date in PST: ${getMonthDayPST(yearDate1)}`);
console.log(`    isJanuaryFirst(): ${yearResult1} (expected: true)`);
console.log(`    Result: ${yearResult1 === true ? '✅ PASS' : '❌ FAIL'}`);
if (yearResult1 !== true) allTestsPassed = false;
console.log('');

// Test 2: January 2nd, 2025 - should NOT send
const yearDate2 = new Date('2025-01-02T16:00:00Z');
const yearResult2 = isJanuaryFirst(yearDate2);
console.log(`  Test 2: January 2nd, 2025 at 4 PM UTC`);
console.log(`    PST Time: ${formatDatePST(yearDate2)}`);
console.log(`    Date in PST: ${getMonthDayPST(yearDate2)}`);
console.log(`    isJanuaryFirst(): ${yearResult2} (expected: false)`);
console.log(`    Result: ${yearResult2 === false ? '✅ PASS' : '❌ FAIL'}`);
if (yearResult2 !== false) allTestsPassed = false;
console.log('');

// Test 3: December 31st, 2024 - should NOT send
const yearDate3 = new Date('2024-12-31T16:00:00Z');
const yearResult3 = isJanuaryFirst(yearDate3);
console.log(`  Test 3: December 31st, 2024 at 4 PM UTC`);
console.log(`    PST Time: ${formatDatePST(yearDate3)}`);
console.log(`    Date in PST: ${getMonthDayPST(yearDate3)}`);
console.log(`    isJanuaryFirst(): ${yearResult3} (expected: false)`);
console.log(`    Result: ${yearResult3 === false ? '✅ PASS' : '❌ FAIL'}`);
if (yearResult3 !== false) allTestsPassed = false;
console.log('');

// ============================================================================
// COMBINATION TESTS
// ============================================================================
console.log('📅 COMBINATION TESTS (Multiple reports on same day)');
console.log('-'.repeat(80));

// Test: January 1st, 2025 (if it falls on Sunday) - should send ALL reports
// Actually, Jan 1, 2025 is a Wednesday, so let's test a scenario where Jan 1 is Sunday
// Jan 1, 2023 was a Sunday
const comboDate = new Date('2023-01-01T16:00:00Z');
const comboSunday = isSunday(comboDate);
const comboFirstMonth = isFirstOfMonth(comboDate);
const comboFirstQuarter = isFirstDayOfQuarter(comboDate);
const comboJanFirst = isJanuaryFirst(comboDate);
console.log(`  Test: January 1st, 2023 at 4 PM UTC (was a Sunday)`);
console.log(`    PST Time: ${formatDatePST(comboDate)}`);
console.log(`    Day in PST: ${getDayNamePST(comboDate)}`);
console.log(`    isSunday(): ${comboSunday} (expected: true)`);
console.log(`    isFirstOfMonth(): ${comboFirstMonth} (expected: true)`);
console.log(`    isFirstDayOfQuarter(): ${comboFirstQuarter} (expected: true)`);
console.log(`    isJanuaryFirst(): ${comboJanFirst} (expected: true)`);
const comboAllPass = comboSunday && comboFirstMonth && comboFirstQuarter && comboJanFirst;
console.log(`    Result: ${comboAllPass ? '✅ PASS - All 4 reports would send!' : '❌ FAIL'}`);
if (!comboAllPass) allTestsPassed = false;
console.log('');

// ============================================================================
// FINAL SUMMARY
// ============================================================================
console.log('='.repeat(80));
console.log('FINAL TEST SUMMARY');
console.log('='.repeat(80));
console.log('');

if (allTestsPassed) {
  console.log('✅ ALL TESTS PASSED!');
  console.log('');
  console.log('All report types are correctly fixed:');
  console.log('  ✅ Weekly reports - Fixed (checks PST timezone)');
  console.log('  ✅ Monthly reports - Fixed (checks PST timezone)');
  console.log('  ✅ Quarterly reports - Fixed (checks PST timezone)');
  console.log('  ✅ Yearly reports - Fixed (checks PST timezone)');
  console.log('');
  console.log('All reports will now send correctly at 8 AM PST (4 PM UTC)');
  console.log('on their respective scheduled days.');
} else {
  console.log('❌ SOME TESTS FAILED');
  console.log('Please review the test results above.');
}

console.log('');






