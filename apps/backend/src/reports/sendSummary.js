"use strict";
/**
 * Summary Email Lambda Handler
 *
 * Determines which report to send based on the current date and sends it.
 *
 * Schedule (8 AM PST / 4 PM UTC):
 * - Weekly: Sundays at 8 AM PST for prior week
 * - Monthly: 1st of month at 8 AM PST for prior month
 * - Quarterly: 1st day of quarter at 8 AM PST for prior quarter
 * - Yearly: January 1st at 8 AM PST for prior year
 *
 * All reports include WoW, MoM, YoY, QoQ comparisons when applicable.
 */
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __generator = (this && this.__generator) || function (thisArg, body) {
    var _ = { label: 0, sent: function() { if (t[0] & 1) throw t[1]; return t[1]; }, trys: [], ops: [] }, f, y, t, g = Object.create((typeof Iterator === "function" ? Iterator : Object).prototype);
    return g.next = verb(0), g["throw"] = verb(1), g["return"] = verb(2), typeof Symbol === "function" && (g[Symbol.iterator] = function() { return this; }), g;
    function verb(n) { return function (v) { return step([n, v]); }; }
    function step(op) {
        if (f) throw new TypeError("Generator is already executing.");
        while (g && (g = 0, op[0] && (_ = 0)), _) try {
            if (f = 1, y && (t = op[0] & 2 ? y["return"] : op[0] ? y["throw"] || ((t = y["return"]) && t.call(y), 0) : y.next) && !(t = t.call(y, op[1])).done) return t;
            if (y = 0, t) op = [op[0] & 2, t.value];
            switch (op[0]) {
                case 0: case 1: t = op; break;
                case 4: _.label++; return { value: op[1], done: false };
                case 5: _.label++; y = op[1]; op = [0]; continue;
                case 7: op = _.ops.pop(); _.trys.pop(); continue;
                default:
                    if (!(t = _.trys, t = t.length > 0 && t[t.length - 1]) && (op[0] === 6 || op[0] === 2)) { _ = 0; continue; }
                    if (op[0] === 3 && (!t || (op[1] > t[0] && op[1] < t[3]))) { _.label = op[1]; break; }
                    if (op[0] === 6 && _.label < t[1]) { _.label = t[1]; t = op; break; }
                    if (t && _.label < t[2]) { _.label = t[2]; _.ops.push(op); break; }
                    if (t[2]) _.ops.pop();
                    _.trys.pop(); continue;
            }
            op = body.call(thisArg, _);
        } catch (e) { op = [6, e]; y = 0; } finally { f = t = 0; }
        if (op[0] & 5) throw op[1]; return { value: op[0] ? op[1] : void 0, done: true };
    }
};
var _a;
Object.defineProperty(exports, "__esModule", { value: true });
exports.handler = handler;
// Load .env file for local development
if (process.env.NODE_ENV !== 'production') {
    try {
        var config = (await Promise.resolve().then(function () { return require('dotenv'); })).config;
        config({ path: '.env' });
    }
    catch (_b) {
        // dotenv not available, skip
    }
}
var config_js_1 = require("../config.js");
var db_js_1 = require("../db.js");
var sendEmail_js_1 = require("../email/sendEmail.js");
var logger_js_1 = require("../utils/logger.js");
var dates_js_1 = require("../utils/dates.js");
var summaryQueries_js_1 = require("./summaryQueries.js");
var buildSummaryEmail_js_1 = require("./buildSummaryEmail.js");
function sendWeeklyReport() {
    return __awaiter(this, void 0, void 0, function () {
        var log, dateRange, comparisonRange, report, _a, html, text, config;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    log = logger_js_1.logger.child({ reportType: 'weekly' });
                    log.info('Generating weekly report');
                    dateRange = (0, dates_js_1.priorWeek)();
                    comparisonRange = (0, dates_js_1.priorWeekComparison)();
                    return [4 /*yield*/, (0, summaryQueries_js_1.getPeriodReport)('Weekly', dateRange, comparisonRange, true // Include tax report
                        )];
                case 1:
                    report = _b.sent();
                    return [4 /*yield*/, (0, buildSummaryEmail_js_1.buildSummaryEmail)(report)];
                case 2:
                    _a = _b.sent(), html = _a.html, text = _a.text;
                    config = (0, config_js_1.loadConfig)();
                    return [4 /*yield*/, (0, sendEmail_js_1.sendEmail)(config.summaryEmailTo, "Weekly Sales Report - ".concat((0, dates_js_1.formatDateShort)(dateRange.from), " to ").concat((0, dates_js_1.formatDateShort)(dateRange.to)), html, text, config.alertEmailFrom)];
                case 3:
                    _b.sent();
                    log.info('Weekly report sent');
                    return [2 /*return*/];
            }
        });
    });
}
function sendMonthlyReport() {
    return __awaiter(this, void 0, void 0, function () {
        var log, dateRange, comparisonRange, report, _a, html, text, config;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    log = logger_js_1.logger.child({ reportType: 'monthly' });
                    log.info('Generating monthly report');
                    dateRange = (0, dates_js_1.priorMonth)();
                    comparisonRange = (0, dates_js_1.priorMonthComparison)();
                    return [4 /*yield*/, (0, summaryQueries_js_1.getPeriodReport)('Monthly', dateRange, comparisonRange, true // Include tax report
                        )];
                case 1:
                    report = _b.sent();
                    return [4 /*yield*/, (0, buildSummaryEmail_js_1.buildSummaryEmail)(report)];
                case 2:
                    _a = _b.sent(), html = _a.html, text = _a.text;
                    config = (0, config_js_1.loadConfig)();
                    return [4 /*yield*/, (0, sendEmail_js_1.sendEmail)(config.summaryEmailTo, "Monthly Sales Report - ".concat((0, dates_js_1.formatDateShort)(dateRange.from), " to ").concat((0, dates_js_1.formatDateShort)(dateRange.to)), html, text, config.alertEmailFrom)];
                case 3:
                    _b.sent();
                    log.info('Monthly report sent');
                    return [2 /*return*/];
            }
        });
    });
}
function sendQuarterlyReport() {
    return __awaiter(this, void 0, void 0, function () {
        var log, dateRange, comparisonRange, report, _a, html, text, config;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    log = logger_js_1.logger.child({ reportType: 'quarterly' });
                    log.info('Generating quarterly report');
                    dateRange = (0, dates_js_1.priorQuarter)();
                    comparisonRange = (0, dates_js_1.priorQuarterComparison)();
                    return [4 /*yield*/, (0, summaryQueries_js_1.getPeriodReport)('Quarterly', dateRange, comparisonRange, true // Include tax report
                        )];
                case 1:
                    report = _b.sent();
                    return [4 /*yield*/, (0, buildSummaryEmail_js_1.buildSummaryEmail)(report)];
                case 2:
                    _a = _b.sent(), html = _a.html, text = _a.text;
                    config = (0, config_js_1.loadConfig)();
                    return [4 /*yield*/, (0, sendEmail_js_1.sendEmail)(config.summaryEmailTo, "Quarterly Sales Report - ".concat((0, dates_js_1.formatDateShort)(dateRange.from), " to ").concat((0, dates_js_1.formatDateShort)(dateRange.to)), html, text, config.alertEmailFrom)];
                case 3:
                    _b.sent();
                    log.info('Quarterly report sent');
                    return [2 /*return*/];
            }
        });
    });
}
function sendYearlyReport() {
    return __awaiter(this, void 0, void 0, function () {
        var log, dateRange, comparisonRange, report, _a, html, text, config;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    log = logger_js_1.logger.child({ reportType: 'yearly' });
                    log.info('Generating yearly report');
                    dateRange = (0, dates_js_1.priorYear)();
                    comparisonRange = (0, dates_js_1.priorYearComparison)();
                    return [4 /*yield*/, (0, summaryQueries_js_1.getPeriodReport)('Yearly', dateRange, comparisonRange, true // Include tax report
                        )];
                case 1:
                    report = _b.sent();
                    return [4 /*yield*/, (0, buildSummaryEmail_js_1.buildSummaryEmail)(report)];
                case 2:
                    _a = _b.sent(), html = _a.html, text = _a.text;
                    config = (0, config_js_1.loadConfig)();
                    return [4 /*yield*/, (0, sendEmail_js_1.sendEmail)(config.summaryEmailTo, "Yearly Sales Report - ".concat((0, dates_js_1.formatDateShort)(dateRange.from), " to ").concat((0, dates_js_1.formatDateShort)(dateRange.to)), html, text, config.alertEmailFrom)];
                case 3:
                    _b.sent();
                    log.info('Yearly report sent');
                    return [2 /*return*/];
            }
        });
    });
}
function handler() {
    return __awaiter(this, void 0, void 0, function () {
        var log, syncLogId, config, now, reports, error_1;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    log = logger_js_1.logger.child({ runType: 'summary_email' });
                    syncLogId = null;
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 13, , 16]);
                    log.info('Starting summary email generation');
                    config = (0, config_js_1.loadConfig)();
                    (0, db_js_1.initDatabase)(config.databaseUrl);
                    return [4 /*yield*/, (0, db_js_1.createSyncLog)('summary_email')];
                case 2:
                    syncLogId = _a.sent();
                    now = new Date();
                    reports = [];
                    if (!(0, dates_js_1.isSunday)(now)) return [3 /*break*/, 4];
                    return [4 /*yield*/, sendWeeklyReport()];
                case 3:
                    _a.sent();
                    reports.push('weekly');
                    _a.label = 4;
                case 4:
                    if (!(0, dates_js_1.isFirstOfMonth)(now)) return [3 /*break*/, 9];
                    return [4 /*yield*/, sendMonthlyReport()];
                case 5:
                    _a.sent();
                    reports.push('monthly');
                    if (!(0, dates_js_1.isFirstDayOfQuarter)(now)) return [3 /*break*/, 7];
                    return [4 /*yield*/, sendQuarterlyReport()];
                case 6:
                    _a.sent();
                    reports.push('quarterly');
                    _a.label = 7;
                case 7:
                    if (!(0, dates_js_1.isJanuaryFirst)(now)) return [3 /*break*/, 9];
                    return [4 /*yield*/, sendYearlyReport()];
                case 8:
                    _a.sent();
                    reports.push('yearly');
                    _a.label = 9;
                case 9:
                    if (!(reports.length === 0)) return [3 /*break*/, 11];
                    log.info('No reports scheduled for today');
                    return [4 /*yield*/, (0, db_js_1.updateSyncLog)(syncLogId, 'success', {
                            message: 'No reports scheduled for today',
                            date: now.toISOString(),
                        })];
                case 10:
                    _a.sent();
                    return [2 /*return*/, {
                            statusCode: 200,
                            body: JSON.stringify({
                                success: true,
                                message: 'No reports scheduled for today',
                            }),
                        }];
                case 11: return [4 /*yield*/, (0, db_js_1.updateSyncLog)(syncLogId, 'success', {
                        reports: reports,
                        date: now.toISOString(),
                    })];
                case 12:
                    _a.sent();
                    log.info('Summary emails sent', { reports: reports });
                    return [2 /*return*/, {
                            statusCode: 200,
                            body: JSON.stringify({
                                success: true,
                                reports: reports,
                            }),
                        }];
                case 13:
                    error_1 = _a.sent();
                    log.error('Summary email failed', error_1);
                    if (!syncLogId) return [3 /*break*/, 15];
                    return [4 /*yield*/, (0, db_js_1.updateSyncLog)(syncLogId, 'failed', {
                            error: error_1 instanceof Error ? error_1.message : 'Unknown error',
                        })];
                case 14:
                    _a.sent();
                    _a.label = 15;
                case 15: return [2 /*return*/, {
                        statusCode: 500,
                        body: JSON.stringify({
                            success: false,
                            error: error_1 instanceof Error ? error_1.message : 'Unknown error',
                        }),
                    }];
                case 16: return [2 /*return*/];
            }
        });
    });
}
// For local testing
if (import.meta.url === "file://".concat(process.argv[1]) || ((_a = process.argv[1]) === null || _a === void 0 ? void 0 : _a.endsWith('sendSummary.ts'))) {
    handler()
        .then(function (result) {
        console.log(JSON.stringify(result, null, 2));
        process.exit(result.statusCode === 200 ? 0 : 1);
    })
        .catch(function (error) {
        console.error('Fatal error:', error);
        process.exit(1);
    });
}
