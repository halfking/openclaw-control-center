"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.POLLING_INTERVALS_MS = exports.MONITOR_CONTINUOUS_MAX_INTERVAL_MS = exports.TASK_HEARTBEAT_MAX_TASKS_PER_RUN = exports.TASK_HEARTBEAT_DRY_RUN = exports.TASK_HEARTBEAT_ENABLED = exports.HALL_RUNTIME_EXECUTION_MAX_TURNS = exports.HALL_RUNTIME_EXECUTION_CHAIN_ENABLED = exports.HALL_RUNTIME_HISTORY_LIMIT = exports.HALL_RUNTIME_POLL_INTERVAL_MS = exports.HALL_RUNTIME_TIMEOUT_SECONDS = exports.HALL_RUNTIME_THINKING_LEVEL = exports.HALL_RUNTIME_DIRECT_STREAM_ENABLED = exports.HALL_RUNTIME_DISPATCH_ENABLED = exports.LOCAL_TOKEN_HEADER = exports.LOCAL_API_TOKEN = exports.LOCAL_TOKEN_AUTH_REQUIRED = exports.IMPORT_MUTATION_DRY_RUN = exports.IMPORT_MUTATION_ENABLED = exports.APPROVAL_ACTIONS_DRY_RUN = exports.APPROVAL_ACTIONS_ENABLED = exports.READONLY_MODE = exports.TASK_ROOM_BRIDGE_TELEGRAM_CHAT_ID = exports.TASK_ROOM_BRIDGE_TELEGRAM_BOT_TOKEN = exports.TASK_ROOM_BRIDGE_DISCORD_WEBHOOK_URL = exports.TASK_ROOM_BRIDGE_ENABLED = exports.UI_TIMEZONE = exports.OPENCLAW_CONTROL_UI_URL = exports.GATEWAY_URL = void 0;
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
const DOTENV_PATH = (0, node_path_1.join)(process.cwd(), ".env");
if ((0, node_fs_1.existsSync)(DOTENV_PATH)) {
    process.loadEnvFile?.(DOTENV_PATH);
}
exports.GATEWAY_URL = readStringEnv(process.env.GATEWAY_URL, "ws://127.0.0.1:18789");
exports.OPENCLAW_CONTROL_UI_URL = readOptionalStringEnv(process.env.OPENCLAW_CONTROL_UI_URL);
exports.UI_TIMEZONE = readTimeZoneEnv(process.env.UI_TIMEZONE, "UTC");
exports.TASK_ROOM_BRIDGE_ENABLED = process.env.TASK_ROOM_BRIDGE_ENABLED === "true";
exports.TASK_ROOM_BRIDGE_DISCORD_WEBHOOK_URL = readOptionalStringEnv(process.env.TASK_ROOM_BRIDGE_DISCORD_WEBHOOK_URL);
exports.TASK_ROOM_BRIDGE_TELEGRAM_BOT_TOKEN = readOptionalStringEnv(process.env.TASK_ROOM_BRIDGE_TELEGRAM_BOT_TOKEN);
exports.TASK_ROOM_BRIDGE_TELEGRAM_CHAT_ID = readOptionalStringEnv(process.env.TASK_ROOM_BRIDGE_TELEGRAM_CHAT_ID);
exports.READONLY_MODE = process.env.READONLY_MODE !== "false";
exports.APPROVAL_ACTIONS_ENABLED = process.env.APPROVAL_ACTIONS_ENABLED === "true";
exports.APPROVAL_ACTIONS_DRY_RUN = process.env.APPROVAL_ACTIONS_DRY_RUN !== "false";
exports.IMPORT_MUTATION_ENABLED = process.env.IMPORT_MUTATION_ENABLED === "true";
exports.IMPORT_MUTATION_DRY_RUN = process.env.IMPORT_MUTATION_DRY_RUN === "true";
exports.LOCAL_TOKEN_AUTH_REQUIRED = process.env.LOCAL_TOKEN_AUTH_REQUIRED !== "false";
exports.LOCAL_API_TOKEN = (process.env.LOCAL_API_TOKEN ?? "").trim();
exports.LOCAL_TOKEN_HEADER = "x-local-token";
exports.HALL_RUNTIME_DISPATCH_ENABLED = process.env.HALL_RUNTIME_DISPATCH_ENABLED !== "false";
exports.HALL_RUNTIME_DIRECT_STREAM_ENABLED = process.env.HALL_RUNTIME_DIRECT_STREAM_ENABLED !== "false";
exports.HALL_RUNTIME_THINKING_LEVEL = readThinkingLevelEnv(process.env.HALL_RUNTIME_THINKING_LEVEL, "minimal");
exports.HALL_RUNTIME_TIMEOUT_SECONDS = parsePositiveInt(process.env.HALL_RUNTIME_TIMEOUT_SECONDS, 600);
exports.HALL_RUNTIME_POLL_INTERVAL_MS = parsePositiveInt(process.env.HALL_RUNTIME_POLL_INTERVAL_MS, 350);
exports.HALL_RUNTIME_HISTORY_LIMIT = parsePositiveInt(process.env.HALL_RUNTIME_HISTORY_LIMIT, 120);
exports.HALL_RUNTIME_EXECUTION_CHAIN_ENABLED = process.env.HALL_RUNTIME_EXECUTION_CHAIN_ENABLED !== "false";
exports.HALL_RUNTIME_EXECUTION_MAX_TURNS = parsePositiveInt(process.env.HALL_RUNTIME_EXECUTION_MAX_TURNS, 3);
exports.TASK_HEARTBEAT_ENABLED = process.env.TASK_HEARTBEAT_ENABLED !== "false";
exports.TASK_HEARTBEAT_DRY_RUN = process.env.TASK_HEARTBEAT_DRY_RUN !== "false";
exports.TASK_HEARTBEAT_MAX_TASKS_PER_RUN = parsePositiveInt(process.env.TASK_HEARTBEAT_MAX_TASKS_PER_RUN, 3);
exports.MONITOR_CONTINUOUS_MAX_INTERVAL_MS = parsePositiveInt(process.env.MONITOR_CONTINUOUS_MAX_INTERVAL_MS, 60_000);
exports.POLLING_INTERVALS_MS = {
    sessionsList: 10000,
    sessionStatus: 2000,
    cron: 10000,
    approvals: 2000,
    canvas: 5000,
};
function parsePositiveInt(input, fallback) {
    const parsed = Number.parseInt(input ?? "", 10);
    if (!Number.isFinite(parsed) || parsed <= 0)
        return fallback;
    return parsed;
}
function readStringEnv(input, fallback) {
    const value = (input ?? "").trim();
    return value === "" ? fallback : value;
}
function readOptionalStringEnv(input) {
    const value = (input ?? "").trim();
    return value === "" ? undefined : value;
}
function readTimeZoneEnv(input, fallback) {
    const value = (input ?? "").trim();
    const candidate = value === "" ? fallback : value;
    try {
        new Intl.DateTimeFormat("en-US", { timeZone: candidate }).format(new Date());
        return candidate;
    }
    catch {
        return fallback;
    }
}
function readThinkingLevelEnv(input, fallback) {
    switch ((input ?? "").trim()) {
        case "off":
        case "minimal":
        case "low":
        case "medium":
        case "high":
        case "xhigh":
            return (input ?? "").trim();
        default:
            return fallback;
    }
}
