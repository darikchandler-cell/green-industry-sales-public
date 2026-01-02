"use strict";
/**
 * Structured Logging Utility
 *
 * Provides consistent logging format and avoids logging secrets.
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
Object.defineProperty(exports, "__esModule", { value: true });
exports.logger = exports.Logger = exports.LogLevel = void 0;
var LogLevel;
(function (LogLevel) {
    LogLevel["DEBUG"] = "DEBUG";
    LogLevel["INFO"] = "INFO";
    LogLevel["WARN"] = "WARN";
    LogLevel["ERROR"] = "ERROR";
})(LogLevel || (exports.LogLevel = LogLevel = {}));
function sanitizeValue(value) {
    if (typeof value === 'string') {
        // Redact potential secrets
        var lower = value.toLowerCase();
        if (lower.includes('password') ||
            lower.includes('secret') ||
            lower.includes('token') ||
            lower.includes('key') ||
            lower.includes('credential')) {
            return '[REDACTED]';
        }
    }
    return value;
}
function sanitizeContext(context) {
    if (!context)
        return context;
    var sanitized = {};
    for (var _i = 0, _a = Object.entries(context); _i < _a.length; _i++) {
        var _b = _a[_i], key = _b[0], value = _b[1];
        var lowerKey = key.toLowerCase();
        if (lowerKey.includes('password') ||
            lowerKey.includes('secret') ||
            lowerKey.includes('token') ||
            lowerKey.includes('key') ||
            lowerKey.includes('credential')) {
            sanitized[key] = '[REDACTED]';
        }
        else {
            sanitized[key] = sanitizeValue(value);
        }
    }
    return sanitized;
}
function formatLog(entry) {
    var parts = [
        "[".concat(entry.timestamp, "]"),
        "[".concat(entry.level, "]"),
        entry.message,
    ];
    if (entry.context) {
        parts.push(JSON.stringify(entry.context));
    }
    if (entry.error) {
        parts.push("Error: ".concat(entry.error.name, " - ").concat(entry.error.message));
        if (entry.error.stack) {
            parts.push("Stack: ".concat(entry.error.stack));
        }
    }
    return parts.join(' ');
}
var Logger = /** @class */ (function () {
    function Logger(context) {
        this.context = context || {};
    }
    Logger.prototype.child = function (additionalContext) {
        return new Logger(__assign(__assign({}, this.context), additionalContext));
    };
    Logger.prototype.log = function (level, message, context, error) {
        var entry = {
            level: level,
            message: message,
            timestamp: new Date().toISOString(),
            context: sanitizeContext(__assign(__assign({}, this.context), context)),
            error: error ? {
                name: error.name,
                message: error.message,
                stack: error.stack,
            } : undefined,
        };
        var formatted = formatLog(entry);
        // In production, you might want to send to CloudWatch or other logging service
        if (level === LogLevel.ERROR) {
            console.error(formatted);
        }
        else if (level === LogLevel.WARN) {
            console.warn(formatted);
        }
        else {
            console.log(formatted);
        }
    };
    Logger.prototype.debug = function (message, context) {
        this.log(LogLevel.DEBUG, message, context);
    };
    Logger.prototype.info = function (message, context) {
        this.log(LogLevel.INFO, message, context);
    };
    Logger.prototype.warn = function (message, context) {
        this.log(LogLevel.WARN, message, context);
    };
    Logger.prototype.error = function (message, error, context) {
        this.log(LogLevel.ERROR, message, context, error);
    };
    return Logger;
}());
exports.Logger = Logger;
// Default logger instance
exports.logger = new Logger();
