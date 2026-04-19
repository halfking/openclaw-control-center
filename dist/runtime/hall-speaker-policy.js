"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildDiscussionParticipantQueue = buildDiscussionParticipantQueue;
exports.openDiscussionCycle = openDiscussionCycle;
exports.markDiscussionSpeakerComplete = markDiscussionSpeakerComplete;
exports.closeDiscussionCycle = closeDiscussionCycle;
exports.resolveNextDiscussionSpeaker = resolveNextDiscussionSpeaker;
exports.resolveDefaultSpeakerForStage = resolveDefaultSpeakerForStage;
exports.coerceTaskStage = coerceTaskStage;
const node_crypto_1 = require("node:crypto");
const hall_role_resolver_1 = require("./hall-role-resolver");
const DISCUSSION_ROLE_ORDER = ["planner", "coder", "reviewer", "manager"];
function buildDiscussionParticipantQueue(participants) {
    const queue = [];
    for (const role of DISCUSSION_ROLE_ORDER) {
        const participant = (0, hall_role_resolver_1.pickPrimaryParticipantByRole)(participants, role);
        if (participant && !queue.includes(participant.participantId)) {
            queue.push(participant.participantId);
        }
    }
    return queue;
}
function openDiscussionCycle(taskCard, openedByParticipantId, participants, expectedParticipantIds, openedAt = new Date().toISOString()) {
    const cycle = {
        cycleId: (0, node_crypto_1.randomUUID)(),
        openedAt,
        openedByParticipantId,
        expectedParticipantIds: expectedParticipantIds && expectedParticipantIds.length > 0
            ? expectedParticipantIds
            : buildDiscussionParticipantQueue(participants),
        completedParticipantIds: [],
    };
    return {
        ...taskCard,
        stage: "discussion",
        discussionCycle: cycle,
        updatedAt: openedAt,
    };
}
function markDiscussionSpeakerComplete(taskCard, participantId, at = new Date().toISOString()) {
    const cycle = taskCard.discussionCycle;
    if (!cycle)
        return taskCard;
    if (cycle.completedParticipantIds.includes(participantId))
        return taskCard;
    return {
        ...taskCard,
        discussionCycle: {
            ...cycle,
            completedParticipantIds: [...cycle.completedParticipantIds, participantId],
        },
        updatedAt: at,
    };
}
function closeDiscussionCycle(taskCard, at = new Date().toISOString()) {
    const cycle = taskCard.discussionCycle;
    if (!cycle)
        return taskCard;
    return {
        ...taskCard,
        discussionCycle: {
            ...cycle,
            closedAt: at,
        },
        updatedAt: at,
    };
}
function resolveNextDiscussionSpeaker(taskCard) {
    const cycle = taskCard.discussionCycle;
    if (!cycle || cycle.closedAt)
        return undefined;
    return cycle.expectedParticipantIds.find((participantId) => !cycle.completedParticipantIds.includes(participantId));
}
function resolveDefaultSpeakerForStage(taskCard, participants) {
    if (!taskCard) {
        return (0, hall_role_resolver_1.pickPrimaryParticipantByRole)(participants, "planner")?.participantId ?? participants[0]?.participantId;
    }
    if (taskCard.stage === "discussion") {
        return resolveNextDiscussionSpeaker(taskCard) ?? (0, hall_role_resolver_1.pickPrimaryParticipantByRole)(participants, "manager")?.participantId;
    }
    if (taskCard.stage === "execution") {
        return taskCard.currentOwnerParticipantId;
    }
    if (taskCard.stage === "review") {
        return (0, hall_role_resolver_1.pickPrimaryParticipantByRole)(participants, "reviewer")?.participantId
            ?? (0, hall_role_resolver_1.pickPrimaryParticipantByRole)(participants, "manager")?.participantId;
    }
    if (taskCard.stage === "blocked") {
        return (0, hall_role_resolver_1.pickPrimaryParticipantByRole)(participants, "manager")?.participantId;
    }
    return taskCard.currentOwnerParticipantId ?? (0, hall_role_resolver_1.pickPrimaryParticipantByRole)(participants, "manager")?.participantId;
}
function coerceTaskStage(taskCard, nextStage, updatedAt = new Date().toISOString()) {
    return {
        ...taskCard,
        stage: nextStage,
        updatedAt,
    };
}
