"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveHallParticipantsFromRoster = resolveHallParticipantsFromRoster;
exports.pickPrimaryParticipantByRole = pickPrimaryParticipantByRole;
exports.resolveSemanticRoleLabel = resolveSemanticRoleLabel;
const ROLE_PATTERNS = {
    manager: [/manager/i, /\bmain\b/i, /lead/i, /chief/i, /owner/i, /orchestr/i],
    planner: [/planner/i, /plan/i, /research/i, /architect/i, /product/i, /design/i],
    coder: [/coder/i, /code/i, /dev/i, /engineer/i, /implement/i, /build/i, /builder/i, /maker/i],
    reviewer: [/review/i, /qa/i, /audit/i, /critic/i, /test/i, /verify/i],
};
function resolveHallParticipantsFromRoster(roster) {
    const ordered = [...roster]
        .map((entry) => ({
        agentId: entry.agentId.trim(),
        displayName: entry.displayName.trim() || entry.agentId.trim(),
    }))
        .filter((entry) => entry.agentId.length > 0)
        .sort((a, b) => a.agentId.localeCompare(b.agentId));
    if (ordered.length === 0) {
        return [
            toParticipant("main", "Main", "manager"),
            toParticipant("planner", "Planner", "planner"),
            toParticipant("coder", "Coder", "coder"),
            toParticipant("reviewer", "Reviewer", "reviewer"),
        ];
    }
    const assigned = new Set();
    const participants = [];
    const pushRole = (role) => {
        const candidate = pickBestRoleCandidate(ordered, role, assigned);
        if (!candidate)
            return;
        assigned.add(candidate.agentId);
        participants.push(toParticipant(candidate.agentId, candidate.displayName, role));
    };
    pushRole("manager");
    pushRole("planner");
    pushRole("coder");
    pushRole("reviewer");
    for (const entry of ordered) {
        if (assigned.has(entry.agentId))
            continue;
        participants.push(toParticipant(entry.agentId, entry.displayName, "generalist"));
    }
    return participants;
}
function pickPrimaryParticipantByRole(participants, role) {
    const direct = participants.find((participant) => participant.active && participant.semanticRole === role);
    if (direct)
        return direct;
    if (role === "manager")
        return participants.find((participant) => participant.active);
    if (role === "planner") {
        return participants.find((participant) => participant.active && participant.semanticRole !== "manager");
    }
    return participants.find((participant) => participant.active && participant.semanticRole === "generalist");
}
function resolveSemanticRoleLabel(role, language = "en") {
    if (language === "zh") {
        if (role === "planner")
            return "策划";
        if (role === "coder")
            return "执行";
        if (role === "reviewer")
            return "审核";
        if (role === "manager")
            return "经理";
        return "通用";
    }
    if (role === "planner")
        return "Planner";
    if (role === "coder")
        return "Coder";
    if (role === "reviewer")
        return "Reviewer";
    if (role === "manager")
        return "Manager";
    return "Generalist";
}
function pickBestRoleCandidate(entries, role, assigned) {
    const patterns = ROLE_PATTERNS[role];
    const fromPattern = entries.find((entry) => !assigned.has(entry.agentId) && matchesRole(entry, patterns));
    if (fromPattern)
        return fromPattern;
    return entries.find((entry) => !assigned.has(entry.agentId));
}
function matchesRole(entry, patterns) {
    const haystack = `${entry.agentId} ${entry.displayName}`;
    return patterns.some((pattern) => pattern.test(haystack));
}
function toParticipant(agentId, displayName, semanticRole) {
    const aliases = [...new Set([displayName, agentId, displayName.replace(/\s+/g, ""), agentId.replace(/\s+/g, "")])]
        .map((item) => item.trim())
        .filter((item) => item.length > 0);
    return {
        participantId: agentId,
        agentId,
        displayName,
        semanticRole,
        active: true,
        aliases,
    };
}
