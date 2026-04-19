"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DISCUSSION_SEQUENCE = void 0;
exports.nextDiscussionRole = nextDiscussionRole;
exports.isDiscussionRoundComplete = isDiscussionRoundComplete;
exports.roleCanSpeak = roleCanSpeak;
exports.findLastHumanMessageIndex = findLastHumanMessageIndex;
exports.DISCUSSION_SEQUENCE = ["planner", "coder", "reviewer", "manager"];
function nextDiscussionRole(room, messages) {
    if (room.stage !== "discussion")
        return undefined;
    const lastHumanIndex = findLastHumanMessageIndex(messages);
    const roundMessages = lastHumanIndex >= 0 ? messages.slice(lastHumanIndex + 1) : messages;
    const responded = new Set(roundMessages
        .map((message) => message.authorRole)
        .filter((role) => exports.DISCUSSION_SEQUENCE.includes(role)));
    return exports.DISCUSSION_SEQUENCE.find((role) => !responded.has(role));
}
function isDiscussionRoundComplete(room, messages) {
    return room.stage === "discussion" && nextDiscussionRole(room, messages) === undefined;
}
function roleCanSpeak(room, messages, role, mentions = []) {
    if (role === "human")
        return true;
    if (room.stage === "intake") {
        return role === "planner";
    }
    if (room.stage === "discussion") {
        return nextDiscussionRole(room, messages) === role;
    }
    if (room.stage === "assigned" || room.stage === "executing") {
        if (room.assignedExecutor && role === room.assignedExecutor)
            return true;
        return mentions.includes(role);
    }
    if (room.stage === "review") {
        return role === "reviewer" || role === "manager" || mentions.includes(role);
    }
    if (room.stage === "completed") {
        return role === "manager" || mentions.includes(role);
    }
    return false;
}
function findLastHumanMessageIndex(messages) {
    for (let idx = messages.length - 1; idx >= 0; idx -= 1) {
        if (messages[idx].authorRole === "human")
            return idx;
    }
    return -1;
}
