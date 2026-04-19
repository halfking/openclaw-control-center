"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveHallMentionTargets = resolveHallMentionTargets;
function resolveHallMentionTargets(content, participants) {
    const trimmed = content.trim();
    if (!trimmed) {
        return { broadcastAll: false, targets: [] };
    }
    const broadcastAll = /(^|[\s(])@all(?=$|[\s),.!?;:])/i.test(trimmed);
    const matched = new Map();
    for (const participant of participants) {
        for (const alias of participant.aliases) {
            if (!alias)
                continue;
            if (!containsExplicitMention(trimmed, alias))
                continue;
            matched.set(participant.participantId, {
                raw: `@${alias}`,
                participantId: participant.participantId,
                displayName: participant.displayName,
                semanticRole: participant.semanticRole,
            });
            break;
        }
    }
    return {
        broadcastAll,
        targets: [...matched.values()],
    };
}
function containsExplicitMention(content, alias) {
    const escaped = escapeRegex(alias);
    const pattern = new RegExp(`(^|[\\s(])@${escaped}(?=$|[\\s),.!?;:])`, "i");
    return pattern.test(content);
}
function escapeRegex(value) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
