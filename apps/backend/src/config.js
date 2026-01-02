"use strict";
/**
 * Configuration Management
 *
 * Loads and validates all configuration from environment variables.
 * NO secrets hard-coded - everything comes from env.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.loadConfig = loadConfig;
exports.getShippoConfig = getShippoConfig;
exports.getStripeConfig = getStripeConfig;
var errors_js_1 = require("./utils/errors.js");
function parseJSONEnv(envVar, name) {
    var value = process.env[envVar];
    if (!value) {
        return [];
    }
    try {
        return JSON.parse(value);
    }
    catch (error) {
        throw new errors_js_1.ConfigError("Invalid JSON in ".concat(name, " (").concat(envVar, "): ").concat(error instanceof Error ? error.message : 'Unknown error'));
    }
}
function parseStringArray(envVar, name) {
    var value = process.env[envVar];
    if (!value) {
        return [];
    }
    // Support both comma-separated and JSON array formats
    if (value.startsWith('[')) {
        try {
            return JSON.parse(value);
        }
        catch (_a) {
            // Fall through to comma-separated
        }
    }
    return value.split(',').map(function (s) { return s.trim(); }).filter(function (s) { return s.length > 0; });
}
function validateWooStore(store, index) {
    if (typeof store !== 'object' || store === null) {
        throw new errors_js_1.ConfigError("WooCommerce store ".concat(index, " must be an object"));
    }
    var s = store;
    var required = ['code', 'name', 'baseUrl', 'consumerKey', 'consumerSecret'];
    for (var _i = 0, required_1 = required; _i < required_1.length; _i++) {
        var field = required_1[_i];
        if (!s[field] || typeof s[field] !== 'string') {
            throw new errors_js_1.ConfigError("WooCommerce store ".concat(index, " missing or invalid field: ").concat(field));
        }
    }
    return {
        code: s.code,
        name: s.name,
        baseUrl: s.baseUrl.replace(/\/$/, ''), // Remove trailing slash
        consumerKey: s.consumerKey,
        consumerSecret: s.consumerSecret,
    };
}
function validateShopifyStore(store, index) {
    if (typeof store !== 'object' || store === null) {
        throw new errors_js_1.ConfigError("Shopify store ".concat(index, " must be an object"));
    }
    var s = store;
    var required = ['code', 'name', 'shop', 'accessToken'];
    for (var _i = 0, required_2 = required; _i < required_2.length; _i++) {
        var field = required_2[_i];
        if (!s[field] || typeof s[field] !== 'string') {
            throw new errors_js_1.ConfigError("Shopify store ".concat(index, " missing or invalid field: ").concat(field));
        }
    }
    return {
        code: s.code,
        name: s.name,
        shop: s.shop.replace(/\.myshopify\.com$/, '').replace(/^https?:\/\//, ''),
        accessToken: s.accessToken,
    };
}
function validateAmazonStore(store, index) {
    if (typeof store !== 'object' || store === null) {
        throw new errors_js_1.ConfigError("Amazon store ".concat(index, " must be an object"));
    }
    var s = store;
    var required = ['code', 'name', 'region', 'marketplaceIds', 'credentialsEnvPrefix'];
    for (var _i = 0, required_3 = required; _i < required_3.length; _i++) {
        var field = required_3[_i];
        if (!s[field]) {
            throw new errors_js_1.ConfigError("Amazon store ".concat(index, " missing field: ").concat(field));
        }
    }
    if (!Array.isArray(s.marketplaceIds)) {
        throw new errors_js_1.ConfigError("Amazon store ".concat(index, " marketplaceIds must be an array"));
    }
    return {
        code: s.code,
        name: s.name,
        region: s.region,
        marketplaceIds: s.marketplaceIds,
        credentialsEnvPrefix: s.credentialsEnvPrefix,
    };
}
function validateWalmartStore(store, index) {
    if (typeof store !== 'object' || store === null) {
        throw new errors_js_1.ConfigError("Walmart store ".concat(index, " must be an object"));
    }
    var s = store;
    var required = ['code', 'name', 'clientId', 'clientSecret', 'environment'];
    for (var _i = 0, required_4 = required; _i < required_4.length; _i++) {
        var field = required_4[_i];
        if (!s[field] || typeof s[field] !== 'string') {
            throw new errors_js_1.ConfigError("Walmart store ".concat(index, " missing or invalid field: ").concat(field));
        }
    }
    if (s.environment !== 'sandbox' && s.environment !== 'production') {
        throw new errors_js_1.ConfigError("Walmart store ".concat(index, " environment must be 'sandbox' or 'production'"));
    }
    return {
        code: s.code,
        name: s.name,
        clientId: s.clientId,
        clientSecret: s.clientSecret,
        environment: s.environment,
    };
}
function loadConfig() {
    var isDev = process.env.NODE_ENV !== 'production';
    var databaseUrl = process.env.NEON_DATABASE_URL;
    if (!databaseUrl) {
        throw new errors_js_1.ConfigError('NEON_DATABASE_URL environment variable is required');
    }
    var alertEmailFrom = process.env.ALERT_EMAIL_FROM;
    if (!alertEmailFrom) {
        if (isDev) {
            alertEmailFrom = 'dev@example.com';
        }
        else {
            throw new errors_js_1.ConfigError('ALERT_EMAIL_FROM environment variable is required');
        }
    }
    var alertEmailTo = parseStringArray('ALERT_EMAIL_TO', 'Alert Email To');
    if (alertEmailTo.length === 0) {
        if (isDev) {
            alertEmailTo = ['dev@example.com'];
        }
        else {
            throw new errors_js_1.ConfigError('ALERT_EMAIL_TO environment variable is required (comma-separated or JSON array)');
        }
    }
    var summaryEmailTo = parseStringArray('SUMMARY_EMAIL_TO', 'Summary Email To');
    if (summaryEmailTo.length === 0) {
        if (isDev) {
            summaryEmailTo = ['dev@example.com'];
        }
        else {
            throw new errors_js_1.ConfigError('SUMMARY_EMAIL_TO environment variable is required (comma-separated or JSON array)');
        }
    }
    var apiAuthToken = process.env.API_AUTH_TOKEN;
    if (!apiAuthToken) {
        if (isDev) {
            apiAuthToken = 'dev-token';
        }
        else {
            throw new errors_js_1.ConfigError('API_AUTH_TOKEN environment variable is required');
        }
    }
    var shippoApiKey = process.env.SHIPPO_API_KEY; // Optional
    var stripeApiKey = process.env.STRIPE_API_KEY; // Optional
    // Parse store configs
    var wooStoresRaw = parseJSONEnv('WOOCOMMERCE_STORES_JSON', 'WooCommerce Stores');
    var wooStores = Array.isArray(wooStoresRaw)
        ? wooStoresRaw.map(function (s, i) { return validateWooStore(s, i); })
        : [];
    var shopifyStoresRaw = parseJSONEnv('SHOPIFY_STORES_JSON', 'Shopify Stores');
    var shopifyStores = Array.isArray(shopifyStoresRaw)
        ? shopifyStoresRaw.map(function (s, i) { return validateShopifyStore(s, i); })
        : [];
    var amazonStoresRaw = parseJSONEnv('AMAZON_STORES_JSON', 'Amazon Stores');
    var amazonStores = Array.isArray(amazonStoresRaw)
        ? amazonStoresRaw.map(function (s, i) { return validateAmazonStore(s, i); })
        : [];
    var walmartStoresRaw = parseJSONEnv('WALMART_STORES_JSON', 'Walmart Stores');
    var walmartStores = Array.isArray(walmartStoresRaw)
        ? walmartStoresRaw.map(function (s, i) { return validateWalmartStore(s, i); })
        : [];
    return {
        databaseUrl: databaseUrl,
        wooStores: wooStores,
        shopifyStores: shopifyStores,
        amazonStores: amazonStores,
        walmartStores: walmartStores,
        alertEmailFrom: alertEmailFrom,
        alertEmailTo: alertEmailTo,
        summaryEmailTo: summaryEmailTo,
        apiAuthToken: apiAuthToken,
        corsOrigin: process.env.CORS_ORIGIN,
        awsRegion: process.env.AWS_REGION || 'us-west-2',
        shippoApiKey: shippoApiKey,
        stripeApiKey: stripeApiKey,
    };
}
function getShippoConfig(config) {
    if (!config.shippoApiKey) {
        return null;
    }
    return {
        apiKey: config.shippoApiKey,
    };
}
function getStripeConfig(config) {
    if (!config.stripeApiKey) {
        return null;
    }
    return {
        apiKey: config.stripeApiKey,
    };
}
