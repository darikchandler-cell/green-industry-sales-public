"use strict";
/**
 * Sales Tax Reports
 *
 * Generates sales tax reports by country and state for specified periods.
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.getTaxReport = getTaxReport;
var db_js_1 = require("../db.js");
var geographic_js_1 = require("../utils/geographic.js");
/**
 * Get sales tax report by country and state
 */
function getTaxReport(dateRange) {
    return __awaiter(this, void 0, void 0, function () {
        var from, to, totals, totalTax, totalRevenue, averageTaxRate, byCountry, byState, normalizedByCountryMap, normalizedByStateMap;
        var _a, _b;
        return __generator(this, function (_c) {
            switch (_c.label) {
                case 0:
                    from = dateRange.from.toISOString().split('T')[0];
                    to = dateRange.to.toISOString().split('T')[0];
                    return [4 /*yield*/, (0, db_js_1.query)("SELECT\n      COALESCE(SUM(o.total_tax), 0) as total_tax,\n      COALESCE(SUM(oi.line_total), 0) as total_revenue\n    FROM orders o\n    JOIN order_items oi ON oi.order_id = o.id\n    WHERE o.placed_at >= $1::date\n      AND o.placed_at <= $2::date", [from, to])];
                case 1:
                    totals = _c.sent();
                    totalTax = parseFloat(((_a = totals[0]) === null || _a === void 0 ? void 0 : _a.total_tax) || '0');
                    totalRevenue = parseFloat(((_b = totals[0]) === null || _b === void 0 ? void 0 : _b.total_revenue) || '0');
                    averageTaxRate = totalRevenue > 0 ? (totalTax / totalRevenue) * 100 : 0;
                    return [4 /*yield*/, (0, db_js_1.query)("SELECT\n      o.shipping_country as country,\n      COUNT(DISTINCT o.id) as order_count,\n      COALESCE(SUM(oi.line_total), 0) as revenue,\n      COALESCE(SUM(o.total_tax), 0) as tax_collected\n    FROM orders o\n    JOIN order_items oi ON oi.order_id = o.id\n    WHERE o.placed_at >= $1::date\n      AND o.placed_at <= $2::date\n      AND o.shipping_country IS NOT NULL\n    GROUP BY o.shipping_country\n    ORDER BY tax_collected DESC", [from, to])];
                case 2:
                    byCountry = _c.sent();
                    return [4 /*yield*/, (0, db_js_1.query)("SELECT\n      o.shipping_country as country,\n      o.shipping_state as state,\n      COUNT(DISTINCT o.id) as order_count,\n      COALESCE(SUM(oi.line_total), 0) as revenue,\n      COALESCE(SUM(o.total_tax), 0) as tax_collected\n    FROM orders o\n    JOIN order_items oi ON oi.order_id = o.id\n    WHERE o.placed_at >= $1::date\n      AND o.placed_at <= $2::date\n      AND o.shipping_country IS NOT NULL\n      AND o.shipping_state IS NOT NULL\n    GROUP BY o.shipping_country, o.shipping_state\n    ORDER BY tax_collected DESC", [from, to])];
                case 3:
                    byState = _c.sent();
                    normalizedByCountryMap = byCountry.reduce(function (acc, row) {
                        var country = (0, geographic_js_1.normalizeCountry)(row.country);
                        if (!acc[country]) {
                            acc[country] = { orderCount: 0, revenue: 0, taxCollected: 0 };
                        }
                        acc[country].orderCount += parseInt(row.order_count || '0');
                        acc[country].revenue += parseFloat(row.revenue || '0');
                        acc[country].taxCollected += parseFloat(row.tax_collected || '0');
                        return acc;
                    }, {});
                    normalizedByStateMap = byState.reduce(function (acc, row) {
                        var country = (0, geographic_js_1.normalizeCountry)(row.country);
                        var state = (0, geographic_js_1.normalizeState)(row.state, country);
                        var key = "".concat(country, "|").concat(state);
                        if (!acc[key]) {
                            acc[key] = { country: country, state: state, orderCount: 0, revenue: 0, taxCollected: 0 };
                        }
                        acc[key].orderCount += parseInt(row.order_count || '0');
                        acc[key].revenue += parseFloat(row.revenue || '0');
                        acc[key].taxCollected += parseFloat(row.tax_collected || '0');
                        return acc;
                    }, {});
                    return [2 /*return*/, {
                            totalTax: totalTax,
                            totalRevenue: totalRevenue,
                            averageTaxRate: averageTaxRate,
                            byCountry: Object.entries(normalizedByCountryMap)
                                .map(function (_a) {
                                var country = _a[0], data = _a[1];
                                var taxPercent = data.revenue > 0 ? (data.taxCollected / data.revenue) * 100 : 0;
                                return {
                                    country: country,
                                    state: null,
                                    orderCount: data.orderCount,
                                    revenue: data.revenue,
                                    taxCollected: data.taxCollected,
                                    taxPercent: taxPercent,
                                };
                            })
                                .sort(function (a, b) { return b.taxCollected - a.taxCollected; }),
                            byState: Object.values(normalizedByStateMap)
                                .map(function (data) {
                                var taxPercent = data.revenue > 0 ? (data.taxCollected / data.revenue) * 100 : 0;
                                return {
                                    country: data.country,
                                    state: data.state,
                                    orderCount: data.orderCount,
                                    revenue: data.revenue,
                                    taxCollected: data.taxCollected,
                                    taxPercent: taxPercent,
                                };
                            })
                                .sort(function (a, b) { return b.taxCollected - a.taxCollected; }),
                        }];
            }
        });
    });
}
