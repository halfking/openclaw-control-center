"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getRuntimeDir = getRuntimeDir;
exports.resolveRuntimePath = resolveRuntimePath;
const node_path_1 = require("node:path");
function getRuntimeDir() {
    const override = process.env.OPENCLAW_RUNTIME_DIR?.trim();
    return override ? override : (0, node_path_1.join)(process.cwd(), "runtime");
}
function resolveRuntimePath(...parts) {
    return (0, node_path_1.join)(getRuntimeDir(), ...parts);
}
