"use strict";
/**
 * Sales Summary Queries
 *
 * Functions to query sales data and calculate comparisons (WoW, MoM, YoY, QoQ)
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
exports.computeMarginDollars = computeMarginDollars;
exports.getSalesMetrics = getSalesMetrics;
exports.getTopSKUs = getTopSKUs;
exports.getTopStores = getTopStores;
exports.calculateComparison = calculateComparison;
exports.getPeriodReport = getPeriodReport;
exports.getSalesByBrand = getSalesByBrand;
exports.getSalesByCategory = getSalesByCategory;
exports.getTopBrands = getTopBrands;
exports.getTopCategories = getTopCategories;
var db_js_1 = require("../db.js");
/**
 * Pure margin calculation helper (shared with tests)
 */
function computeMarginDollars(_a) {
    var grossProfit = _a.grossProfit, shippingProfit = _a.shippingProfit, returnCost = _a.returnCost, platformFees = _a.platformFees, paymentProcessingFees = _a.paymentProcessingFees, monthlyOperationalCosts = _a.monthlyOperationalCosts, infrastructureCosts = _a.infrastructureCosts, customOrdersRevenue = _a.customOrdersRevenue, totalRevenue = _a.totalRevenue, includePlatformFees = _a.includePlatformFees;
    var platformFeesForMargin = includePlatformFees ? platformFees : 0;
    var marginDollars = grossProfit +
        shippingProfit -
        returnCost -
        platformFeesForMargin -
        paymentProcessingFees -
        monthlyOperationalCosts -
        infrastructureCosts +
        customOrdersRevenue;
    if (totalRevenue === 0) {
        marginDollars = 0;
    }
    return marginDollars;
}
/**
 * Get sales metrics for a date range
 * Includes margin calculations with shipping costs
 */
function getSalesMetrics(dateRange, options) {
    return __awaiter(this, void 0, void 0, function () {
        var from, to, includePlatformFees, result, row, revenue, customOrdersRevenue, totalRevenue, grossProfit, shippingCost, returnCost, shippingRevenue, shippingProfit, platformFees, paymentProcessingFees, monthlyOperationalCosts, adSpend, infraResult, infrastructureCosts, totalShippingCosts, marginDollars, marginPercent, grossProfitPercent, netProfit, netProfitPercent, roi, roas;
        var _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    from = dateRange.from.toISOString();
                    to = dateRange.to.toISOString();
                    includePlatformFees = ((options === null || options === void 0 ? void 0 : options.includePlatformFees) !== undefined) ? options.includePlatformFees : true;
                    return [4 /*yield*/, (0, db_js_1.query)("SELECT\n      COALESCE(SUM(oi.line_total), 0) as revenue,\n      COALESCE((\n        SELECT SUM(total_customer_paid)\n        FROM custom_orders\n        WHERE placed_at >= $1::timestamp AND placed_at <= $2::timestamp\n          AND status = 'paid'\n      ), 0) as custom_orders_revenue,\n      COALESCE(SUM(oi.line_total) - SUM(\n        get_lowest_cogs_for_sku(oi.normalized_sku, o.placed_at) * oi.quantity\n      ), 0) as gross_profit,\n      COALESCE(SUM(COALESCE(o.shipping_cost_actual, 0)), 0) as shipping_cost,\n      COALESCE(SUM(COALESCE(o.return_cost, 0)), 0) as return_cost,\n      COALESCE(SUM(COALESCE(o.total_shipping, 0)), 0) as shipping_revenue,\n      COALESCE(SUM(COALESCE(o.shipping_profit, 0)), 0) as shipping_profit,\n      -- Platform fees: 15% for Walmart and Amazon orders\n      COALESCE(SUM(\n        CASE \n          WHEN s.platform IN ('walmart', 'amazon') THEN oi.line_total * 0.15\n          ELSE 0\n        END\n      ), 0) as platform_fees,\n      COALESCE(SUM(COALESCE(o.payment_processing_fee, 0)), 0) as payment_processing_fees,\n      COALESCE((\n        SELECT SUM(amount)\n        FROM monthly_operational_costs\n        WHERE month >= DATE_TRUNC('month', $1::timestamp::date) AND month <= DATE_TRUNC('month', $2::timestamp::date) + INTERVAL '1 month' - INTERVAL '1 day'\n      ), 0) as monthly_operational_costs,\n      COALESCE(SUM(oi.quantity), 0) as units_sold,\n      COUNT(DISTINCT o.id) as order_count,\n      COALESCE((\n        SELECT COUNT(*)\n        FROM custom_orders\n        WHERE placed_at >= $1::timestamp AND placed_at <= $2::timestamp\n          AND status = 'paid'\n      ), 0) as custom_order_count,\n      COUNT(DISTINCT CASE \n        WHEN o.status IN ('completed', 'processing', 'shipped', 'delivered', 'success', 'successful', 'paid') \n        THEN o.id \n      END) as successful_orders,\n      COUNT(DISTINCT CASE \n        WHEN o.status IN ('refunded', 'refund', 'cancelled', 'canceled', 'returned') \n        THEN o.id \n      END) as refunded_orders,\n      COALESCE(SUM(CASE \n        WHEN o.status IN ('completed', 'processing', 'shipped', 'delivered', 'success', 'successful', 'paid') \n        THEN oi.line_total \n        ELSE 0 \n      END), 0) as successful_revenue,\n      COALESCE(SUM(CASE \n        WHEN o.status IN ('refunded', 'refund', 'cancelled', 'canceled', 'returned') \n        THEN oi.line_total \n        ELSE 0 \n      END), 0) as refunded_revenue,\n      COALESCE((\n        SELECT SUM(spend)\n        FROM google_ads_spend\n        WHERE date >= $1::timestamp::date AND date <= $2::timestamp::date\n      ), 0) as ad_spend\n    FROM orders o\n    JOIN order_items oi ON oi.order_id = o.id\n    JOIN stores s ON s.id = o.store_id\n    WHERE o.placed_at >= $1::timestamp\n      AND o.placed_at <= $2::timestamp\n      AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled', 'refunded', 'refund', 'returned')", [from, to])];
                case 1:
                    result = _b.sent();
                    row = result[0];
                    revenue = parseFloat((row === null || row === void 0 ? void 0 : row.revenue) || '0');
                    customOrdersRevenue = parseFloat((row === null || row === void 0 ? void 0 : row.custom_orders_revenue) || '0');
                    totalRevenue = revenue + customOrdersRevenue;
                    grossProfit = parseFloat((row === null || row === void 0 ? void 0 : row.gross_profit) || '0');
                    shippingCost = parseFloat((row === null || row === void 0 ? void 0 : row.shipping_cost) || '0');
                    returnCost = parseFloat((row === null || row === void 0 ? void 0 : row.return_cost) || '0');
                    shippingRevenue = parseFloat((row === null || row === void 0 ? void 0 : row.shipping_revenue) || '0');
                    shippingProfit = parseFloat((row === null || row === void 0 ? void 0 : row.shipping_profit) || '0');
                    platformFees = parseFloat((row === null || row === void 0 ? void 0 : row.platform_fees) || '0');
                    paymentProcessingFees = parseFloat((row === null || row === void 0 ? void 0 : row.payment_processing_fees) || '0');
                    monthlyOperationalCosts = parseFloat((row === null || row === void 0 ? void 0 : row.monthly_operational_costs) || '0');
                    adSpend = parseFloat((row === null || row === void 0 ? void 0 : row.ad_spend) || '0');
                    return [4 /*yield*/, (0, db_js_1.query)("SELECT COALESCE(SUM(amount_usd), 0) as total_usd\n       FROM infrastructure_costs\n       WHERE month >= DATE_TRUNC('month', $1::timestamp::date)\n         AND month <= DATE_TRUNC('month', $2::timestamp::date) + INTERVAL '1 month' - INTERVAL '1 day'", [from, to])];
                case 2:
                    infraResult = _b.sent();
                    infrastructureCosts = parseFloat(((_a = infraResult[0]) === null || _a === void 0 ? void 0 : _a.total_usd) || '0');
                    totalShippingCosts = shippingCost + returnCost;
                    marginDollars = computeMarginDollars({
                        grossProfit: grossProfit,
                        shippingProfit: shippingProfit,
                        returnCost: returnCost,
                        platformFees: platformFees,
                        paymentProcessingFees: paymentProcessingFees,
                        monthlyOperationalCosts: monthlyOperationalCosts,
                        infrastructureCosts: infrastructureCosts,
                        customOrdersRevenue: customOrdersRevenue,
                        totalRevenue: totalRevenue,
                        includePlatformFees: includePlatformFees
                    });
                    marginPercent = totalRevenue > 0 ? (marginDollars / totalRevenue) * 100 : 0;
                    grossProfitPercent = revenue > 0 ? (grossProfit / revenue) * 100 : 0;
                    netProfit = marginDollars - adSpend;
                    netProfitPercent = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;
                    roi = adSpend > 0 ? (netProfit / adSpend) * 100 : 0;
                    roas = adSpend > 0 ? totalRevenue / adSpend : 0;
                    return [2 /*return*/, {
                            revenue: revenue,
                            customOrdersRevenue: customOrdersRevenue,
                            totalRevenue: totalRevenue,
                            grossProfit: grossProfit,
                            grossProfitPercent: grossProfitPercent,
                            platformFees: platformFees,
                            paymentProcessingFees: paymentProcessingFees,
                            monthlyOperationalCosts: monthlyOperationalCosts,
                            infrastructureCosts: infrastructureCosts,
                            marginDollars: marginDollars,
                            marginPercent: marginPercent,
                            shippingCost: shippingCost,
                            returnCost: returnCost,
                            totalShippingCosts: shippingCost + returnCost,
                            shippingRevenue: shippingRevenue,
                            shippingProfit: shippingProfit,
                            adSpend: adSpend,
                            netProfit: netProfit,
                            netProfitPercent: netProfitPercent,
                            roi: roi,
                            roas: roas,
                            unitsSold: parseInt((row === null || row === void 0 ? void 0 : row.units_sold) || '0'),
                            orderCount: parseInt((row === null || row === void 0 ? void 0 : row.order_count) || '0'),
                            customOrderCount: parseInt((row === null || row === void 0 ? void 0 : row.custom_order_count) || '0'),
                            successfulOrders: parseInt((row === null || row === void 0 ? void 0 : row.successful_orders) || '0'),
                            refundedOrders: parseInt((row === null || row === void 0 ? void 0 : row.refunded_orders) || '0'),
                            successfulRevenue: parseFloat((row === null || row === void 0 ? void 0 : row.successful_revenue) || '0'),
                            refundedRevenue: parseFloat((row === null || row === void 0 ? void 0 : row.refunded_revenue) || '0'),
                        }];
            }
        });
    });
}
/**
 * Get top SKUs for a date range
 */
function getTopSKUs(dateRange_1) {
    return __awaiter(this, arguments, void 0, function (dateRange, limit) {
        var from, to, result;
        if (limit === void 0) { limit = 10; }
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    from = dateRange.from.toISOString().split('T')[0];
                    to = dateRange.to.toISOString().split('T')[0];
                    return [4 /*yield*/, (0, db_js_1.query)("SELECT\n      oi.normalized_sku,\n      MAX(sc.title) as title,\n      SUM(oi.line_total) as revenue,\n      SUM(oi.quantity) as units_sold,\n      SUM(oi.line_total) - SUM(\n        get_lowest_cogs_for_sku(oi.normalized_sku, o.placed_at) * oi.quantity\n      ) as gross_profit,\n      SUM(COALESCE(o.shipping_profit, 0)) / COUNT(DISTINCT o.id) as shipping_profit\n    FROM orders o\n    JOIN order_items oi ON oi.order_id = o.id\n    LEFT JOIN sku_catalog sc ON sc.normalized_sku = oi.normalized_sku\n    WHERE o.placed_at >= $1::timestamp\n      AND o.placed_at <= $2::timestamp\n      AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled')\n    GROUP BY oi.normalized_sku\n    ORDER BY revenue DESC\n    LIMIT $3", [from, to, limit])];
                case 1:
                    result = _a.sent();
                    return [2 /*return*/, result.map(function (row) {
                            var revenue = parseFloat(row.revenue || '0');
                            var grossProfit = parseFloat(row.gross_profit || '0');
                            var shippingProfit = parseFloat(row.shipping_profit || '0');
                            // Gross margin = grossProfit + shippingProfit (excludes platform fees, payment processing, etc.)
                            var grossMarginDollars = grossProfit + shippingProfit;
                            var grossMarginPercent = revenue > 0 ? (grossMarginDollars / revenue) * 100 : 0;
                            return {
                                normalizedSku: row.normalized_sku,
                                title: row.title,
                                revenue: revenue,
                                unitsSold: parseInt(row.units_sold || '0'),
                                grossProfit: grossProfit,
                                grossMarginDollars: grossMarginDollars,
                                grossMarginPercent: grossMarginPercent,
                            };
                        })];
            }
        });
    });
}
/**
 * Get top stores for a date range
 */
function getTopStores(dateRange_1) {
    return __awaiter(this, arguments, void 0, function (dateRange, limit) {
        var from, to, result;
        if (limit === void 0) { limit = 10; }
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    from = dateRange.from.toISOString().split('T')[0];
                    to = dateRange.to.toISOString().split('T')[0];
                    return [4 /*yield*/, (0, db_js_1.query)("SELECT\n      s.code as store_code,\n      s.name as store_name,\n      SUM(oi.line_total) as revenue,\n      SUM(oi.quantity) as units_sold\n    FROM orders o\n    JOIN stores s ON s.id = o.store_id\n    JOIN order_items oi ON oi.order_id = o.id\n    WHERE o.placed_at >= $1::timestamp\n      AND o.placed_at <= $2::timestamp\n      AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled')\n    GROUP BY s.id, s.code, s.name\n    ORDER BY revenue DESC\n    LIMIT $3", [from, to, limit])];
                case 1:
                    result = _a.sent();
                    return [2 /*return*/, result.map(function (row) { return ({
                            storeCode: row.store_code,
                            storeName: row.store_name,
                            revenue: parseFloat(row.revenue || '0'),
                            unitsSold: parseInt(row.units_sold || '0'),
                        }); })];
            }
        });
    });
}
/**
 * Calculate comparison metrics between two periods
 */
function calculateComparison(current, prior) {
    var revenueChange = current.revenue - prior.revenue;
    var revenuePercent = prior.revenue > 0
        ? (revenueChange / prior.revenue) * 100
        : (current.revenue > 0 ? 100 : 0);
    // Use marginDollars for comparison (includes all costs: platform fees, payment processing, etc.)
    var marginChange = current.marginDollars - prior.marginDollars;
    var marginPercent = prior.marginDollars > 0
        ? (marginChange / prior.marginDollars) * 100
        : (current.marginDollars > 0 ? 100 : 0);
    var unitsSoldChange = current.unitsSold - prior.unitsSold;
    var unitsSoldPercent = prior.unitsSold > 0
        ? (unitsSoldChange / prior.unitsSold) * 100
        : (current.unitsSold > 0 ? 100 : 0);
    var orderCountChange = current.orderCount - prior.orderCount;
    var orderCountPercent = prior.orderCount > 0
        ? (orderCountChange / prior.orderCount) * 100
        : (current.orderCount > 0 ? 100 : 0);
    return {
        revenue: revenueChange,
        revenuePercent: revenuePercent,
        margin: marginChange,
        marginPercent: marginPercent,
        unitsSold: unitsSoldChange,
        unitsSoldPercent: unitsSoldPercent,
        orderCount: orderCountChange,
        orderCountPercent: orderCountPercent,
    };
}
/**
 * Get period report with comparison and tax report
 */
function getPeriodReport(period_1, dateRange_1, comparisonRange_1) {
    return __awaiter(this, arguments, void 0, function (period, dateRange, comparisonRange, includeTaxReport) {
        var includePlatformFees, metrics, topSkus, topStores, comparison, priorMetrics, change, taxReport, getTaxReport;
        if (includeTaxReport === void 0) { includeTaxReport = true; }
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    includePlatformFees = ['monthly', 'quarterly', 'yearly'].includes(period.toLowerCase());
                    return [4 /*yield*/, getSalesMetrics(dateRange, { includePlatformFees: includePlatformFees })];
                case 1:
                    metrics = _a.sent();
                    return [4 /*yield*/, getTopSKUs(dateRange, 10)];
                case 2:
                    topSkus = _a.sent();
                    return [4 /*yield*/, getTopStores(dateRange, 10)];
                case 3:
                    topStores = _a.sent();
                    if (!comparisonRange) return [3 /*break*/, 5];
                    return [4 /*yield*/, getSalesMetrics(comparisonRange, { includePlatformFees: includePlatformFees })];
                case 4:
                    priorMetrics = _a.sent();
                    change = calculateComparison(metrics, priorMetrics);
                    comparison = {
                        current: metrics,
                        prior: priorMetrics,
                        change: change,
                    };
                    _a.label = 5;
                case 5:
                    if (!includeTaxReport) return [3 /*break*/, 8];
                    return [4 /*yield*/, Promise.resolve().then(function () { return require('./taxReports.js'); })];
                case 6:
                    getTaxReport = (_a.sent()).getTaxReport;
                    return [4 /*yield*/, getTaxReport(dateRange)];
                case 7:
                    taxReport = _a.sent();
                    _a.label = 8;
                case 8: return [2 /*return*/, {
                        period: period,
                        from: dateRange.from.toISOString().split('T')[0],
                        to: dateRange.to.toISOString().split('T')[0],
                        metrics: metrics,
                        topSkus: topSkus,
                        topStores: topStores,
                        taxReport: taxReport,
                        comparison: comparison,
                    }];
            }
        });
    });
}
/**
 * Get sales metrics aggregated by brand
 */
function getSalesByBrand(dateRange) {
    return __awaiter(this, void 0, void 0, function () {
        var from, to, result;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    from = dateRange.from.toISOString().split('T')[0];
                    to = dateRange.to.toISOString().split('T')[0];
                    return [4 /*yield*/, (0, db_js_1.query)("SELECT\n      COALESCE(sc.brand, 'Unbranded') as brand,\n      SUM(oi.line_total) as revenue,\n      SUM(oi.quantity) as units_sold,\n      SUM(oi.line_total) - SUM(\n        COALESCE(\n          (\n            SELECT MIN(sp.cogs_price)\n            FROM sku_pricing sp\n            WHERE sp.normalized_sku = oi.normalized_sku\n              AND sp.effective_from <= o.placed_at\n              AND (sp.effective_to IS NULL OR sp.effective_to > o.placed_at)\n          ),\n          0\n        ) * oi.quantity\n      ) as gross_profit,\n      SUM(COALESCE(o.shipping_profit, 0)) as shipping_profit,\n      COUNT(DISTINCT o.id) as order_count\n    FROM orders o\n    JOIN order_items oi ON oi.order_id = o.id\n    LEFT JOIN sku_catalog sc ON sc.normalized_sku = oi.normalized_sku\n    WHERE o.placed_at >= $1::timestamp\n      AND o.placed_at <= $2::timestamp\n      AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled')\n    GROUP BY COALESCE(sc.brand, 'Unbranded')\n    ORDER BY revenue DESC", [from, to])];
                case 1:
                    result = _a.sent();
                    return [2 /*return*/, result.map(function (row) {
                            var revenue = parseFloat(row.revenue || '0');
                            var grossProfit = parseFloat(row.gross_profit || '0');
                            var shippingProfit = parseFloat(row.shipping_profit || '0');
                            var marginDollars = grossProfit + shippingProfit;
                            var marginPercent = revenue > 0 ? (marginDollars / revenue) * 100 : 0;
                            return {
                                brand: row.brand || 'Unbranded',
                                revenue: revenue,
                                unitsSold: parseInt(row.units_sold || '0'),
                                grossProfit: grossProfit,
                                marginDollars: marginDollars,
                                marginPercent: marginPercent,
                                orderCount: parseInt(row.order_count || '0'),
                            };
                        })];
            }
        });
    });
}
/**
 * Get sales metrics aggregated by category
 */
function getSalesByCategory(dateRange) {
    return __awaiter(this, void 0, void 0, function () {
        var from, to, result;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    from = dateRange.from.toISOString().split('T')[0];
                    to = dateRange.to.toISOString().split('T')[0];
                    return [4 /*yield*/, (0, db_js_1.query)("SELECT\n      get_normalized_category(sc.category) as category,\n      SUM(oi.line_total) as revenue,\n      SUM(oi.quantity) as units_sold,\n      SUM(oi.line_total) - SUM(\n        COALESCE(\n          (\n            SELECT MIN(sp.cogs_price)\n            FROM sku_pricing sp\n            WHERE sp.normalized_sku = oi.normalized_sku\n              AND sp.effective_from <= o.placed_at\n              AND (sp.effective_to IS NULL OR sp.effective_to > o.placed_at)\n          ),\n          0\n        ) * oi.quantity\n      ) as gross_profit,\n      SUM(COALESCE(o.shipping_profit, 0)) as shipping_profit,\n      COUNT(DISTINCT o.id) as order_count\n    FROM orders o\n    JOIN order_items oi ON oi.order_id = o.id\n    LEFT JOIN sku_catalog sc ON sc.normalized_sku = oi.normalized_sku\n    WHERE o.placed_at >= $1::timestamp\n      AND o.placed_at <= $2::timestamp\n      AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled')\n    GROUP BY get_normalized_category(sc.category)\n    ORDER BY revenue DESC", [from, to])];
                case 1:
                    result = _a.sent();
                    return [2 /*return*/, result.map(function (row) {
                            var revenue = parseFloat(row.revenue || '0');
                            var grossProfit = parseFloat(row.gross_profit || '0');
                            var shippingProfit = parseFloat(row.shipping_profit || '0');
                            var marginDollars = grossProfit + shippingProfit;
                            var marginPercent = revenue > 0 ? (marginDollars / revenue) * 100 : 0;
                            return {
                                category: row.category || 'Uncategorized',
                                revenue: revenue,
                                unitsSold: parseInt(row.units_sold || '0'),
                                grossProfit: grossProfit,
                                marginDollars: marginDollars,
                                marginPercent: marginPercent,
                                orderCount: parseInt(row.order_count || '0'),
                            };
                        })];
            }
        });
    });
}
/**
 * Get top brands for a date range
 */
function getTopBrands(dateRange_1) {
    return __awaiter(this, arguments, void 0, function (dateRange, limit) {
        var from, to, result;
        if (limit === void 0) { limit = 10; }
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    from = dateRange.from.toISOString().split('T')[0];
                    to = dateRange.to.toISOString().split('T')[0];
                    return [4 /*yield*/, (0, db_js_1.query)("SELECT\n      COALESCE(sc.brand, 'Unbranded') as brand,\n      SUM(oi.line_total) as revenue,\n      SUM(oi.quantity) as units_sold,\n      SUM(oi.line_total) - SUM(\n        COALESCE(\n          (\n            SELECT MIN(sp.cogs_price)\n            FROM sku_pricing sp\n            WHERE sp.normalized_sku = oi.normalized_sku\n              AND sp.effective_from <= o.placed_at\n              AND (sp.effective_to IS NULL OR sp.effective_to > o.placed_at)\n          ),\n          0\n        ) * oi.quantity\n      ) as gross_profit,\n      SUM(COALESCE(o.shipping_profit, 0)) as shipping_profit,\n      COUNT(DISTINCT o.id) as order_count\n    FROM orders o\n    JOIN order_items oi ON oi.order_id = o.id\n    LEFT JOIN sku_catalog sc ON sc.normalized_sku = oi.normalized_sku\n    WHERE o.placed_at >= $1::timestamp\n      AND o.placed_at <= $2::timestamp\n      AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled')\n    GROUP BY COALESCE(sc.brand, 'Unbranded')\n    ORDER BY revenue DESC\n    LIMIT $3", [from, to, limit])];
                case 1:
                    result = _a.sent();
                    return [2 /*return*/, result.map(function (row) {
                            var revenue = parseFloat(row.revenue || '0');
                            var grossProfit = parseFloat(row.gross_profit || '0');
                            var shippingProfit = parseFloat(row.shipping_profit || '0');
                            var marginDollars = grossProfit + shippingProfit;
                            var marginPercent = revenue > 0 ? (marginDollars / revenue) * 100 : 0;
                            return {
                                brand: row.brand || 'Unbranded',
                                revenue: revenue,
                                unitsSold: parseInt(row.units_sold || '0'),
                                grossProfit: grossProfit,
                                marginDollars: marginDollars,
                                marginPercent: marginPercent,
                                orderCount: parseInt(row.order_count || '0'),
                            };
                        })];
            }
        });
    });
}
/**
 * Get top categories for a date range
 */
function getTopCategories(dateRange_1) {
    return __awaiter(this, arguments, void 0, function (dateRange, limit) {
        var from, to, result;
        if (limit === void 0) { limit = 10; }
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    from = dateRange.from.toISOString().split('T')[0];
                    to = dateRange.to.toISOString().split('T')[0];
                    return [4 /*yield*/, (0, db_js_1.query)("SELECT\n      COALESCE(sc.category, 'Uncategorized') as category,\n      SUM(oi.line_total) as revenue,\n      SUM(oi.quantity) as units_sold,\n      SUM(oi.line_total) - SUM(\n        COALESCE(\n          (\n            SELECT MIN(sp.cogs_price)\n            FROM sku_pricing sp\n            WHERE sp.normalized_sku = oi.normalized_sku\n              AND sp.effective_from <= o.placed_at\n              AND (sp.effective_to IS NULL OR sp.effective_to > o.placed_at)\n          ),\n          0\n        ) * oi.quantity\n      ) as gross_profit,\n      SUM(COALESCE(o.shipping_profit, 0)) as shipping_profit,\n      COUNT(DISTINCT o.id) as order_count\n    FROM orders o\n    JOIN order_items oi ON oi.order_id = o.id\n    LEFT JOIN sku_catalog sc ON sc.normalized_sku = oi.normalized_sku\n    WHERE o.placed_at >= $1::timestamp\n      AND o.placed_at <= $2::timestamp\n      AND o.status NOT IN ('failed', 'draft', 'pending', 'cancelled', 'canceled')\n    GROUP BY COALESCE(sc.category, 'Uncategorized')\n    ORDER BY revenue DESC\n    LIMIT $3", [from, to, limit])];
                case 1:
                    result = _a.sent();
                    return [2 /*return*/, result.map(function (row) {
                            var revenue = parseFloat(row.revenue || '0');
                            var grossProfit = parseFloat(row.gross_profit || '0');
                            var shippingProfit = parseFloat(row.shipping_profit || '0');
                            var marginDollars = grossProfit + shippingProfit;
                            var marginPercent = revenue > 0 ? (marginDollars / revenue) * 100 : 0;
                            return {
                                category: row.category || 'Uncategorized',
                                revenue: revenue,
                                unitsSold: parseInt(row.units_sold || '0'),
                                grossProfit: grossProfit,
                                marginDollars: marginDollars,
                                marginPercent: marginPercent,
                                orderCount: parseInt(row.order_count || '0'),
                            };
                        })];
            }
        });
    });
}
