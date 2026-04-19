"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.COLLABORATION_HALL_SUMMARIES_PATH = void 0;
exports.loadCollaborationHallSummaryStore = loadCollaborationHallSummaryStore;
exports.saveCollaborationHallSummaryStore = saveCollaborationHallSummaryStore;
exports.getCollaborationHallSummary = getCollaborationHallSummary;
exports.getHallTaskSummary = getHallTaskSummary;
exports.upsertCollaborationHallSummary = upsertCollaborationHallSummary;
exports.upsertHallTaskSummary = upsertHallTaskSummary;
exports.buildCollaborationHallSummary = buildCollaborationHallSummary;
exports.buildHallTaskSummary = buildHallTaskSummary;
const promises_1 = require("node:fs/promises");
const runtime_path_1 = require("./runtime-path");
const RUNTIME_DIR = (0, runtime_path_1.getRuntimeDir)();
exports.COLLABORATION_HALL_SUMMARIES_PATH = (0, runtime_path_1.resolveRuntimePath)("collaboration-hall-summaries.json");
const EMPTY_SUMMARY_STORE = {
    hallSummaries: [],
    taskSummaries: [],
    updatedAt: "1970-01-01T00:00:00.000Z",
};
async function loadCollaborationHallSummaryStore() {
    try {
        const raw = await (0, promises_1.readFile)(exports.COLLABORATION_HALL_SUMMARIES_PATH, "utf8");
        return normalizeSummaryStore(JSON.parse(raw));
    }
    catch {
        return cloneEmptySummaryStore();
    }
}
async function saveCollaborationHallSummaryStore(next) {
    const normalized = normalizeSummaryStore({
        ...next,
        updatedAt: new Date().toISOString(),
    });
    await (0, promises_1.mkdir)(RUNTIME_DIR, { recursive: true });
    const tempPath = `${exports.COLLABORATION_HALL_SUMMARIES_PATH}.tmp-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    await (0, promises_1.writeFile)(tempPath, JSON.stringify(normalized, null, 2), "utf8");
    await (0, promises_1.rename)(tempPath, exports.COLLABORATION_HALL_SUMMARIES_PATH);
    return exports.COLLABORATION_HALL_SUMMARIES_PATH;
}
function getCollaborationHallSummary(store, hallId) {
    return store.hallSummaries.find((summary) => summary.hallId === hallId.trim());
}
function getHallTaskSummary(store, taskCardId) {
    return store.taskSummaries.find((summary) => summary.taskCardId === taskCardId.trim());
}
async function upsertCollaborationHallSummary(hall, messages, taskCards) {
    const store = await loadCollaborationHallSummaryStore();
    const summary = buildCollaborationHallSummary(hall, messages, taskCards);
    const index = store.hallSummaries.findIndex((item) => item.hallId === summary.hallId);
    if (index >= 0)
        store.hallSummaries[index] = summary;
    else
        store.hallSummaries.push(summary);
    store.updatedAt = summary.updatedAt;
    const path = await saveCollaborationHallSummaryStore(store);
    return { path, summary };
}
async function upsertHallTaskSummary(taskCard, messages) {
    const store = await loadCollaborationHallSummaryStore();
    const summary = buildHallTaskSummary(taskCard, messages);
    const index = store.taskSummaries.findIndex((item) => item.taskCardId === summary.taskCardId);
    if (index >= 0)
        store.taskSummaries[index] = summary;
    else
        store.taskSummaries.push(summary);
    store.updatedAt = summary.updatedAt;
    const path = await saveCollaborationHallSummaryStore(store);
    return { path, summary };
}
function buildCollaborationHallSummary(hall, messages, taskCards) {
    const orderedMessages = [...messages].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    const lastMessage = orderedMessages.at(-1);
    const activeTaskCount = taskCards.filter((card) => card.stage !== "completed" && card.stage !== "blocked").length;
    const waitingReviewCount = taskCards.filter((card) => card.stage === "review").length;
    const blockedTaskCount = taskCards.filter((card) => card.stage === "blocked").length;
    const headline = lastMessage?.content ??
        (activeTaskCount > 0
            ? `Hall is tracking ${activeTaskCount} active task${activeTaskCount === 1 ? "" : "s"}.`
            : "The hall is ready for the next request.");
    return {
        hallId: hall.hallId,
        headline: headline.length > 220 ? `${headline.slice(0, 217)}...` : headline,
        activeTaskCount,
        waitingReviewCount,
        blockedTaskCount,
        currentSpeakerLabel: lastMessage?.authorLabel,
        updatedAt: hall.updatedAt,
    };
}
function buildHallTaskSummary(taskCard, messages) {
    const scopedMessages = messages
        .filter((message) => message.taskCardId === taskCard.taskCardId || message.taskId === taskCard.taskId)
        .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    const lastSignal = scopedMessages.at(-1);
    const headline = taskCard.decision ??
        taskCard.proposal ??
        taskCard.latestSummary ??
        lastSignal?.content ??
        taskCard.title;
    const nextAction = taskCard.stage === "discussion"
        ? taskCard.plannedExecutionOrder.length > 0
            ? `Finish discussion, then confirm whether the execution order should start with ${taskCard.plannedExecutionOrder[0]}.`
            : "Finish discussion and let the manager close with a decision."
        : taskCard.stage === "execution"
            ? taskCard.plannedExecutionOrder.length > 0
                ? `${taskCard.currentOwnerLabel ?? "Assigned owner"} should keep posting execution updates, then hand off to ${taskCard.plannedExecutionOrder[0]}.`
                : `${taskCard.currentOwnerLabel ?? "Assigned owner"} should keep posting execution updates.`
            : taskCard.stage === "review"
                ? "Reviewer should approve or reject the current result."
                : taskCard.stage === "blocked"
                    ? "Resolve the blockers or hand the task to a new owner."
                    : "Completed. Review the final evidence if needed.";
    return {
        taskCardId: taskCard.taskCardId,
        projectId: taskCard.projectId,
        taskId: taskCard.taskId,
        headline: headline.length > 220 ? `${headline.slice(0, 217)}...` : headline,
        currentOwnerLabel: taskCard.currentOwnerLabel,
        nextAction,
        stage: taskCard.stage,
        blockerCount: taskCard.blockers.length,
        updatedAt: taskCard.updatedAt,
    };
}
function normalizeSummaryStore(input) {
    const root = asObject(input);
    if (!root)
        return cloneEmptySummaryStore();
    return {
        hallSummaries: asArray(root.hallSummaries)
            .map((item) => normalizeHallSummary(item))
            .filter((item) => Boolean(item)),
        taskSummaries: asArray(root.taskSummaries)
            .map((item) => normalizeTaskSummary(item))
            .filter((item) => Boolean(item)),
        updatedAt: normalizeIsoString(root.updatedAt) ?? EMPTY_SUMMARY_STORE.updatedAt,
    };
}
function normalizeHallSummary(input) {
    const root = asObject(input);
    if (!root)
        return undefined;
    const hallId = asNonEmptyString(root.hallId);
    const headline = asNonEmptyString(root.headline);
    const updatedAt = normalizeIsoString(root.updatedAt);
    if (!hallId || !headline || !updatedAt)
        return undefined;
    return {
        hallId,
        headline,
        activeTaskCount: asFiniteNumber(root.activeTaskCount) ?? 0,
        waitingReviewCount: asFiniteNumber(root.waitingReviewCount) ?? 0,
        blockedTaskCount: asFiniteNumber(root.blockedTaskCount) ?? 0,
        currentSpeakerLabel: asNonEmptyString(root.currentSpeakerLabel),
        updatedAt,
    };
}
function normalizeTaskSummary(input) {
    const root = asObject(input);
    if (!root)
        return undefined;
    const taskCardId = asNonEmptyString(root.taskCardId);
    const projectId = asNonEmptyString(root.projectId);
    const taskId = asNonEmptyString(root.taskId);
    const headline = asNonEmptyString(root.headline);
    const stage = root.stage;
    const updatedAt = normalizeIsoString(root.updatedAt);
    if (!taskCardId ||
        !projectId ||
        !taskId ||
        !headline ||
        (stage !== "discussion" && stage !== "execution" && stage !== "review" && stage !== "blocked" && stage !== "completed") ||
        !updatedAt) {
        return undefined;
    }
    return {
        taskCardId,
        projectId,
        taskId,
        headline,
        currentOwnerLabel: asNonEmptyString(root.currentOwnerLabel),
        nextAction: asNonEmptyString(root.nextAction) ?? "Open the task card and inspect the latest state.",
        stage,
        blockerCount: asFiniteNumber(root.blockerCount) ?? 0,
        updatedAt,
    };
}
function cloneEmptySummaryStore() {
    return {
        hallSummaries: [],
        taskSummaries: [],
        updatedAt: EMPTY_SUMMARY_STORE.updatedAt,
    };
}
function asObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value)
        ? value
        : undefined;
}
function asArray(value) {
    return Array.isArray(value) ? value : [];
}
function asNonEmptyString(value) {
    return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}
function asFiniteNumber(value) {
    return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}
function normalizeIsoString(value) {
    if (typeof value !== "string")
        return undefined;
    const parsed = Date.parse(value);
    if (!Number.isFinite(parsed))
        return undefined;
    return new Date(parsed).toISOString();
}
