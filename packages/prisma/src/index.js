"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.disconnectAllTenantClients = exports.getTenantClient = exports.TenantSchemaManager = exports.Prisma = exports.PrismaClient = void 0;
// Public schema Prisma client + generated types
var client_1 = require("@prisma/client");
Object.defineProperty(exports, "PrismaClient", { enumerable: true, get: function () { return client_1.PrismaClient; } });
Object.defineProperty(exports, "Prisma", { enumerable: true, get: function () { return client_1.Prisma; } });
// Tenant schema utilities
var tenant_schema_manager_1 = require("./tenant-schema-manager");
Object.defineProperty(exports, "TenantSchemaManager", { enumerable: true, get: function () { return tenant_schema_manager_1.TenantSchemaManager; } });
var tenant_client_factory_1 = require("./tenant-client-factory");
Object.defineProperty(exports, "getTenantClient", { enumerable: true, get: function () { return tenant_client_factory_1.getTenantClient; } });
Object.defineProperty(exports, "disconnectAllTenantClients", { enumerable: true, get: function () { return tenant_client_factory_1.disconnectAllTenantClients; } });
//# sourceMappingURL=index.js.map