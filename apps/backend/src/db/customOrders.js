"use strict";
/**
 * Custom Orders Database Operations
 *
 * Handles Stripe paylinks and invoices (no SKU-level detail)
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
exports.upsertCustomOrder = upsertCustomOrder;
exports.upsertCustomOrderItem = upsertCustomOrderItem;
exports.replaceCustomOrderItems = replaceCustomOrderItems;
exports.getCustomOrders = getCustomOrders;
exports.getCustomOrdersSummary = getCustomOrdersSummary;
var db_js_1 = require("../db.js");
var geographic_js_1 = require("../utils/geographic.js");
/**
 * Upsert custom order (Stripe paylink or invoice)
 */
function upsertCustomOrder(order) {
    return __awaiter(this, void 0, void 0, function () {
        var existing, normalizedCountry, normalizedState, shippingCountryValue, shippingStateValue, result;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    existing = null;
                    if (!order.stripePaymentIntentId) return [3 /*break*/, 2];
                    return [4 /*yield*/, (0, db_js_1.queryOne)("SELECT * FROM custom_orders WHERE stripe_payment_intent_id = $1", [order.stripePaymentIntentId])];
                case 1:
                    existing = _a.sent();
                    _a.label = 2;
                case 2:
                    if (!(!existing && order.stripeInvoiceId)) return [3 /*break*/, 4];
                    return [4 /*yield*/, (0, db_js_1.queryOne)("SELECT * FROM custom_orders WHERE stripe_invoice_id = $1", [order.stripeInvoiceId])];
                case 3:
                    existing = _a.sent();
                    _a.label = 4;
                case 4:
                    if (!(!existing && order.stripePaymentLinkId)) return [3 /*break*/, 6];
                    return [4 /*yield*/, (0, db_js_1.queryOne)("SELECT * FROM custom_orders WHERE stripe_payment_link_id = $1", [order.stripePaymentLinkId])];
                case 5:
                    existing = _a.sent();
                    _a.label = 6;
                case 6:
                    normalizedCountry = order.shippingCountry ? (0, geographic_js_1.normalizeCountry)(order.shippingCountry) : null;
                    normalizedState = order.shippingState ? (0, geographic_js_1.normalizeState)(order.shippingState, normalizedCountry || undefined) : null;
                    shippingCountryValue = normalizedCountry !== 'Unknown' ? normalizedCountry : null;
                    shippingStateValue = normalizedState !== 'Unknown' ? normalizedState : null;
                    if (!existing) return [3 /*break*/, 8];
                    // Update existing order
                    return [4 /*yield*/, (0, db_js_1.query)("UPDATE custom_orders SET\n        customer_id = COALESCE($1, customer_id),\n        order_type = $2,\n        status = $3,\n        placed_at = $4,\n        paid_at = COALESCE($5, paid_at),\n        currency = $6,\n        total_customer_paid = $7,\n        total_custom_paid = $8,\n        description = COALESCE($9, description),\n        customer_email = COALESCE($10, customer_email),\n        customer_name = COALESCE($11, customer_name),\n        customer_phone = COALESCE($12, customer_phone),\n        shipping_country = COALESCE($13, shipping_country),\n        shipping_state = COALESCE($14, shipping_state),\n        shipping_city = COALESCE($15, shipping_city),\n        shipping_postcode = COALESCE($16, shipping_postcode),\n        metadata = COALESCE($17, metadata),\n        updated_at = NOW()\n      WHERE id = $18", [
                            order.customerId || null,
                            order.orderType,
                            order.status,
                            order.placedAt,
                            order.paidAt || null,
                            order.currency,
                            order.totalCustomerPaid,
                            order.totalCustomPaid,
                            order.description || null,
                            order.customerEmail || null,
                            order.customerName || null,
                            order.customerPhone || null,
                            shippingCountryValue,
                            shippingStateValue,
                            order.shippingCity || null,
                            order.shippingPostcode || null,
                            order.metadata ? JSON.stringify(order.metadata) : null,
                            existing.id,
                        ])];
                case 7:
                    // Update existing order
                    _a.sent();
                    return [2 /*return*/, existing.id];
                case 8: return [4 /*yield*/, (0, db_js_1.query)("INSERT INTO custom_orders (\n      customer_id, stripe_payment_intent_id, stripe_invoice_id, stripe_payment_link_id,\n      order_type, status, placed_at, paid_at, currency,\n      total_customer_paid, total_custom_paid, description,\n      customer_email, customer_name, customer_phone,\n      shipping_country, shipping_state, shipping_city, shipping_postcode,\n      metadata\n    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)\n    RETURNING id", [
                        order.customerId || null,
                        order.stripePaymentIntentId || null,
                        order.stripeInvoiceId || null,
                        order.stripePaymentLinkId || null,
                        order.orderType,
                        order.status,
                        order.placedAt,
                        order.paidAt || null,
                        order.currency,
                        order.totalCustomerPaid,
                        order.totalCustomPaid,
                        order.description || null,
                        order.customerEmail || null,
                        order.customerName || null,
                        order.customerPhone || null,
                        shippingCountryValue,
                        shippingStateValue,
                        order.shippingCity || null,
                        order.shippingPostcode || null,
                        order.metadata ? JSON.stringify(order.metadata) : null,
                    ])];
                case 9:
                    result = _a.sent();
                    return [2 /*return*/, result[0].id];
            }
        });
    });
}
/**
 * Upsert custom order item (line item with SKU)
 */
function upsertCustomOrderItem(item) {
    return __awaiter(this, void 0, void 0, function () {
        var result;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, (0, db_js_1.query)("INSERT INTO custom_order_items (\n      custom_order_id, raw_sku, normalized_sku, title, quantity, price_per_unit, line_total\n    ) VALUES ($1, $2, $3, $4, $5, $6, $7)\n    ON CONFLICT (custom_order_id, raw_sku)\n    DO UPDATE SET\n      normalized_sku = EXCLUDED.normalized_sku,\n      title = EXCLUDED.title,\n      quantity = EXCLUDED.quantity,\n      price_per_unit = EXCLUDED.price_per_unit,\n      line_total = EXCLUDED.line_total\n    RETURNING id", [
                        item.customOrderId,
                        item.rawSku,
                        item.normalizedSku,
                        item.title || null,
                        item.quantity,
                        item.pricePerUnit,
                        item.lineTotal,
                    ])];
                case 1:
                    result = _a.sent();
                    return [2 /*return*/, result[0].id];
            }
        });
    });
}
/**
 * Replace all items for a custom order (delete existing and insert new)
 */
function replaceCustomOrderItems(customOrderId, items) {
    return __awaiter(this, void 0, void 0, function () {
        var values, params, _i, items_1, item;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: 
                // Delete existing items
                return [4 /*yield*/, (0, db_js_1.query)("DELETE FROM custom_order_items WHERE custom_order_id = $1", [customOrderId])];
                case 1:
                    // Delete existing items
                    _a.sent();
                    if (!(items.length > 0)) return [3 /*break*/, 3];
                    values = items.map(function (_, i) {
                        var base = i * 7;
                        return "($".concat(base + 1, ", $").concat(base + 2, ", $").concat(base + 3, ", $").concat(base + 4, ", $").concat(base + 5, ", $").concat(base + 6, ", $").concat(base + 7, ")");
                    }).join(', ');
                    params = [];
                    for (_i = 0, items_1 = items; _i < items_1.length; _i++) {
                        item = items_1[_i];
                        params.push(customOrderId, item.rawSku, item.normalizedSku, item.title || null, item.quantity, item.pricePerUnit, item.lineTotal);
                    }
                    return [4 /*yield*/, (0, db_js_1.query)("INSERT INTO custom_order_items (\n        custom_order_id, raw_sku, normalized_sku, title, quantity, price_per_unit, line_total\n      ) VALUES ".concat(values), params)];
                case 2:
                    _a.sent();
                    _a.label = 3;
                case 3: return [2 /*return*/];
            }
        });
    });
}
/**
 * Get custom orders for a date range
 */
function getCustomOrders(from, to) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, (0, db_js_1.query)("SELECT * FROM custom_orders\n     WHERE placed_at >= $1 AND placed_at <= $2\n     ORDER BY placed_at DESC", [from, to])];
                case 1: return [2 /*return*/, _a.sent()];
            }
        });
    });
}
/**
 * Get custom orders summary for a date range
 */
function getCustomOrdersSummary(from, to) {
    return __awaiter(this, void 0, void 0, function () {
        var fromStr, toStr, totals, byType;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    fromStr = from.toISOString().split('T')[0];
                    toStr = to.toISOString().split('T')[0];
                    return [4 /*yield*/, (0, db_js_1.queryOne)("SELECT\n      COUNT(*) as total_orders,\n      COALESCE(SUM(total_customer_paid), 0) as total_customer_paid,\n      COALESCE(SUM(total_custom_paid), 0) as total_custom_paid\n    FROM custom_orders\n    WHERE placed_at >= $1::date AND placed_at <= $2::date\n      AND status = 'paid'", [fromStr, toStr])];
                case 1:
                    totals = _a.sent();
                    return [4 /*yield*/, (0, db_js_1.query)("SELECT\n      order_type,\n      COUNT(*) as count,\n      COALESCE(SUM(total_customer_paid), 0) as revenue\n    FROM custom_orders\n    WHERE placed_at >= $1::date AND placed_at <= $2::date\n      AND status = 'paid'\n    GROUP BY order_type", [fromStr, toStr])];
                case 2:
                    byType = _a.sent();
                    return [2 /*return*/, {
                            totalOrders: parseInt((totals === null || totals === void 0 ? void 0 : totals.total_orders) || '0'),
                            totalCustomerPaid: parseFloat((totals === null || totals === void 0 ? void 0 : totals.total_customer_paid) || '0'),
                            totalCustomPaid: parseFloat((totals === null || totals === void 0 ? void 0 : totals.total_custom_paid) || '0'),
                            byType: byType.map(function (row) { return ({
                                type: row.order_type,
                                count: parseInt(row.count || '0'),
                                revenue: parseFloat(row.revenue || '0'),
                            }); }),
                        }];
            }
        });
    });
}
