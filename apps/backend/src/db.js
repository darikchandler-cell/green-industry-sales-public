"use strict";
/**
 * Database Layer
 *
 * Provides parameterized query interface and helper functions.
 * ALL SQL is parameterized to prevent injection attacks.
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
exports.initDatabase = initDatabase;
exports.query = query;
exports.queryOne = queryOne;
exports.transaction = transaction;
exports.upsertStore = upsertStore;
exports.getStoreByCode = getStoreByCode;
exports.upsertOrder = upsertOrder;
exports.replaceOrderItems = replaceOrderItems;
exports.upsertSKUCatalog = upsertSKUCatalog;
exports.upsertSKUAlias = upsertSKUAlias;
exports.getSyncCheckpoint = getSyncCheckpoint;
exports.updateSyncCheckpoint = updateSyncCheckpoint;
exports.upsertOrderTrackingNumbers = upsertOrderTrackingNumbers;
exports.getOrderReturnLabels = getOrderReturnLabels;
exports.getOrderTrackingNumbers = getOrderTrackingNumbers;
exports.updateOrderShippingCost = updateOrderShippingCost;
exports.getShippoCredentialForStore = getShippoCredentialForStore;
exports.findOrCreateCustomer = findOrCreateCustomer;
exports.updateCustomerStats = updateCustomerStats;
exports.upsertCustomOrder = upsertCustomOrder;
exports.createSyncLog = createSyncLog;
exports.updateSyncLog = updateSyncLog;
exports.insertSkuPricing = insertSkuPricing;
exports.insertSkuPricingVersion = insertSkuPricingVersion;
exports.getLowestCogsForSku = getLowestCogsForSku;
exports.getCogsForOrderItem = getCogsForOrderItem;
var serverless_1 = require("@neondatabase/serverless");
var errors_js_1 = require("./utils/errors.js");
var logger_js_1 = require("./utils/logger.js");
var sql = null;
function initDatabase(connectionString) {
    var _this = this;
    sql = (0, serverless_1.neon)(connectionString);
    logger_js_1.logger.info('Database connection initialized');
    // Test connection and alert on failure
    testConnection().catch(function (error) { return __awaiter(_this, void 0, void 0, function () {
        var sendDatabaseFailureAlert, _a;
        return __generator(this, function (_b) {
            switch (_b.label) {
                case 0:
                    logger_js_1.logger.error('Database connection test failed', error);
                    _b.label = 1;
                case 1:
                    _b.trys.push([1, 4, , 5]);
                    return [4 /*yield*/, Promise.resolve().then(function () { return require('./monitoring/alerts.js'); })];
                case 2:
                    sendDatabaseFailureAlert = (_b.sent()).sendDatabaseFailureAlert;
                    return [4 /*yield*/, sendDatabaseFailureAlert(error)];
                case 3:
                    _b.sent();
                    return [3 /*break*/, 5];
                case 4:
                    _a = _b.sent();
                    return [3 /*break*/, 5];
                case 5: return [2 /*return*/];
            }
        });
    }); });
}
function testConnection() {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!sql) {
                        throw new errors_js_1.DatabaseError('Database not initialized');
                    }
                    return [4 /*yield*/, sql('SELECT 1')];
                case 1:
                    _a.sent();
                    return [2 /*return*/];
            }
        });
    });
}
/**
 * Execute a parameterized query
 */
function query(text_1) {
    return __awaiter(this, arguments, void 0, function (text, params) {
        var result, error_1;
        if (params === void 0) { params = []; }
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (!sql) {
                        throw new errors_js_1.DatabaseError('Database not initialized. Call initDatabase() first.');
                    }
                    _a.label = 1;
                case 1:
                    _a.trys.push([1, 3, , 4]);
                    return [4 /*yield*/, sql(text, params)];
                case 2:
                    result = _a.sent();
                    return [2 /*return*/, result];
                case 3:
                    error_1 = _a.sent();
                    logger_js_1.logger.error('Database query failed', error_1, { query: text.substring(0, 100) });
                    throw new errors_js_1.DatabaseError("Query failed: ".concat(error_1 instanceof Error ? error_1.message : 'Unknown error'), error_1);
                case 4: return [2 /*return*/];
            }
        });
    });
}
/**
 * Execute a query and return first row
 */
function queryOne(text_1) {
    return __awaiter(this, arguments, void 0, function (text, params) {
        var results;
        if (params === void 0) { params = []; }
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, query(text, params)];
                case 1:
                    results = _a.sent();
                    return [2 /*return*/, results[0] || null];
            }
        });
    });
}
/**
 * Execute a transaction
 */
function transaction(callback) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            if (!sql) {
                throw new errors_js_1.DatabaseError('Database not initialized');
            }
            // Note: Neon serverless doesn't support explicit transactions
            // For production, consider using a connection pool with pg
            // For now, we'll execute sequentially
            return [2 /*return*/, callback(query)];
        });
    });
}
// Store Helpers
function upsertStore(platform, code, name) {
    return __awaiter(this, void 0, void 0, function () {
        var result;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, query("INSERT INTO stores (platform, code, name)\n     VALUES ($1, $2, $3)\n     ON CONFLICT (platform, code)\n     DO UPDATE SET name = EXCLUDED.name, is_active = TRUE\n     RETURNING id", [platform, code, name])];
                case 1:
                    result = _a.sent();
                    if (!result[0]) {
                        throw new errors_js_1.DatabaseError('Failed to upsert store');
                    }
                    return [2 /*return*/, result[0].id];
            }
        });
    });
}
function getStoreByCode(platform, code) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, queryOne("SELECT id, platform, code, name, is_active as \"isActive\", created_at as \"createdAt\"\n     FROM stores\n     WHERE platform = $1 AND code = $2", [platform, code])];
        });
    });
}
// Order Helpers
function upsertOrder(order) {
    return __awaiter(this, void 0, void 0, function () {
        var result;
        var _a, _b, _c, _d, _e;
        return __generator(this, function (_f) {
            switch (_f.label) {
                case 0: return [4 /*yield*/, query("INSERT INTO orders (\n      store_id, customer_id, external_order_id, order_number, status, placed_at, updated_at,\n      currency, total_gross, total_tax, total_shipping, total_discount,\n      shipping_cost_actual, shipping_profit, payment_processing_fee,\n      customer_email, customer_name, customer_phone,\n      shipping_country, shipping_state, shipping_city, shipping_postcode\n    )\n    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22)\n    ON CONFLICT (store_id, external_order_id)\n    DO UPDATE SET\n      customer_id = COALESCE(EXCLUDED.customer_id, orders.customer_id),\n      order_number = EXCLUDED.order_number,\n      status = EXCLUDED.status,\n      placed_at = EXCLUDED.placed_at,\n      updated_at = EXCLUDED.updated_at,\n      currency = EXCLUDED.currency,\n      total_gross = EXCLUDED.total_gross,\n      total_tax = EXCLUDED.total_tax,\n      total_shipping = EXCLUDED.total_shipping,\n      total_discount = EXCLUDED.total_discount,\n      shipping_cost_actual = COALESCE(EXCLUDED.shipping_cost_actual, orders.shipping_cost_actual),\n      shipping_profit = COALESCE(EXCLUDED.shipping_profit, orders.shipping_profit),\n      payment_processing_fee = COALESCE(EXCLUDED.payment_processing_fee, orders.payment_processing_fee),\n      customer_email = EXCLUDED.customer_email,\n      customer_name = EXCLUDED.customer_name,\n      customer_phone = COALESCE(EXCLUDED.customer_phone, orders.customer_phone),\n      shipping_country = EXCLUDED.shipping_country,\n      shipping_state = EXCLUDED.shipping_state,\n      shipping_city = EXCLUDED.shipping_city,\n      shipping_postcode = EXCLUDED.shipping_postcode,\n      updated_row_at = NOW()\n    RETURNING id", [
                        order.storeId,
                        (_a = order.customerId) !== null && _a !== void 0 ? _a : null,
                        order.externalOrderId,
                        order.orderNumber,
                        order.status,
                        order.placedAt,
                        order.updatedAt,
                        order.currency,
                        order.totalGross,
                        order.totalTax,
                        order.totalShipping,
                        order.totalDiscount,
                        (_b = order.shippingCostActual) !== null && _b !== void 0 ? _b : null,
                        (_c = order.shippingProfit) !== null && _c !== void 0 ? _c : null,
                        (_d = order.paymentProcessingFee) !== null && _d !== void 0 ? _d : null,
                        order.customerEmail,
                        order.customerName,
                        (_e = order.customerPhone) !== null && _e !== void 0 ? _e : null,
                        order.shippingCountry,
                        order.shippingState,
                        order.shippingCity,
                        order.shippingPostcode,
                    ])];
                case 1:
                    result = _f.sent();
                    if (!result[0]) {
                        throw new errors_js_1.DatabaseError('Failed to upsert order');
                    }
                    return [2 /*return*/, result[0].id];
            }
        });
    });
}
function replaceOrderItems(orderId, items) {
    return __awaiter(this, void 0, void 0, function () {
        var values, params;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: 
                // Delete existing items
                return [4 /*yield*/, query('DELETE FROM order_items WHERE order_id = $1', [orderId])];
                case 1:
                    // Delete existing items
                    _a.sent();
                    // Insert new items
                    if (items.length === 0) {
                        return [2 /*return*/];
                    }
                    values = items.map(function (_, i) {
                        var base = i * 8;
                        return "($".concat(base + 1, ", $").concat(base + 2, ", $").concat(base + 3, ", $").concat(base + 4, ", $").concat(base + 5, ", $").concat(base + 6, ", $").concat(base + 7, ", $").concat(base + 8, ")");
                    }).join(', ');
                    params = items.flatMap(function (item) { return [
                        orderId,
                        item.rawSku,
                        item.normalizedSku,
                        item.title,
                        item.quantity,
                        item.pricePerUnit,
                        item.lineSubtotal,
                        item.lineTotal,
                    ]; });
                    return [4 /*yield*/, query("INSERT INTO order_items (\n      order_id, raw_sku, normalized_sku, title, quantity, price_per_unit, line_subtotal, line_total\n    ) VALUES ".concat(values), params)];
                case 2:
                    _a.sent();
                    return [2 /*return*/];
            }
        });
    });
}
// SKU Helpers
function upsertSKUCatalog(normalizedSku_1, rawExampleSku_1) {
    return __awaiter(this, arguments, void 0, function (normalizedSku, rawExampleSku, title, category) {
        var result;
        if (title === void 0) { title = null; }
        if (category === void 0) { category = null; }
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, query("INSERT INTO sku_catalog (normalized_sku, raw_example_sku, title, category)\n     VALUES ($1, $2, $3, $4)\n     ON CONFLICT (normalized_sku)\n     DO UPDATE SET\n       raw_example_sku = COALESCE(EXCLUDED.raw_example_sku, sku_catalog.raw_example_sku),\n       title = COALESCE(EXCLUDED.title, sku_catalog.title),\n       category = COALESCE(EXCLUDED.category, sku_catalog.category),\n       updated_at = NOW()\n     RETURNING id", [normalizedSku, rawExampleSku, title, category])];
                case 1:
                    result = _a.sent();
                    if (!result[0]) {
                        throw new errors_js_1.DatabaseError('Failed to upsert SKU catalog');
                    }
                    return [2 /*return*/, result[0].id];
            }
        });
    });
}
function upsertSKUAlias(rawSku, normalizedSku) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, query("INSERT INTO sku_aliases (raw_sku, normalized_sku)\n     VALUES ($1, $2)\n     ON CONFLICT (raw_sku, normalized_sku) DO NOTHING", [rawSku, normalizedSku])];
                case 1:
                    _a.sent();
                    return [2 /*return*/];
            }
        });
    });
}
// Sync Checkpoint Helpers
function getSyncCheckpoint(storeId) {
    return __awaiter(this, void 0, void 0, function () {
        var result;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, queryOne("SELECT last_synced_at\n     FROM sync_checkpoint\n     WHERE store_id = $1", [storeId])];
                case 1:
                    result = _a.sent();
                    return [2 /*return*/, (result === null || result === void 0 ? void 0 : result.last_synced_at) || null];
            }
        });
    });
}
function updateSyncCheckpoint(storeId, lastSyncedAt) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, query("INSERT INTO sync_checkpoint (store_id, last_synced_at)\n     VALUES ($1, $2)\n     ON CONFLICT (store_id)\n     DO UPDATE SET last_synced_at = EXCLUDED.last_synced_at", [storeId, lastSyncedAt])];
                case 1:
                    _a.sent();
                    return [2 /*return*/];
            }
        });
    });
}
/**
 * Add or update tracking numbers for an order
 */
function upsertOrderTrackingNumbers(orderId, trackingNumbers) {
    return __awaiter(this, void 0, void 0, function () {
        var _i, trackingNumbers_1, tn;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    if (trackingNumbers.length === 0)
                        return [2 /*return*/];
                    // Delete existing tracking numbers for this order
                    return [4 /*yield*/, query("DELETE FROM order_tracking_numbers WHERE order_id = $1", [orderId])];
                case 1:
                    // Delete existing tracking numbers for this order
                    _a.sent();
                    _i = 0, trackingNumbers_1 = trackingNumbers;
                    _a.label = 2;
                case 2:
                    if (!(_i < trackingNumbers_1.length)) return [3 /*break*/, 5];
                    tn = trackingNumbers_1[_i];
                    return [4 /*yield*/, query("INSERT INTO order_tracking_numbers (order_id, tracking_number, carrier, status, shippo_transaction_id, label_type)\n       VALUES ($1, $2, $3, $4, $5, $6)\n       ON CONFLICT (order_id, tracking_number) DO UPDATE\n       SET carrier = EXCLUDED.carrier,\n           status = EXCLUDED.status,\n           shippo_transaction_id = EXCLUDED.shippo_transaction_id,\n           label_type = EXCLUDED.label_type,\n           updated_at = NOW()", [
                            orderId,
                            tn.trackingNumber,
                            tn.carrier || null,
                            tn.status || null,
                            tn.shippoTransactionId || null,
                            tn.labelType || 'outbound'
                        ])];
                case 3:
                    _a.sent();
                    _a.label = 4;
                case 4:
                    _i++;
                    return [3 /*break*/, 2];
                case 5: return [2 /*return*/];
            }
        });
    });
}
/**
 * Get return labels for an order
 */
function getOrderReturnLabels(orderId) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, query("SELECT id, tracking_number, carrier, status, shippo_transaction_id, created_at\n     FROM order_tracking_numbers\n     WHERE order_id = $1 AND label_type = 'return'\n     ORDER BY created_at ASC", [orderId])];
                case 1: return [2 /*return*/, _a.sent()];
            }
        });
    });
}
/**
 * Get all tracking numbers for an order
 */
function getOrderTrackingNumbers(orderId) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, query("SELECT id, tracking_number, carrier, status, shippo_transaction_id, created_at\n     FROM order_tracking_numbers\n     WHERE order_id = $1\n     ORDER BY created_at ASC", [orderId])];
                case 1: return [2 /*return*/, _a.sent()];
            }
        });
    });
}
/**
 * Update shipping cost from Shippo for an order
 * Also stores multiple tracking numbers in the order_tracking_numbers table
 * Now handles separate outbound and return costs
 */
function updateOrderShippingCost(orderId, shippingCostActual, shippingProfit, shippoCredentialId, trackingNumbers, returnCost) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: 
                // Update the order with shipping cost, return cost, and credential
                return [4 /*yield*/, query("UPDATE orders\n     SET shipping_cost_actual = $1,\n         shipping_profit = $2,\n         return_cost = $5,\n         shippo_credential_id = $4,\n         updated_row_at = NOW()\n     WHERE id = $3", [shippingCostActual, shippingProfit, orderId, shippoCredentialId || null, returnCost || null])];
                case 1:
                    // Update the order with shipping cost, return cost, and credential
                    _a.sent();
                    if (!(trackingNumbers && trackingNumbers.length > 0)) return [3 /*break*/, 3];
                    return [4 /*yield*/, upsertOrderTrackingNumbers(orderId, trackingNumbers)];
                case 2:
                    _a.sent();
                    _a.label = 3;
                case 3: return [2 /*return*/];
            }
        });
    });
}
/**
 * Get Shippo credential ID for a store
 * Returns the credential_id from shippo_store_associations for the given store
 */
function getShippoCredentialForStore(storeId) {
    return __awaiter(this, void 0, void 0, function () {
        var result;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, query("SELECT credential_id\n     FROM shippo_store_associations\n     WHERE store_id = $1\n     LIMIT 1", [storeId])];
                case 1:
                    result = _a.sent();
                    return [2 /*return*/, result.length > 0 ? result[0].credential_id : null];
            }
        });
    });
}
// Customer Helpers
function findOrCreateCustomer(data) {
    return __awaiter(this, void 0, void 0, function () {
        var customer, result_1, result_2, result;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0:
                    customer = null;
                    if (!data.email) return [3 /*break*/, 2];
                    return [4 /*yield*/, queryOne("SELECT id FROM customers WHERE email = $1 LIMIT 1", [data.email])];
                case 1:
                    result_1 = _a.sent();
                    customer = result_1;
                    _a.label = 2;
                case 2:
                    if (!(!customer && data.phone)) return [3 /*break*/, 4];
                    return [4 /*yield*/, queryOne("SELECT id FROM customers WHERE phone = $1 LIMIT 1", [data.phone])];
                case 3:
                    result_2 = _a.sent();
                    customer = result_2;
                    _a.label = 4;
                case 4:
                    if (!customer) return [3 /*break*/, 6];
                    // Update existing customer
                    return [4 /*yield*/, query("UPDATE customers\n       SET email = COALESCE($1, email),\n           phone = COALESCE($2, phone),\n           first_name = COALESCE($3, first_name),\n           last_name = COALESCE($4, last_name),\n           company = COALESCE($5, company),\n           billing_country = COALESCE($6, billing_country),\n           billing_state = COALESCE($7, billing_state),\n           billing_city = COALESCE($8, billing_city),\n           billing_postcode = COALESCE($9, billing_postcode),\n           shipping_country = COALESCE($10, shipping_country),\n           shipping_state = COALESCE($11, shipping_state),\n           shipping_city = COALESCE($12, shipping_city),\n           shipping_postcode = COALESCE($13, shipping_postcode),\n           updated_at = NOW()\n       WHERE id = $14", [
                            data.email,
                            data.phone,
                            data.firstName,
                            data.lastName,
                            data.company,
                            data.billingCountry,
                            data.billingState,
                            data.billingCity,
                            data.billingPostcode,
                            data.shippingCountry,
                            data.shippingState,
                            data.shippingCity,
                            data.shippingPostcode,
                            customer.id,
                        ])];
                case 5:
                    // Update existing customer
                    _a.sent();
                    return [2 /*return*/, customer.id];
                case 6: return [4 /*yield*/, query("INSERT INTO customers (\n      email, phone, first_name, last_name, company,\n      billing_country, billing_state, billing_city, billing_postcode,\n      shipping_country, shipping_state, shipping_city, shipping_postcode\n    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)\n    RETURNING id", [
                        data.email,
                        data.phone,
                        data.firstName,
                        data.lastName,
                        data.company,
                        data.billingCountry,
                        data.billingState,
                        data.billingCity,
                        data.billingPostcode,
                        data.shippingCountry,
                        data.shippingState,
                        data.shippingCity,
                        data.shippingPostcode,
                    ])];
                case 7:
                    result = _a.sent();
                    if (!result[0]) {
                        throw new errors_js_1.DatabaseError('Failed to create customer');
                    }
                    return [2 /*return*/, result[0].id];
            }
        });
    });
}
function updateCustomerStats(customerId) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, query("UPDATE customers\n     SET total_orders = (\n       SELECT COUNT(*) FROM orders \n       WHERE customer_id = $1 \n       AND status IN ('completed', 'processing', 'shipped', 'delivered', 'success', 'successful', 'paid')\n     ) + (\n       SELECT COUNT(*) FROM custom_orders \n       WHERE customer_id = $1 \n       AND status = 'paid'\n     ),\n     total_revenue = (\n       SELECT COALESCE(SUM(total_gross), 0) FROM orders \n       WHERE customer_id = $1 \n       AND status IN ('completed', 'processing', 'shipped', 'delivered', 'success', 'successful', 'paid')\n     ) + (\n       SELECT COALESCE(SUM(total_customer_paid), 0) FROM custom_orders \n       WHERE customer_id = $1 \n       AND status = 'paid'\n     ),\n     first_order_date = (\n       SELECT MIN(placed_at) FROM (\n         SELECT placed_at FROM orders \n         WHERE customer_id = $1 \n         AND status IN ('completed', 'processing', 'shipped', 'delivered', 'success', 'successful', 'paid')\n         UNION ALL\n         SELECT placed_at FROM custom_orders \n         WHERE customer_id = $1 \n         AND status = 'paid'\n       ) AS all_orders\n     ),\n     last_order_date = (\n       SELECT MAX(placed_at) FROM (\n         SELECT placed_at FROM orders \n         WHERE customer_id = $1 \n         AND status IN ('completed', 'processing', 'shipped', 'delivered', 'success', 'successful', 'paid')\n         UNION ALL\n         SELECT placed_at FROM custom_orders \n         WHERE customer_id = $1 \n         AND status = 'paid'\n       ) AS all_orders\n     ),\n     updated_at = NOW()\n     WHERE id = $1", [customerId])];
                case 1:
                    _a.sent();
                    return [2 /*return*/];
            }
        });
    });
}
// Custom Order Helpers
function upsertCustomOrder(order) {
    return __awaiter(this, void 0, void 0, function () {
        var result;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, query("INSERT INTO custom_orders (\n      customer_id, stripe_payment_intent_id, stripe_invoice_id, stripe_paylink_id,\n      order_type, status, placed_at, paid_at, currency,\n      total_customer_paid, total_custom_paid, description,\n      customer_email, customer_name, customer_phone,\n      shipping_country, shipping_state, shipping_city, shipping_postcode,\n      metadata\n    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)\n    ON CONFLICT (stripe_payment_intent_id) WHERE stripe_payment_intent_id IS NOT NULL\n    DO UPDATE SET\n      status = EXCLUDED.status,\n      paid_at = EXCLUDED.paid_at,\n      total_customer_paid = EXCLUDED.total_customer_paid,\n      total_custom_paid = EXCLUDED.total_custom_paid,\n      updated_at = NOW()\n    ON CONFLICT (stripe_invoice_id) WHERE stripe_invoice_id IS NOT NULL\n    DO UPDATE SET\n      status = EXCLUDED.status,\n      paid_at = EXCLUDED.paid_at,\n      total_customer_paid = EXCLUDED.total_customer_paid,\n      total_custom_paid = EXCLUDED.total_custom_paid,\n      updated_at = NOW()\n    RETURNING id", [
                        order.customerId,
                        order.stripePaymentIntentId,
                        order.stripeInvoiceId,
                        order.stripePaylinkId,
                        order.orderType,
                        order.status,
                        order.placedAt,
                        order.paidAt,
                        order.currency,
                        order.totalCustomerPaid,
                        order.totalCustomPaid,
                        order.description,
                        order.customerEmail,
                        order.customerName,
                        order.customerPhone,
                        order.shippingCountry,
                        order.shippingState,
                        order.shippingCity,
                        order.shippingPostcode,
                        order.metadata ? JSON.stringify(order.metadata) : null,
                    ])];
                case 1:
                    result = _a.sent();
                    if (!result[0]) {
                        throw new errors_js_1.DatabaseError('Failed to upsert custom order');
                    }
                    return [2 /*return*/, result[0].id];
            }
        });
    });
}
// Sync Log Helpers
function createSyncLog(runType) {
    return __awaiter(this, void 0, void 0, function () {
        var result;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, query("INSERT INTO sync_log (run_type, status)\n     VALUES ($1, 'running')\n     RETURNING id", [runType])];
                case 1:
                    result = _a.sent();
                    if (!result[0]) {
                        throw new errors_js_1.DatabaseError('Failed to create sync log');
                    }
                    return [2 /*return*/, result[0].id];
            }
        });
    });
}
function updateSyncLog(logId, status, details) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, query("UPDATE sync_log\n     SET finished_at = NOW(), status = $1, details = $2\n     WHERE id = $3", [status, details ? JSON.stringify(details) : null, logId])];
                case 1:
                    _a.sent();
                    return [2 /*return*/];
            }
        });
    });
}
// Pricing Helpers
/**
 * Insert new pricing record with versioning
 * If a record with the same SKU+vendor+effective_from exists, skips insertion (idempotent)
 * If updating existing pricing, use insertSkuPricingVersion instead
 */
function insertSkuPricing(normalizedSku_1, vendor_1, cogsPrice_1, effectiveFrom_1) {
    return __awaiter(this, arguments, void 0, function (normalizedSku, vendor, cogsPrice, effectiveFrom, effectiveTo, source) {
        var result;
        if (effectiveTo === void 0) { effectiveTo = null; }
        if (source === void 0) { source = 'csv_import'; }
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, query("INSERT INTO sku_pricing (\n      normalized_sku, vendor, cogs_price, effective_from, effective_to, source\n    ) VALUES ($1, $2, $3, $4, $5, $6)\n    ON CONFLICT (normalized_sku, vendor, effective_from) DO NOTHING\n    RETURNING id", [normalizedSku, vendor, cogsPrice, effectiveFrom, effectiveTo, source])];
                case 1:
                    result = _a.sent();
                    // Return true if inserted, false if conflict (already exists)
                    return [2 /*return*/, result.length > 0];
            }
        });
    });
}
/**
 * Insert new pricing version (closes old records and creates new one)
 * This is for updates - it will close existing active records and create a new one
 */
function insertSkuPricingVersion(normalizedSku_1, vendor_1, cogsPrice_1, effectiveFrom_1) {
    return __awaiter(this, arguments, void 0, function (normalizedSku, vendor, cogsPrice, effectiveFrom, effectiveTo, source) {
        if (effectiveTo === void 0) { effectiveTo = null; }
        if (source === void 0) { source = 'csv_import'; }
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: 
                // Close any existing active records for this SKU+vendor
                return [4 /*yield*/, query("UPDATE sku_pricing\n     SET effective_to = $1\n     WHERE normalized_sku = $2\n       AND vendor = $3\n       AND (effective_to IS NULL OR effective_to > $1)", [effectiveFrom, normalizedSku, vendor])];
                case 1:
                    // Close any existing active records for this SKU+vendor
                    _a.sent();
                    // Insert new record
                    return [4 /*yield*/, insertSkuPricing(normalizedSku, vendor, cogsPrice, effectiveFrom, effectiveTo, source)];
                case 2:
                    // Insert new record
                    _a.sent();
                    return [2 /*return*/];
            }
        });
    });
}
/**
 * Get lowest COGS for a SKU at a specific order date
 * Applies 5% reduction for orders from 2020-2024
 */
function getLowestCogsForSku(normalizedSku, orderDate) {
    return __awaiter(this, void 0, void 0, function () {
        var result;
        return __generator(this, function (_a) {
            switch (_a.label) {
                case 0: return [4 /*yield*/, queryOne("SELECT get_lowest_cogs_for_sku($1, $2) AS lowest_cogs", [normalizedSku, orderDate])];
                case 1:
                    result = _a.sent();
                    return [2 /*return*/, (result === null || result === void 0 ? void 0 : result.lowest_cogs) || 0];
            }
        });
    });
}
/**
 * Get COGS for an order item
 * Uses the order's placed_at date to determine pricing
 */
function getCogsForOrderItem(normalizedSku, orderDate) {
    return __awaiter(this, void 0, void 0, function () {
        return __generator(this, function (_a) {
            return [2 /*return*/, getLowestCogsForSku(normalizedSku, orderDate)];
        });
    });
}
