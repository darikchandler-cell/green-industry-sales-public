"use strict";
/**
 * Date Utility Functions
 *
 * Helper functions for date range calculations (MTD, QTD, YTD, etc.)
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.startOfDay = startOfDay;
exports.endOfDay = endOfDay;
exports.yesterday = yesterday;
exports.lastNDays = lastNDays;
exports.last7Days = last7Days;
exports.monthToDate = monthToDate;
exports.quarterToDate = quarterToDate;
exports.yearToDate = yearToDate;
exports.priorWeek = priorWeek;
exports.priorMonth = priorMonth;
exports.priorQuarter = priorQuarter;
exports.priorYear = priorYear;
exports.priorWeekComparison = priorWeekComparison;
exports.priorMonthComparison = priorMonthComparison;
exports.priorQuarterComparison = priorQuarterComparison;
exports.priorYearComparison = priorYearComparison;
exports.formatDateISO = formatDateISO;
exports.formatDateLong = formatDateLong;
exports.formatDateShort = formatDateShort;
exports.parseDateISO = parseDateISO;
exports.isSunday = isSunday;
exports.isFirstOfMonth = isFirstOfMonth;
exports.isJanuaryFirst = isJanuaryFirst;
exports.isFirstDayOfQuarter = isFirstDayOfQuarter;
/**
 * Get start of day (00:00:00)
 */
function startOfDay(date) {
    var d = new Date(date);
    d.setHours(0, 0, 0, 0);
    return d;
}
/**
 * Get end of day (23:59:59.999)
 */
function endOfDay(date) {
    var d = new Date(date);
    d.setHours(23, 59, 59, 999);
    return d;
}
/**
 * Get yesterday's date range
 */
function yesterday() {
    var today = new Date();
    var yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    return {
        from: startOfDay(yesterday),
        to: endOfDay(yesterday),
    };
}
/**
 * Get last N days date range (including today)
 */
function lastNDays(n) {
    var today = new Date();
    var from = new Date(today);
    from.setDate(from.getDate() - (n - 1));
    return {
        from: startOfDay(from),
        to: endOfDay(today),
    };
}
/**
 * Get last 7 days date range
 */
function last7Days() {
    return lastNDays(7);
}
/**
 * Get Month-to-Date (MTD) date range
 */
function monthToDate(date) {
    if (date === void 0) { date = new Date(); }
    var from = new Date(date.getFullYear(), date.getMonth(), 1);
    return {
        from: startOfDay(from),
        to: endOfDay(date),
    };
}
/**
 * Get Quarter-to-Date (QTD) date range
 */
function quarterToDate(date) {
    if (date === void 0) { date = new Date(); }
    var quarter = Math.floor(date.getMonth() / 3);
    var from = new Date(date.getFullYear(), quarter * 3, 1);
    return {
        from: startOfDay(from),
        to: endOfDay(date),
    };
}
/**
 * Get Year-to-Date (YTD) date range
 */
function yearToDate(date) {
    if (date === void 0) { date = new Date(); }
    var from = new Date(date.getFullYear(), 0, 1);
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
function priorWeek(date) {
    if (date === void 0) { date = new Date(); }
    var d = new Date(date);
    var day = d.getDay(); // 0 = Sunday, 1 = Monday, etc.
    // Calculate days to subtract to get to the most recent Sunday that has COMPLETED
    // If today is Sunday, we want last Sunday (7 days ago)
    // If today is Monday-Saturday, we want the most recent Sunday (0-6 days ago)
    var daysToSubtract = day === 0 ? 7 : day;
    // Get the Sunday that ended the prior week
    var priorSunday = new Date(d);
    priorSunday.setDate(d.getDate() - daysToSubtract);
    priorSunday.setHours(23, 59, 59, 999);
    // Get Monday of that week (6 days before Sunday)
    var monday = new Date(priorSunday);
    monday.setDate(priorSunday.getDate() - 6);
    monday.setHours(0, 0, 0, 0);
    return {
        from: monday,
        to: priorSunday,
    };
}
/**
 * Get prior month
 */
function priorMonth(date) {
    if (date === void 0) { date = new Date(); }
    var d = new Date(date);
    var year = d.getFullYear();
    var month = d.getMonth();
    // First day of current month
    var firstDayCurrent = new Date(year, month, 1);
    // Last day of prior month (day before first day of current)
    var lastDayPrior = new Date(firstDayCurrent);
    lastDayPrior.setDate(0);
    // First day of prior month
    var firstDayPrior = new Date(year, month - 1, 1);
    return {
        from: startOfDay(firstDayPrior),
        to: endOfDay(lastDayPrior),
    };
}
/**
 * Get prior quarter
 */
function priorQuarter(date) {
    if (date === void 0) { date = new Date(); }
    var d = new Date(date);
    var year = d.getFullYear();
    var month = d.getMonth();
    var currentQuarter = Math.floor(month / 3);
    var priorQuarterNum;
    var priorYear = year;
    if (currentQuarter === 0) {
        priorQuarterNum = 3;
        priorYear = year - 1;
    }
    else {
        priorQuarterNum = currentQuarter - 1;
    }
    var startMonth = priorQuarterNum * 3;
    var endMonth = startMonth + 2;
    var from = new Date(priorYear, startMonth, 1);
    var to = new Date(priorYear, endMonth + 1, 0); // Last day of end month
    return {
        from: startOfDay(from),
        to: endOfDay(to),
    };
}
/**
 * Get prior year
 */
function priorYear(date) {
    if (date === void 0) { date = new Date(); }
    var year = date.getFullYear() - 1;
    return {
        from: startOfDay(new Date(year, 0, 1)),
        to: endOfDay(new Date(year, 11, 31)),
    };
}
/**
 * Get week-over-week comparison period (prior week before that)
 */
function priorWeekComparison(date) {
    if (date === void 0) { date = new Date(); }
    var priorWeekRange = priorWeek(date);
    var from = new Date(priorWeekRange.from);
    from.setDate(from.getDate() - 7);
    var to = new Date(priorWeekRange.to);
    to.setDate(to.getDate() - 7);
    return {
        from: startOfDay(from),
        to: endOfDay(to),
    };
}
/**
 * Get month-over-month comparison period (prior month before that)
 */
function priorMonthComparison(date) {
    if (date === void 0) { date = new Date(); }
    var priorMonthRange = priorMonth(date);
    var from = new Date(priorMonthRange.from);
    from.setMonth(from.getMonth() - 1);
    var to = new Date(priorMonthRange.to);
    to.setMonth(to.getMonth() - 1);
    return {
        from: startOfDay(from),
        to: endOfDay(to),
    };
}
/**
 * Get quarter-over-quarter comparison period
 */
function priorQuarterComparison(date) {
    if (date === void 0) { date = new Date(); }
    var priorQuarterRange = priorQuarter(date);
    var from = new Date(priorQuarterRange.from);
    from.setMonth(from.getMonth() - 3);
    var to = new Date(priorQuarterRange.to);
    to.setMonth(to.getMonth() - 3);
    return {
        from: startOfDay(from),
        to: endOfDay(to),
    };
}
/**
 * Get year-over-year comparison period
 */
function priorYearComparison(date) {
    if (date === void 0) { date = new Date(); }
    var priorYearRange = priorYear(date);
    var from = new Date(priorYearRange.from);
    from.setFullYear(from.getFullYear() - 1);
    var to = new Date(priorYearRange.to);
    to.setFullYear(to.getFullYear() - 1);
    return {
        from: startOfDay(from),
        to: endOfDay(to),
    };
}
/**
 * Format date as ISO string (YYYY-MM-DD)
 */
function formatDateISO(date) {
    return date.toISOString().split('T')[0];
}
/**
 * Format date as "Month Day, Year" (e.g., "Nov 4, 2025")
 */
function formatDateLong(date) {
    return date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
}
/**
 * Format date as MM-DD-YY (e.g., "11-04-25")
 */
function formatDateShort(date) {
    var month = String(date.getMonth() + 1).padStart(2, '0');
    var day = String(date.getDate()).padStart(2, '0');
    var year = String(date.getFullYear()).slice(-2);
    return "".concat(month, "-").concat(day, "-").concat(year);
}
/**
 * Parse ISO date string (YYYY-MM-DD) to Date
 */
function parseDateISO(iso) {
    return startOfDay(new Date(iso));
}
/**
 * Check if today is Sunday
 */
function isSunday(date) {
    if (date === void 0) { date = new Date(); }
    return date.getDay() === 0;
}
/**
 * Check if today is the 1st of the month
 */
function isFirstOfMonth(date) {
    if (date === void 0) { date = new Date(); }
    return date.getDate() === 1;
}
/**
 * Check if today is January 1st
 */
function isJanuaryFirst(date) {
    if (date === void 0) { date = new Date(); }
    return date.getMonth() === 0 && date.getDate() === 1;
}
/**
 * Check if today is the first day of a quarter
 */
function isFirstDayOfQuarter(date) {
    if (date === void 0) { date = new Date(); }
    var month = date.getMonth();
    return date.getDate() === 1 && (month === 0 || month === 3 || month === 6 || month === 9);
}
