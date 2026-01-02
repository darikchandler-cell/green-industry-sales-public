"use strict";
/**
 * Monitoring & Alerting System
 *
 * Sends beautiful Tailwind-style alert emails for system issues
 */
var __assign = (this && this.__assign) || function () {
    __assign = Object.assign || function(t) {
        for (var s, i = 1, n = arguments.length; i < n; i++) {
            s = arguments[i];
            for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p))
                t[p] = s[p];
        }
        return t;
    };
    return __assign.apply(this, arguments);
};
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendAlert = sendAlert;
exports.sendCriticalAlert = sendCriticalAlert;
exports.sendWarningAlert = sendWarningAlert;
exports.sendInfoAlert = sendInfoAlert;
exports.sendSyncFailureAlert = sendSyncFailureAlert;
exports.sendDatabaseFailureAlert = sendDatabaseFailureAlert;
exports.sendHighErrorRateAlert = sendHighErrorRateAlert;
exports.sendCostAlert = sendCostAlert;
var sendEmail_js_1 = require("../email/sendEmail.js");
var buildAlertEmail_js_1 = require("../email/buildAlertEmail.js");
var config_js_1 = require("../config.js");
var logger_js_1 = require("../utils/logger.js");
var ALERT_EMAIL = 'alerts@hollowventures.com';
/**
 * Send a system alert
 */
function sendAlert(alert) {
    return __awaiter(this, void 0, void 0, function () {
        var log, config, alertData, _a, html, text, error_1;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    log = logger_js_1.logger.child({ operation: 'send_alert', severity: alert.severity });
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 3, , 4]);
                    config = (0, config_js_1.loadConfig)();
                    alertData = __assign(__assign({}, alert), { timestamp: new Date() });
                    _a = (0, buildAlertEmail_js_1.buildAlertEmail)(alertData), html = _a.html, text = _a.text;
                    return [4 /*yield*/, (0, sendEmail_js_1.sendEmail)([ALERT_EMAIL], "[".concat(alert.severity.toUpperCase(), "] ").concat(alert.title, " - Revnitic Alerts"), html, text, config.alertEmailFrom, undefined, 'Revnitic Alerts')];
                case 2:
                    _b.sent();
                    log.info('Alert sent successfully', { title: alert.title, severity: alert.severity });
                    return [3 /*break*/, 4];
                case 3:
                    error_1 = _b.sent();
                    log.error('Failed to send alert', error_1);
                    return [3 /*break*/, 4];
                case 4: return [2 /*return*/];
            }
        });
    });
}
/**
 * Send critical alert (system down, data loss, etc.)
 */
function sendCriticalAlert(title, message, details, actionUrl) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, sendAlert({
                        severity: 'critical',
                        title: title,
                        message: message,
                        details: details,
                        actionUrl: actionUrl,
                        actionText: 'View Details',
                    })];
                case 1:
                    _a.sent();
                    return [2 /*return*/];
            }
        });
    });
}
/**
 * Send warning alert (degraded performance, sync issues, etc.)
 */
function sendWarningAlert(title, message, details, actionUrl) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, sendAlert({
                        severity: 'warning',
                        title: title,
                        message: message,
                        details: details,
                        actionUrl: actionUrl,
                        actionText: 'View Details',
                    })];
                case 1:
                    _a.sent();
                    return [2 /*return*/];
            }
        });
    });
}
/**
 * Send info alert (maintenance, updates, etc.)
 */
function sendInfoAlert(title, message, details, actionUrl) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, sendAlert({
                        severity: 'info',
                        title: title,
                        message: message,
                        details: details,
                        actionUrl: actionUrl,
                        actionText: 'View Details',
                    })];
                case 1:
                    _a.sent();
                    return [2 /*return*/];
            }
        });
    });
}
/**
 * Alert for sync failures
 */
function sendSyncFailureAlert(storeName, platform, errorCount, totalOrders, errors) {
    return __awaiter(this, void 0, void 0, function () {
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0: return [4 /*yield*/, sendWarningAlert("Order Sync Failed: ".concat(storeName), "Failed to sync orders from ".concat(storeName, " (").concat(platform, "). ").concat(errorCount, " errors occurred."), [
                        { label: 'Store', value: storeName },
                        { label: 'Platform', value: platform },
                        { label: 'Errors', value: errorCount },
                        { label: 'Orders Processed', value: totalOrders },
                        { label: 'Sample Error', value: ((_a = errors[0]) === null || _a === void 0 ? void 0 : _a.substring(0, 100)) || 'N/A' },
                    ])];
                case 1:
                    _b.sent();
                    return [2 /*return*/];
            }
        });
    });
}
/**
 * Alert for database connection failures
 */
function sendDatabaseFailureAlert(error) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, sendCriticalAlert('Database Connection Failed', 'Unable to connect to the database. All operations are blocked.', [
                        { label: 'Error', value: error.message },
                        { label: 'Time', value: new Date().toISOString() },
                    ])];
                case 1:
                    _a.sent();
                    return [2 /*return*/];
            }
        });
    });
}
/**
 * Alert for high error rate
 */
function sendHighErrorRateAlert(errorRate, threshold, timeWindow) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, sendWarningAlert('High Error Rate Detected', "Error rate (".concat(errorRate.toFixed(1), "%) exceeds threshold (").concat(threshold, "%) over the last ").concat(timeWindow, "."), [
                        { label: 'Current Error Rate', value: "".concat(errorRate.toFixed(1), "%") },
                        { label: 'Threshold', value: "".concat(threshold, "%") },
                        { label: 'Time Window', value: timeWindow },
                    ])];
                case 1:
                    _a.sent();
                    return [2 /*return*/];
            }
        });
    });
}
/**
 * Alert for cost threshold exceeded
 */
function sendCostAlert(currentCost, budget, period) {
    return __awaiter(this, void 0, void 0, function () {
        var percentUsed;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    percentUsed = (currentCost / budget) * 100;
                    return [4 /*yield*/, sendWarningAlert('AWS Cost Budget Alert', "Current AWS costs ($".concat(currentCost.toFixed(2), ") have reached ").concat(percentUsed.toFixed(0), "% of the monthly budget ($").concat(budget, ")."), [
                            { label: 'Current Cost', value: "$".concat(currentCost.toFixed(2)) },
                            { label: 'Budget', value: "$".concat(budget) },
                            { label: 'Percent Used', value: "".concat(percentUsed.toFixed(1), "%") },
                            { label: 'Period', value: period },
                        ], 'https://console.aws.amazon.com/cost-management/home')];
                case 1:
                    _a.sent();
                    return [2 /*return*/];
            }
        });
    });
}
