"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TASK_ROOM_BRIDGE_EVENTS_PATH = void 0;
exports.loadTaskRoomBridgeStore = loadTaskRoomBridgeStore;
exports.saveTaskRoomBridgeStore = saveTaskRoomBridgeStore;
exports.listTaskRoomBridgeEvents = listTaskRoomBridgeEvents;
exports.publishTaskRoomBridgeEvent = publishTaskRoomBridgeEvent;
exports.buildTaskRoomBridgeEvent = buildTaskRoomBridgeEvent;
exports.buildTaskRoomUrl = buildTaskRoomUrl;
exports.buildDiscordWebhookPayload = buildDiscordWebhookPayload;
exports.buildTelegramBotApiUrl = buildTelegramBotApiUrl;
exports.buildTelegramBotPayload = buildTelegramBotPayload;
const node_crypto_1 = require("node:crypto");
const promises_1 = require("node:fs/promises");
const runtime_path_1 = require("./runtime-path");
const config_1 = require("../config");
const RUNTIME_DIR = (0, runtime_path_1.getRuntimeDir)();
exports.TASK_ROOM_BRIDGE_EVENTS_PATH = (0, runtime_path_1.resolveRuntimePath)("task-room-bridge-events.json");
const EMPTY_STORE = {
    events: [],
    updatedAt: "1970-01-01T00:00:00.000Z",
};
async function loadTaskRoomBridgeStore() {
    try {
        const raw = await (0, promises_1.readFile)(exports.TASK_ROOM_BRIDGE_EVENTS_PATH, "utf8");
        return normalizeTaskRoomBridgeStore(JSON.parse(raw));
    }
    catch {
        return cloneEmptyStore();
    }
}
async function saveTaskRoomBridgeStore(next) {
    const normalized = normalizeTaskRoomBridgeStore({
        ...next,
        updatedAt: new Date().toISOString(),
    });
    await (0, promises_1.mkdir)(RUNTIME_DIR, { recursive: true });
    await (0, promises_1.writeFile)(exports.TASK_ROOM_BRIDGE_EVENTS_PATH, JSON.stringify(normalized, null, 2), "utf8");
    return exports.TASK_ROOM_BRIDGE_EVENTS_PATH;
}
function listTaskRoomBridgeEvents(store, options) {
    const roomId = options?.roomId?.trim();
    const limit = Number.isFinite(options?.limit) ? Math.max(1, Number(options?.limit)) : undefined;
    const filtered = [...store.events]
        .filter((event) => !roomId || event.roomId === roomId)
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return limit ? filtered.slice(0, limit) : filtered;
}
async function publishTaskRoomBridgeEvent(input, options = {}) {
    const store = await loadTaskRoomBridgeStore();
    const event = buildTaskRoomBridgeEvent(input);
    const webhookUrl = options.discordWebhookUrl ?? config_1.TASK_ROOM_BRIDGE_DISCORD_WEBHOOK_URL;
    const telegramBotToken = options.telegramBotToken ?? config_1.TASK_ROOM_BRIDGE_TELEGRAM_BOT_TOKEN;
    const telegramChatId = options.telegramChatId ?? config_1.TASK_ROOM_BRIDGE_TELEGRAM_CHAT_ID;
    const enabled = options.enabled ?? config_1.TASK_ROOM_BRIDGE_ENABLED;
    const fetchImpl = options.fetchImpl ?? globalThis.fetch;
    const timeoutMs = options.timeoutMs ?? 4_000;
    if (!enabled) {
        event.skippedTargets.push("bridge-disabled");
    }
    else {
        if (typeof fetchImpl !== "function") {
            event.errorTargets.push("fetch-unavailable");
        }
        else {
            if (!webhookUrl) {
                event.skippedTargets.push("discord-not-configured");
            }
            else {
                try {
                    const response = await fetchImpl(webhookUrl, {
                        method: "POST",
                        headers: {
                            "content-type": "application/json",
                        },
                        body: JSON.stringify(buildDiscordWebhookPayload(event)),
                        signal: AbortSignal.timeout(timeoutMs),
                    });
                    if (response.ok) {
                        event.deliveredTargets.push("discord");
                    }
                    else {
                        event.errorTargets.push(`discord:${response.status}`);
                    }
                }
                catch (error) {
                    event.errorTargets.push(`discord:${error instanceof Error ? error.message : "unknown error"}`);
                }
            }
            if (!telegramBotToken || !telegramChatId) {
                event.skippedTargets.push("telegram-not-configured");
            }
            else {
                try {
                    const response = await fetchImpl(buildTelegramBotApiUrl(telegramBotToken), {
                        method: "POST",
                        headers: {
                            "content-type": "application/json",
                        },
                        body: JSON.stringify(buildTelegramBotPayload(event, telegramChatId)),
                        signal: AbortSignal.timeout(timeoutMs),
                    });
                    if (response.ok) {
                        event.deliveredTargets.push("telegram");
                    }
                    else {
                        event.errorTargets.push(`telegram:${response.status}`);
                    }
                }
                catch (error) {
                    event.errorTargets.push(`telegram:${error instanceof Error ? error.message : "unknown error"}`);
                }
            }
        }
    }
    event.status = resolveBridgeStatus(event);
    store.events.push(event);
    store.updatedAt = event.createdAt;
    const path = await saveTaskRoomBridgeStore(store);
    return { path, event };
}
function buildTaskRoomBridgeEvent(input) {
    const createdAt = new Date().toISOString();
    return {
        eventId: (0, node_crypto_1.randomUUID)(),
        type: input.type,
        status: "local_only",
        roomId: input.room.roomId,
        projectId: input.room.projectId,
        taskId: input.room.taskId,
        roomTitle: input.room.title,
        roomStage: input.room.stage,
        ownerRole: input.room.ownerRole,
        assignedExecutor: input.room.assignedExecutor,
        taskStatus: input.task?.status,
        authorRole: input.message?.authorRole,
        messageId: input.message?.messageId,
        messageKind: input.message?.kind,
        messageSnippet: truncateText(input.message?.content, 280),
        decision: input.room.decision,
        note: input.note,
        requestId: input.requestId,
        roomUrl: buildTaskRoomUrl(input.room.roomId),
        deliveredTargets: [],
        skippedTargets: [],
        errorTargets: [],
        metadata: input.metadata,
        createdAt,
    };
}
function buildTaskRoomUrl(roomId) {
    if (!config_1.OPENCLAW_CONTROL_UI_URL)
        return undefined;
    try {
        const url = new URL(config_1.OPENCLAW_CONTROL_UI_URL);
        url.searchParams.set("section", "collaboration");
        url.searchParams.set("roomId", roomId);
        return url.toString();
    }
    catch {
        return undefined;
    }
}
function buildDiscordWebhookPayload(event) {
    const lines = [
        `Task room update: ${humanizeBridgeType(event.type)}`,
        `Room: ${event.roomTitle} (${event.roomId})`,
        `Task: ${event.projectId}:${event.taskId}`,
        `Stage: ${event.roomStage} | Owner: ${event.ownerRole}${event.assignedExecutor ? ` | Executor: ${event.assignedExecutor}` : ""}`,
    ];
    if (event.taskStatus)
        lines.push(`Task status: ${event.taskStatus}`);
    if (event.messageKind || event.messageSnippet) {
        lines.push(`Message: ${event.messageKind ?? "chat"}${event.messageSnippet ? ` — ${event.messageSnippet}` : ""}`);
    }
    if (event.decision)
        lines.push(`Decision: ${event.decision}`);
    if (event.note)
        lines.push(`Note: ${event.note}`);
    if (event.roomUrl)
        lines.push(`Open: ${event.roomUrl}`);
    return {
        content: truncateText(lines.join("\n"), 1_900) ?? "Task room update",
        allowed_mentions: { parse: [] },
    };
}
function buildTelegramBotApiUrl(botToken) {
    return `https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`;
}
function buildTelegramBotPayload(event, chatId) {
    const lines = [
        `Task room update: ${humanizeBridgeType(event.type)}`,
        `Room: ${event.roomTitle} (${event.roomId})`,
        `Task: ${event.projectId}:${event.taskId}`,
        `Stage: ${event.roomStage} | Owner: ${event.ownerRole}${event.assignedExecutor ? ` | Executor: ${event.assignedExecutor}` : ""}`,
    ];
    if (event.taskStatus)
        lines.push(`Task status: ${event.taskStatus}`);
    if (event.messageKind || event.messageSnippet) {
        lines.push(`Message: ${event.messageKind ?? "chat"}${event.messageSnippet ? ` - ${event.messageSnippet}` : ""}`);
    }
    if (event.decision)
        lines.push(`Decision: ${event.decision}`);
    if (event.note)
        lines.push(`Note: ${event.note}`);
    if (event.roomUrl)
        lines.push(`Open: ${event.roomUrl}`);
    return {
        chat_id: chatId,
        text: truncateText(lines.join("\n"), 4_000) ?? "Task room update",
        disable_web_page_preview: true,
    };
}
function normalizeTaskRoomBridgeStore(input) {
    const root = asObject(input) ?? {};
    return {
        events: asArray(root.events)
            .map((item) => normalizeTaskRoomBridgeEvent(item))
            .filter((item) => Boolean(item))
            .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)),
        updatedAt: normalizeIsoString(root.updatedAt) ?? "1970-01-01T00:00:00.000Z",
    };
}
function normalizeTaskRoomBridgeEvent(input) {
    const root = asObject(input);
    if (!root)
        return undefined;
    const roomId = asNonEmptyString(root.roomId);
    const projectId = asNonEmptyString(root.projectId);
    const taskId = asNonEmptyString(root.taskId);
    const roomTitle = asNonEmptyString(root.roomTitle);
    const roomStage = asRoomStage(root.roomStage);
    const ownerRole = asRoomRole(root.ownerRole);
    const createdAt = normalizeIsoString(root.createdAt);
    const type = asBridgeType(root.type);
    const status = asBridgeStatus(root.status) ?? "local_only";
    if (!roomId || !projectId || !taskId || !roomTitle || !roomStage || !ownerRole || !createdAt || !type)
        return undefined;
    return {
        eventId: asNonEmptyString(root.eventId) ?? (0, node_crypto_1.randomUUID)(),
        type,
        status,
        roomId,
        projectId,
        taskId,
        roomTitle,
        roomStage,
        ownerRole,
        assignedExecutor: asRoomRole(root.assignedExecutor),
        taskStatus: asTaskState(root.taskStatus),
        authorRole: asRoomRole(root.authorRole),
        messageId: asNonEmptyString(root.messageId),
        messageKind: asMessageKind(root.messageKind),
        messageSnippet: asNonEmptyString(root.messageSnippet),
        decision: asNonEmptyString(root.decision),
        note: asNonEmptyString(root.note),
        requestId: asNonEmptyString(root.requestId),
        roomUrl: asNonEmptyString(root.roomUrl),
        deliveredTargets: asArray(root.deliveredTargets).map((item) => asBridgeTarget(item)).filter(Boolean),
        skippedTargets: asArray(root.skippedTargets).map((item) => asNonEmptyString(item)).filter(Boolean),
        errorTargets: asArray(root.errorTargets).map((item) => asNonEmptyString(item)).filter(Boolean),
        metadata: asObject(root.metadata),
        createdAt,
    };
}
function resolveBridgeStatus(event) {
    if (event.deliveredTargets.length > 0 && event.errorTargets.length > 0)
        return "partial";
    if (event.deliveredTargets.length > 0)
        return "delivered";
    if (event.errorTargets.length > 0 && event.skippedTargets.length === 0)
        return "failed";
    return "local_only";
}
function humanizeBridgeType(type) {
    switch (type) {
        case "room_created":
            return "room created";
        case "message_posted":
            return "message posted";
        case "handoff_recorded":
            return "handoff recorded";
        case "executor_assigned":
            return "executor assigned";
        case "review_submitted":
            return "review submitted";
        case "stage_changed":
            return "stage changed";
        default:
            return type;
    }
}
function truncateText(value, maxLength) {
    if (!value)
        return undefined;
    const trimmed = value.trim();
    if (trimmed.length <= maxLength)
        return trimmed;
    return `${trimmed.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}
function cloneEmptyStore() {
    return {
        events: [],
        updatedAt: EMPTY_STORE.updatedAt,
    };
}
function asObject(input) {
    return input !== null && typeof input === "object" ? input : undefined;
}
function asArray(input) {
    return Array.isArray(input) ? input : [];
}
function asNonEmptyString(input) {
    return typeof input === "string" && input.trim() !== "" ? input.trim() : undefined;
}
function normalizeIsoString(input) {
    const value = asNonEmptyString(input);
    if (!value)
        return undefined;
    const timestamp = Date.parse(value);
    if (!Number.isFinite(timestamp))
        return undefined;
    return new Date(timestamp).toISOString();
}
function asBridgeType(input) {
    switch (input) {
        case "room_created":
        case "message_posted":
        case "handoff_recorded":
        case "executor_assigned":
        case "review_submitted":
        case "stage_changed":
            return input;
        default:
            return undefined;
    }
}
function asBridgeStatus(input) {
    switch (input) {
        case "delivered":
        case "partial":
        case "local_only":
        case "failed":
            return input;
        default:
            return undefined;
    }
}
function asBridgeTarget(input) {
    switch (input) {
        case "discord":
        case "telegram":
            return input;
        default:
            return undefined;
    }
}
function asRoomStage(input) {
    switch (input) {
        case "intake":
        case "discussion":
        case "assigned":
        case "executing":
        case "review":
        case "completed":
            return input;
        default:
            return undefined;
    }
}
function asRoomRole(input) {
    switch (input) {
        case "human":
        case "planner":
        case "coder":
        case "reviewer":
        case "manager":
            return input;
        default:
            return undefined;
    }
}
function asTaskState(input) {
    switch (input) {
        case "todo":
        case "in_progress":
        case "blocked":
        case "done":
            return input;
        default:
            return undefined;
    }
}
function asMessageKind(input) {
    switch (input) {
        case "chat":
        case "proposal":
        case "decision":
        case "handoff":
        case "status":
        case "result":
            return input;
        default:
            return undefined;
    }
}
