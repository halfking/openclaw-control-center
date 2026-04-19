"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CHAT_SUMMARIES_PATH = void 0;
exports.loadChatSummaryStore = loadChatSummaryStore;
exports.saveChatSummaryStore = saveChatSummaryStore;
exports.getChatRoomSummary = getChatRoomSummary;
exports.listChatRoomSummaries = listChatRoomSummaries;
exports.upsertChatRoomSummary = upsertChatRoomSummary;
exports.buildChatRoomSummary = buildChatRoomSummary;
const promises_1 = require("node:fs/promises");
const node_path_1 = require("node:path");
const RUNTIME_DIR = (0, node_path_1.join)(process.cwd(), "runtime");
exports.CHAT_SUMMARIES_PATH = (0, node_path_1.join)(RUNTIME_DIR, "chat-summaries.json");
const EMPTY_SUMMARY_STORE = {
    summaries: [],
    updatedAt: "1970-01-01T00:00:00.000Z",
};
async function loadChatSummaryStore() {
    try {
        const raw = await (0, promises_1.readFile)(exports.CHAT_SUMMARIES_PATH, "utf8");
        return normalizeChatSummaryStore(JSON.parse(raw));
    }
    catch {
        return cloneEmptySummaryStore();
    }
}
async function saveChatSummaryStore(next) {
    const normalized = normalizeChatSummaryStore({
        ...next,
        updatedAt: new Date().toISOString(),
    });
    await (0, promises_1.mkdir)(RUNTIME_DIR, { recursive: true });
    await (0, promises_1.writeFile)(exports.CHAT_SUMMARIES_PATH, JSON.stringify(normalized, null, 2), "utf8");
    return exports.CHAT_SUMMARIES_PATH;
}
function getChatRoomSummary(store, roomId) {
    return store.summaries.find((summary) => summary.roomId === roomId.trim());
}
function listChatRoomSummaries(store) {
    return [...store.summaries].sort((a, b) => toSortableMs(b.updatedAt) - toSortableMs(a.updatedAt));
}
async function upsertChatRoomSummary(room, messages) {
    const store = await loadChatSummaryStore();
    const summary = buildChatRoomSummary(room, messages);
    const existingIndex = store.summaries.findIndex((item) => item.roomId === room.roomId);
    if (existingIndex >= 0) {
        store.summaries[existingIndex] = summary;
    }
    else {
        store.summaries.push(summary);
    }
    store.updatedAt = summary.updatedAt;
    const path = await saveChatSummaryStore(store);
    return { path, summary };
}
function buildChatRoomSummary(room, messages) {
    const ordered = [...messages].sort((a, b) => toSortableMs(a.createdAt) - toSortableMs(b.createdAt));
    const lastDecisionMessage = [...ordered]
        .reverse()
        .find((message) => message.kind === "decision" || message.payload?.decision);
    const lastProposalMessage = [...ordered]
        .reverse()
        .find((message) => message.kind === "proposal" || message.payload?.proposal);
    const latestHumanMessage = [...ordered].reverse().find((message) => message.authorRole === "human");
    const latestQuestion = extractQuestion(latestHumanMessage?.content ?? "");
    const openQuestions = latestQuestion ? [latestQuestion] : [];
    const headline = resolveHeadline(room, lastDecisionMessage, lastProposalMessage);
    const latestDecision = lastDecisionMessage?.payload?.decision ?? room.decision;
    const currentOwner = resolveCurrentOwner(room.stage, room.ownerRole, room.assignedExecutor);
    return {
        roomId: room.roomId,
        headline,
        latestDecision,
        currentOwner,
        nextAction: buildNextAction(room.stage, room.assignedExecutor, latestDecision),
        openQuestions,
        messageCount: ordered.length,
        updatedAt: room.updatedAt,
    };
}
function resolveHeadline(room, lastDecisionMessage, lastProposalMessage) {
    const decision = lastDecisionMessage?.payload?.decision ?? room.decision;
    if (decision)
        return decision;
    const proposal = lastProposalMessage?.payload?.proposal ?? room.proposal;
    if (proposal)
        return proposal;
    return room.title;
}
function resolveCurrentOwner(stage, ownerRole, assignedExecutor) {
    if ((stage === "assigned" || stage === "executing") && assignedExecutor)
        return assignedExecutor;
    return ownerRole;
}
function buildNextAction(stage, assignedExecutor, latestDecision) {
    if (stage === "intake")
        return "Collect the first human request and begin discussion.";
    if (stage === "discussion")
        return "Finish planner/coder/reviewer discussion and capture a manager decision.";
    if (stage === "assigned") {
        return assignedExecutor
            ? `${titleCaseRole(assignedExecutor)} should acknowledge the handoff and start execution.`
            : "Confirm the executor and acknowledge the handoff.";
    }
    if (stage === "executing")
        return "Keep posting execution status until the task is ready for review.";
    if (stage === "review")
        return "Approve or reject the execution result and sync the task state.";
    return latestDecision ? `Completed: ${latestDecision}` : "Completed and waiting for follow-up.";
}
function extractQuestion(content) {
    const trimmed = content.trim();
    if (!trimmed)
        return undefined;
    const match = trimmed.match(/([^?？]+\?|[^?？]+？)$/u);
    if (!match)
        return undefined;
    const question = match[1].trim();
    return question.length > 220 ? `${question.slice(0, 217)}...` : question;
}
function titleCaseRole(role) {
    if (role === "human")
        return "Operator";
    if (role === "planner")
        return "Planner";
    if (role === "coder")
        return "Coder";
    if (role === "reviewer")
        return "Reviewer";
    return "Manager";
}
function normalizeChatSummaryStore(input) {
    const obj = asObject(input);
    if (!obj)
        return cloneEmptySummaryStore();
    return {
        summaries: normalizeSummaries(asArray(obj.summaries)),
        updatedAt: asIsoString(obj.updatedAt),
    };
}
function normalizeSummaries(summaries) {
    if (!summaries)
        return [];
    return summaries
        .map((summary) => normalizeSummary(summary))
        .filter((summary) => Boolean(summary))
        .sort((a, b) => toSortableMs(b.updatedAt) - toSortableMs(a.updatedAt));
}
function normalizeSummary(input) {
    const obj = asObject(input);
    if (!obj)
        return null;
    const roomId = asString(obj.roomId)?.trim();
    const headline = asString(obj.headline)?.trim();
    if (!roomId || !headline)
        return null;
    return {
        roomId,
        headline,
        latestDecision: asString(obj.latestDecision)?.trim() || undefined,
        currentOwner: normalizeOptionalRole(asString(obj.currentOwner)),
        nextAction: asString(obj.nextAction)?.trim() || "Open the room and review the latest state.",
        openQuestions: toStringArray(obj.openQuestions, 220),
        messageCount: asFiniteNumber(obj.messageCount) ?? 0,
        updatedAt: asIsoString(obj.updatedAt),
    };
}
function cloneEmptySummaryStore() {
    return {
        summaries: [],
        updatedAt: EMPTY_SUMMARY_STORE.updatedAt,
    };
}
function normalizeOptionalRole(value) {
    if (value === "human" || value === "planner" || value === "coder" || value === "reviewer" || value === "manager") {
        return value;
    }
    return undefined;
}
function toStringArray(value, maxLength) {
    if (!Array.isArray(value))
        return [];
    return [...new Set(value
            .filter((item) => typeof item === "string")
            .map((item) => item.trim())
            .filter((item) => item.length > 0)
            .map((item) => (item.length > maxLength ? `${item.slice(0, maxLength - 3)}...` : item)))];
}
function asObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value)
        ? value
        : undefined;
}
function asArray(value) {
    return Array.isArray(value) ? value : undefined;
}
function asString(value) {
    return typeof value === "string" ? value : undefined;
}
function asFiniteNumber(value) {
    return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}
function asIsoString(value) {
    if (typeof value === "string" && !Number.isNaN(Date.parse(value))) {
        return new Date(value).toISOString();
    }
    return new Date().toISOString();
}
function toSortableMs(value) {
    const parsed = value ? Date.parse(value) : Number.NaN;
    return Number.isFinite(parsed) ? parsed : 0;
}
