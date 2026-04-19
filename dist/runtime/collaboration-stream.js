"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.openHallEventStream = openHallEventStream;
exports.openRoomEventStream = openRoomEventStream;
exports.publishHallStreamEvent = publishHallStreamEvent;
exports.publishRoomStreamEvent = publishRoomStreamEvent;
exports.streamHallDraftReply = streamHallDraftReply;
exports.completeHallDraftReply = completeHallDraftReply;
exports.abortHallDraftReply = abortHallDraftReply;
exports.streamRoomDraftReply = streamRoomDraftReply;
exports.completeRoomDraftReply = completeRoomDraftReply;
exports.beginHallDraftReply = beginHallDraftReply;
exports.isHallDraftCanceled = isHallDraftCanceled;
exports.abortHallDraftRepliesForTask = abortHallDraftRepliesForTask;
exports.pushHallDraftDelta = pushHallDraftDelta;
exports.beginRoomDraftReply = beginRoomDraftReply;
exports.pushRoomDraftDelta = pushRoomDraftDelta;
const node_crypto_1 = require("node:crypto");
const HEARTBEAT_MS = 15_000;
const hallSubscribers = new Map();
const roomSubscribers = new Map();
const activeHallDrafts = new Map();
const canceledHallDrafts = new Set();
function openHallEventStream(req, res, hallId) {
    openEventStream(req, res, hallSubscribers, hallId, {
        eventId: (0, node_crypto_1.randomUUID)(),
        scope: "hall",
        type: "connected",
        createdAt: new Date().toISOString(),
        hallId,
    });
}
function openRoomEventStream(req, res, roomId) {
    openEventStream(req, res, roomSubscribers, roomId, {
        eventId: (0, node_crypto_1.randomUUID)(),
        scope: "room",
        type: "connected",
        createdAt: new Date().toISOString(),
        roomId,
    });
}
function publishHallStreamEvent(event) {
    publishScopedEvent(hallSubscribers, event.hallId, {
        eventId: (0, node_crypto_1.randomUUID)(),
        scope: "hall",
        createdAt: new Date().toISOString(),
        ...event,
    });
}
function publishRoomStreamEvent(event) {
    publishScopedEvent(roomSubscribers, event.roomId, {
        eventId: (0, node_crypto_1.randomUUID)(),
        scope: "room",
        createdAt: new Date().toISOString(),
        ...event,
    });
}
async function streamHallDraftReply(input) {
    const draftId = beginHallDraftReply(input);
    for (const delta of chunkDraftContent(input.content)) {
        if (isHallDraftCanceled(draftId))
            break;
        pushHallDraftDelta({
            hallId: input.hallId,
            taskCardId: input.taskCardId,
            projectId: input.projectId,
            taskId: input.taskId,
            roomId: input.roomId,
            draftId,
            authorParticipantId: input.authorParticipantId,
            authorLabel: input.authorLabel,
            authorSemanticRole: input.authorSemanticRole,
            messageKind: input.messageKind,
            delta,
        });
        await yieldStreamTurn();
    }
    return draftId;
}
function completeHallDraftReply(input) {
    if (isHallDraftCanceled(input.draftId)) {
        activeHallDrafts.delete(input.draftId);
        canceledHallDrafts.delete(input.draftId);
        return;
    }
    activeHallDrafts.delete(input.draftId);
    publishHallStreamEvent({
        type: "draft_complete",
        hallId: input.hallId,
        taskCardId: input.taskCardId,
        projectId: input.projectId,
        taskId: input.taskId,
        roomId: input.roomId,
        draftId: input.draftId,
        messageId: input.messageId,
        content: input.content,
    });
}
function abortHallDraftReply(input) {
    activeHallDrafts.delete(input.draftId);
    canceledHallDrafts.add(input.draftId);
    publishHallStreamEvent({
        type: "draft_abort",
        hallId: input.hallId,
        taskCardId: input.taskCardId,
        projectId: input.projectId,
        taskId: input.taskId,
        roomId: input.roomId,
        draftId: input.draftId,
        reason: input.reason ?? "aborted",
    });
}
async function streamRoomDraftReply(input) {
    const draftId = beginRoomDraftReply(input);
    for (const delta of chunkDraftContent(input.content)) {
        pushRoomDraftDelta({
            roomId: input.roomId,
            projectId: input.projectId,
            taskId: input.taskId,
            draftId,
            authorRole: input.authorRole,
            authorLabel: input.authorLabel,
            messageKind: input.messageKind,
            delta,
        });
        await yieldStreamTurn();
    }
    return draftId;
}
function completeRoomDraftReply(input) {
    publishRoomStreamEvent({
        type: "draft_complete",
        roomId: input.roomId,
        projectId: input.projectId,
        taskId: input.taskId,
        draftId: input.draftId,
        messageId: input.messageId,
        content: input.content,
    });
}
function beginHallDraftReply(input) {
    const draftId = (0, node_crypto_1.randomUUID)();
    canceledHallDrafts.delete(draftId);
    activeHallDrafts.set(draftId, {
        hallId: input.hallId,
        taskCardId: input.taskCardId,
        projectId: input.projectId,
        taskId: input.taskId,
        roomId: input.roomId,
    });
    publishHallStreamEvent({
        type: "draft_start",
        hallId: input.hallId,
        taskCardId: input.taskCardId,
        projectId: input.projectId,
        taskId: input.taskId,
        roomId: input.roomId,
        draftId,
        authorParticipantId: input.authorParticipantId,
        authorLabel: input.authorLabel,
        authorSemanticRole: input.authorSemanticRole,
        messageKind: input.messageKind,
        content: "",
    });
    return draftId;
}
function isHallDraftCanceled(draftId) {
    return canceledHallDrafts.has(draftId);
}
function abortHallDraftRepliesForTask(input) {
    const abortedDraftIds = [];
    for (const [draftId, draft] of activeHallDrafts.entries()) {
        if (draft.hallId !== input.hallId)
            continue;
        const matchesTaskCard = input.taskCardId && draft.taskCardId === input.taskCardId;
        const matchesProjectTask = input.projectId && input.taskId && draft.projectId === input.projectId && draft.taskId === input.taskId;
        const matchesRoom = input.roomId && draft.roomId === input.roomId;
        if (!matchesTaskCard && !matchesProjectTask && !matchesRoom)
            continue;
        abortHallDraftReply({
            hallId: draft.hallId,
            taskCardId: draft.taskCardId,
            projectId: draft.projectId,
            taskId: draft.taskId,
            roomId: draft.roomId,
            draftId,
            reason: input.reason ?? "aborted_by_operator",
        });
        abortedDraftIds.push(draftId);
    }
    return abortedDraftIds;
}
function pushHallDraftDelta(input) {
    if (!input.delta)
        return;
    publishHallStreamEvent({
        type: "draft_delta",
        hallId: input.hallId,
        taskCardId: input.taskCardId,
        projectId: input.projectId,
        taskId: input.taskId,
        roomId: input.roomId,
        draftId: input.draftId,
        authorParticipantId: input.authorParticipantId,
        authorLabel: input.authorLabel,
        authorSemanticRole: input.authorSemanticRole,
        messageKind: input.messageKind,
        delta: input.delta,
    });
}
function beginRoomDraftReply(input) {
    const draftId = (0, node_crypto_1.randomUUID)();
    publishRoomStreamEvent({
        type: "draft_start",
        roomId: input.roomId,
        projectId: input.projectId,
        taskId: input.taskId,
        draftId,
        authorRole: input.authorRole,
        authorLabel: input.authorLabel,
        messageKind: input.messageKind,
        content: "",
    });
    return draftId;
}
function pushRoomDraftDelta(input) {
    if (!input.delta)
        return;
    publishRoomStreamEvent({
        type: "draft_delta",
        roomId: input.roomId,
        projectId: input.projectId,
        taskId: input.taskId,
        draftId: input.draftId,
        authorRole: input.authorRole,
        authorLabel: input.authorLabel,
        messageKind: input.messageKind,
        delta: input.delta,
    });
}
function openEventStream(req, res, registry, targetId, connectedEvent) {
    res.writeHead(200, {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-store, no-cache, must-revalidate, max-age=0",
        connection: "keep-alive",
        "x-accel-buffering": "no",
    });
    res.flushHeaders?.();
    res.write(`retry: 1000\n\n`);
    const subscriberId = (0, node_crypto_1.randomUUID)();
    const scoped = registry.get(targetId) ?? new Map();
    const heartbeat = setInterval(() => {
        try {
            res.write(`: keep-alive ${Date.now()}\n\n`);
        }
        catch {
            cleanup();
        }
    }, HEARTBEAT_MS);
    const subscriber = { subscriberId, res, heartbeat };
    scoped.set(subscriberId, subscriber);
    registry.set(targetId, scoped);
    writeStreamEvent(res, connectedEvent);
    const cleanup = () => {
        clearInterval(heartbeat);
        const current = registry.get(targetId);
        if (!current)
            return;
        current.delete(subscriberId);
        if (current.size === 0)
            registry.delete(targetId);
    };
    req.on("close", cleanup);
    res.on("close", cleanup);
    res.on("error", cleanup);
}
function publishScopedEvent(registry, targetId, event) {
    const scoped = registry.get(targetId);
    if (!scoped || scoped.size === 0)
        return;
    for (const subscriber of scoped.values()) {
        try {
            writeStreamEvent(subscriber.res, event);
        }
        catch {
            clearInterval(subscriber.heartbeat);
            scoped.delete(subscriber.subscriberId);
        }
    }
    if (scoped.size === 0)
        registry.delete(targetId);
}
function writeStreamEvent(res, event) {
    res.write(`event: collaboration\nid: ${event.eventId}\ndata: ${JSON.stringify(event)}\n\n`);
}
function chunkDraftContent(content) {
    const trimmed = content.trim();
    if (!trimmed)
        return [""];
    const chunks = [];
    let current = "";
    for (const token of trimmed.split(/(\s+)/).filter(Boolean)) {
        if (token.length > 48) {
            if (current) {
                chunks.push(current);
                current = "";
            }
            for (let index = 0; index < token.length; index += 32) {
                chunks.push(token.slice(index, index + 32));
            }
            continue;
        }
        if ((current + token).length > 48 && current) {
            chunks.push(current);
            current = token;
            continue;
        }
        current += token;
    }
    if (current)
        chunks.push(current);
    return chunks.length > 0 ? chunks : [trimmed];
}
function yieldStreamTurn() {
    return new Promise((resolve) => setImmediate(resolve));
}
