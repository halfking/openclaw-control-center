"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OPERATION_AUDIT_LOG_PATH = void 0;
exports.appendOperationAudit = appendOperationAudit;
const promises_1 = require("node:fs/promises");
const runtime_path_1 = require("./runtime-path");
const RUNTIME_DIR = (0, runtime_path_1.getRuntimeDir)();
exports.OPERATION_AUDIT_LOG_PATH = (0, runtime_path_1.resolveRuntimePath)("operation-audit.log");
async function appendOperationAudit(input) {
    const entry = {
        ...input,
        timestamp: new Date().toISOString(),
    };
    await (0, promises_1.mkdir)(RUNTIME_DIR, { recursive: true });
    await (0, promises_1.appendFile)(exports.OPERATION_AUDIT_LOG_PATH, `${JSON.stringify(entry)}\n`, "utf8");
    return entry;
}
