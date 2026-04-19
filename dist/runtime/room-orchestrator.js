"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.recordRoomHandoff = recordRoomHandoff;
exports.postRoomMessage = postRoomMessage;
exports.runDiscussionRound = runDiscussionRound;
exports.assignRoomExecution = assignRoomExecution;
exports.submitRoomReview = submitRoomReview;
exports.refreshRoomSummary = refreshRoomSummary;
exports.readRoomDetail = readRoomDetail;
const agent_dispatch_1 = require("./agent-dispatch");
const collaboration_stream_1 = require("./collaboration-stream");
const chat_store_1 = require("./chat-store");
const chat_summary_store_1 = require("./chat-summary-store");
const turn_policy_1 = require("./turn-policy");
const task_store_1 = require("./task-store");
async function recordRoomHandoff(input) {
    let room = await requireRoom(input.roomId);
    const generatedMessages = [];
    const handoff = await (0, chat_store_1.createChatHandoff)({
        roomId: room.roomId,
        fromRole: input.fromRole,
        toRole: input.toRole,
        note: input.note,
    });
    generatedMessages.push(await appendStreamedGeneratedRoomMessage({
        roomId: room.roomId,
        projectId: room.projectId,
        taskId: room.taskId,
        kind: "handoff",
        authorRole: input.fromRole === "human" ? "manager" : input.fromRole,
        authorLabel: titleCaseRole(input.fromRole === "human" ? "manager" : input.fromRole),
        content: `${titleCaseRole(input.fromRole)} handed the room to ${titleCaseRole(input.toRole)}.`,
        payload: {
            fromRole: handoff.handoff.fromRole,
            targetRole: handoff.handoff.toRole,
            handoffId: handoff.handoff.handoffId,
            status: "handoff_recorded",
        },
    }));
    room = (await (0, chat_store_1.updateChatRoom)({ roomId: room.roomId, ownerRole: input.toRole })).room;
    const summary = await refreshRoomSummary(room.roomId);
    return {
        room,
        summary,
        generatedMessages,
    };
}
async function postRoomMessage(input) {
    const created = await (0, chat_store_1.appendChatMessage)(input);
    let room = created.room;
    const generatedMessages = [];
    if (created.message.authorRole === "human" && (room.stage === "intake" || room.stage === "discussion")) {
        if (room.stage === "intake") {
            room = (await (0, chat_store_1.updateChatRoom)({
                roomId: room.roomId,
                stage: "discussion",
                ownerRole: "planner",
            })).room;
        }
        const discussion = await runDiscussionRound(room.roomId);
        room = discussion.room;
        generatedMessages.push(...discussion.generatedMessages);
    }
    else if (created.message.authorRole === room.assignedExecutor && room.stage === "assigned") {
        room = (await (0, chat_store_1.updateChatRoom)({
            roomId: room.roomId,
            stage: "executing",
            ownerRole: room.assignedExecutor,
        })).room;
    }
    const summary = await refreshRoomSummary(room.roomId);
    return {
        room,
        message: created.message,
        summary,
        generatedMessages,
    };
}
async function runDiscussionRound(roomId) {
    let room = await requireRoom(roomId);
    const task = await requireTaskForRoom(room);
    const generatedMessages = [];
    while (true) {
        const messages = await readRoomMessages(room.roomId);
        const role = (0, turn_policy_1.nextDiscussionRole)(room, messages);
        if (!role)
            break;
        const dispatch = (0, agent_dispatch_1.buildDiscussionDispatchMessage)(role, {
            roomId: room.roomId,
            task,
            recentMessages: messages,
        });
        const message = await appendStreamedGeneratedRoomMessage({
            roomId: dispatch.roomId,
            projectId: task.projectId,
            taskId: task.taskId,
            kind: dispatch.kind ?? "chat",
            authorRole: dispatch.authorRole,
            authorLabel: dispatch.authorLabel ?? titleCaseRole(dispatch.authorRole),
            content: dispatch.content,
            payload: dispatch.payload,
            mentions: dispatch.mentions,
            participantId: dispatch.participantId,
            sessionKey: dispatch.sessionKey,
        });
        generatedMessages.push(message);
        room = (await (0, chat_store_1.updateChatRoom)({
            roomId: room.roomId,
            stage: "discussion",
            ownerRole: role,
            assignedExecutor: message.payload?.executor ?? room.assignedExecutor,
            proposal: message.payload?.proposal ?? room.proposal,
            decision: message.payload?.decision ?? room.decision,
            doneWhen: message.payload?.doneWhen ?? room.doneWhen,
        })).room;
    }
    const summary = await refreshRoomSummary(room.roomId);
    return {
        room,
        summary,
        generatedMessages,
    };
}
async function assignRoomExecution(input) {
    let room = await requireRoom(input.roomId);
    const task = await requireTaskForRoom(room);
    const executor = input.executorRole ?? room.assignedExecutor ?? "coder";
    const generatedMessages = [];
    const handoff = await (0, chat_store_1.createChatHandoff)({
        roomId: room.roomId,
        fromRole: room.ownerRole,
        toRole: executor,
        note: input.note,
    });
    generatedMessages.push(await appendStreamedGeneratedRoomMessage({
        roomId: room.roomId,
        projectId: room.projectId,
        taskId: room.taskId,
        kind: "handoff",
        authorRole: "manager",
        authorLabel: "Manager",
        content: `Manager handed "${task.title}" to ${titleCaseRole(executor)}.`,
        payload: {
            fromRole: handoff.handoff.fromRole,
            targetRole: handoff.handoff.toRole,
            handoffId: handoff.handoff.handoffId,
            executor,
            status: "handoff_recorded",
            taskStatus: "in_progress",
        },
    }));
    room = (await (0, chat_store_1.updateChatRoom)({
        roomId: room.roomId,
        stage: "assigned",
        ownerRole: executor,
        assignedExecutor: executor,
    })).room;
    const patchedTask = await (0, task_store_1.patchTask)({
        taskId: task.taskId,
        projectId: task.projectId,
        status: "in_progress",
        owner: executor,
        roomId: room.roomId,
    });
    if (input.autoStartExecution !== false) {
        const executionStartedMessage = (0, agent_dispatch_1.buildExecutionStartedMessage)(room.roomId, executor, patchedTask.task);
        generatedMessages.push(await appendStreamedGeneratedRoomMessage({
            roomId: executionStartedMessage.roomId,
            projectId: room.projectId,
            taskId: room.taskId,
            kind: executionStartedMessage.kind ?? "status",
            authorRole: executionStartedMessage.authorRole,
            authorLabel: executionStartedMessage.authorLabel ?? titleCaseRole(executionStartedMessage.authorRole),
            content: executionStartedMessage.content,
            payload: executionStartedMessage.payload,
            mentions: executionStartedMessage.mentions,
            participantId: executionStartedMessage.participantId,
            sessionKey: executionStartedMessage.sessionKey,
        }));
        room = (await (0, chat_store_1.updateChatRoom)({
            roomId: room.roomId,
            stage: "executing",
            ownerRole: executor,
        })).room;
    }
    const summary = await refreshRoomSummary(room.roomId);
    return {
        room,
        task: patchedTask.task,
        summary,
        generatedMessages,
    };
}
async function submitRoomReview(input) {
    let room = await requireRoom(input.roomId);
    const task = await requireTaskForRoom(room);
    const generatedMessages = [];
    const nextTaskStatus = input.outcome === "approved" ? "done" : input.blockTask ? "blocked" : "in_progress";
    const reviewMessage = (0, agent_dispatch_1.buildReviewOutcomeMessage)({
        roomId: room.roomId,
        outcome: input.outcome,
        note: input.note,
        taskStatus: nextTaskStatus,
    });
    generatedMessages.push(await appendStreamedGeneratedRoomMessage({
        roomId: reviewMessage.roomId,
        projectId: room.projectId,
        taskId: room.taskId,
        kind: reviewMessage.kind ?? "result",
        authorRole: reviewMessage.authorRole,
        authorLabel: reviewMessage.authorLabel ?? titleCaseRole(reviewMessage.authorRole),
        content: reviewMessage.content,
        payload: reviewMessage.payload,
        mentions: reviewMessage.mentions,
        participantId: reviewMessage.participantId,
        sessionKey: reviewMessage.sessionKey,
    }));
    room = (await (0, chat_store_1.updateChatRoom)({
        roomId: room.roomId,
        stage: input.outcome === "approved" ? "completed" : "review",
        ownerRole: input.outcome === "approved" ? "manager" : room.assignedExecutor ?? "coder",
    })).room;
    const patchedTask = await (0, task_store_1.patchTask)({
        taskId: task.taskId,
        projectId: task.projectId,
        status: nextTaskStatus,
        owner: input.outcome === "approved"
            ? room.ownerRole
            : room.assignedExecutor ?? task.owner,
        roomId: room.roomId,
    });
    const summary = await refreshRoomSummary(room.roomId);
    return {
        room,
        task: patchedTask.task,
        summary,
        generatedMessages,
    };
}
async function refreshRoomSummary(roomId) {
    const room = await requireRoom(roomId);
    const messages = await readRoomMessages(room.roomId);
    return (await (0, chat_summary_store_1.upsertChatRoomSummary)(room, messages)).summary;
}
async function readRoomDetail(roomId) {
    const room = await requireRoom(roomId);
    const messages = await readRoomMessages(roomId);
    const summary = (0, chat_summary_store_1.buildChatRoomSummary)(room, messages);
    return { room, messages, summary };
}
async function requireRoom(roomId) {
    const store = await (0, chat_store_1.loadChatRoomStore)();
    const room = (0, chat_store_1.getChatRoom)(store, roomId);
    if (!room) {
        throw new chat_store_1.ChatStoreValidationError(`roomId '${roomId}' was not found.`, ["roomId"], 404);
    }
    return room;
}
async function requireTaskForRoom(room) {
    const taskStore = await (0, task_store_1.loadTaskStore)();
    const task = taskStore.tasks.find((item) => item.projectId === room.projectId && item.taskId === room.taskId);
    if (!task) {
        throw new chat_store_1.ChatStoreValidationError(`task '${room.projectId}:${room.taskId}' linked to room '${room.roomId}' was not found.`, ["taskId"], 404);
    }
    return task;
}
async function readRoomMessages(roomId) {
    const store = await (0, chat_store_1.loadChatMessageStore)();
    return (0, chat_store_1.listChatMessages)(store, roomId);
}
async function appendStreamedGeneratedRoomMessage(input) {
    const draftId = await (0, collaboration_stream_1.streamRoomDraftReply)({
        roomId: input.roomId,
        projectId: input.projectId,
        taskId: input.taskId,
        authorRole: input.authorRole,
        authorLabel: input.authorLabel,
        messageKind: input.kind,
        content: input.content,
    });
    const message = (await (0, chat_store_1.appendChatMessage)({
        roomId: input.roomId,
        kind: input.kind,
        authorRole: input.authorRole,
        authorLabel: input.authorLabel,
        content: input.content,
        mentions: input.mentions,
        participantId: input.participantId,
        sessionKey: input.sessionKey,
        payload: input.payload,
    })).message;
    (0, collaboration_stream_1.completeRoomDraftReply)({
        roomId: input.roomId,
        projectId: input.projectId,
        taskId: input.taskId,
        draftId,
        messageId: message.messageId,
        content: input.content,
    });
    return message;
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
