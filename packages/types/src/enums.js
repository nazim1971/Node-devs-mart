"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DiscountAppliesTo = exports.DiscountType = exports.PaymentProvider = exports.PaymentStatus = exports.OrderStatus = exports.LogLevel = exports.UserRole = exports.TenantStatus = exports.TenantPlan = void 0;
var TenantPlan;
(function (TenantPlan) {
    TenantPlan["FREE"] = "FREE";
    TenantPlan["PRO"] = "PRO";
    TenantPlan["BUSINESS"] = "BUSINESS";
    TenantPlan["ENTERPRISE"] = "ENTERPRISE";
})(TenantPlan || (exports.TenantPlan = TenantPlan = {}));
var TenantStatus;
(function (TenantStatus) {
    TenantStatus["ACTIVE"] = "ACTIVE";
    TenantStatus["SUSPENDED"] = "SUSPENDED";
    TenantStatus["PENDING"] = "PENDING";
    TenantStatus["DELETED"] = "DELETED";
})(TenantStatus || (exports.TenantStatus = TenantStatus = {}));
var UserRole;
(function (UserRole) {
    UserRole["OWNER"] = "OWNER";
    UserRole["MANAGER"] = "MANAGER";
    UserRole["STAFF"] = "STAFF";
})(UserRole || (exports.UserRole = UserRole = {}));
var LogLevel;
(function (LogLevel) {
    LogLevel["DEBUG"] = "DEBUG";
    LogLevel["INFO"] = "INFO";
    LogLevel["WARN"] = "WARN";
    LogLevel["ERROR"] = "ERROR";
})(LogLevel || (exports.LogLevel = LogLevel = {}));
var OrderStatus;
(function (OrderStatus) {
    OrderStatus["PENDING"] = "PENDING";
    OrderStatus["CONFIRMED"] = "CONFIRMED";
    OrderStatus["PROCESSING"] = "PROCESSING";
    OrderStatus["SHIPPED"] = "SHIPPED";
    OrderStatus["DELIVERED"] = "DELIVERED";
    OrderStatus["CANCELLED"] = "CANCELLED";
    OrderStatus["REFUNDED"] = "REFUNDED";
})(OrderStatus || (exports.OrderStatus = OrderStatus = {}));
var PaymentStatus;
(function (PaymentStatus) {
    PaymentStatus["PENDING"] = "PENDING";
    PaymentStatus["COMPLETED"] = "COMPLETED";
    PaymentStatus["FAILED"] = "FAILED";
    PaymentStatus["REFUNDED"] = "REFUNDED";
})(PaymentStatus || (exports.PaymentStatus = PaymentStatus = {}));
var PaymentProvider;
(function (PaymentProvider) {
    PaymentProvider["STRIPE"] = "STRIPE";
    PaymentProvider["SSLCOMMERZ"] = "SSLCOMMERZ";
})(PaymentProvider || (exports.PaymentProvider = PaymentProvider = {}));
var DiscountType;
(function (DiscountType) {
    DiscountType["PERCENTAGE"] = "PERCENTAGE";
    DiscountType["FIXED_AMOUNT"] = "FIXED_AMOUNT";
    DiscountType["FREE_SHIPPING"] = "FREE_SHIPPING";
    DiscountType["BXGY"] = "BXGY";
})(DiscountType || (exports.DiscountType = DiscountType = {}));
var DiscountAppliesTo;
(function (DiscountAppliesTo) {
    DiscountAppliesTo["ORDER"] = "ORDER";
    DiscountAppliesTo["PRODUCT"] = "PRODUCT";
    DiscountAppliesTo["CATEGORY"] = "CATEGORY";
})(DiscountAppliesTo || (exports.DiscountAppliesTo = DiscountAppliesTo = {}));
//# sourceMappingURL=enums.js.map