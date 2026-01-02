"use strict";
/**
 * Custom Error Classes
 *
 * Domain-specific error types for better error handling
 */
var __extends = (this && this.__extends) || (function () {
    var extendStatics = function (d, b) {
        extendStatics = Object.setPrototypeOf ||
            ({ __proto__: [] } instanceof Array && function (d, b) { d.__proto__ = b; }) ||
            function (d, b) { for (var p in b) if (Object.prototype.hasOwnProperty.call(b, p)) d[p] = b[p]; };
        return extendStatics(d, b);
    };
    return function (d, b) {
        if (typeof b !== "function" && b !== null)
            throw new TypeError("Class extends value " + String(b) + " is not a constructor or null");
        extendStatics(d, b);
        function __() { this.constructor = d; }
        d.prototype = b === null ? Object.create(b) : (__.prototype = b.prototype, new __());
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.ValidationError = exports.APIError = exports.SyncError = exports.DatabaseError = exports.ConfigError = void 0;
var ConfigError = /** @class */ (function (_super) {
    __extends(ConfigError, _super);
    function ConfigError(message) {
        var _this = _super.call(this, message) || this;
        _this.name = 'ConfigError';
        return _this;
    }
    return ConfigError;
}(Error));
exports.ConfigError = ConfigError;
var DatabaseError = /** @class */ (function (_super) {
    __extends(DatabaseError, _super);
    function DatabaseError(message, cause) {
        var _this = _super.call(this, message) || this;
        _this.cause = cause;
        _this.name = 'DatabaseError';
        return _this;
    }
    return DatabaseError;
}(Error));
exports.DatabaseError = DatabaseError;
var SyncError = /** @class */ (function (_super) {
    __extends(SyncError, _super);
    function SyncError(message, storeCode, cause) {
        var _this = _super.call(this, message) || this;
        _this.storeCode = storeCode;
        _this.cause = cause;
        _this.name = 'SyncError';
        return _this;
    }
    return SyncError;
}(Error));
exports.SyncError = SyncError;
var APIError = /** @class */ (function (_super) {
    __extends(APIError, _super);
    function APIError(message, statusCode, cause) {
        if (statusCode === void 0) { statusCode = 500; }
        var _this = _super.call(this, message) || this;
        _this.statusCode = statusCode;
        _this.cause = cause;
        _this.name = 'APIError';
        return _this;
    }
    return APIError;
}(Error));
exports.APIError = APIError;
var ValidationError = /** @class */ (function (_super) {
    __extends(ValidationError, _super);
    function ValidationError(message, field) {
        var _this = _super.call(this, message) || this;
        _this.field = field;
        _this.name = 'ValidationError';
        return _this;
    }
    return ValidationError;
}(Error));
exports.ValidationError = ValidationError;
