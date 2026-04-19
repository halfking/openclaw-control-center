"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.HallExecutionLockError = void 0;
exports.acquireHallExecutionLock = acquireHallExecutionLock;
exports.releaseHallExecutionLock = releaseHallExecutionLock;
exports.assertHallExecutionAllowed = assertHallExecutionAllowed;
class HallExecutionLockError extends Error {
    statusCode;
    constructor(message, statusCode = 409) {
        super(message);
        this.name = "HallExecutionLockError";
        this.statusCode = statusCode;
    }
}
exports.HallExecutionLockError = HallExecutionLockError;
function acquireHallExecutionLock(taskCard, input) {
    const at = input.at ?? new Date().toISOString();
    const activeLock = taskCard.executionLock && !taskCard.executionLock.releasedAt ? taskCard.executionLock : undefined;
    if (activeLock && activeLock.ownerParticipantId !== input.ownerParticipantId) {
        throw new HallExecutionLockError(`${activeLock.ownerLabel} already holds execution for ${taskCard.projectId}:${taskCard.taskId}.`);
    }
    const executionLock = {
        taskId: taskCard.taskId,
        projectId: taskCard.projectId,
        ownerParticipantId: input.ownerParticipantId,
        ownerLabel: input.ownerLabel,
        acquiredAt: activeLock?.acquiredAt ?? at,
    };
    return {
        ...taskCard,
        stage: "execution",
        currentOwnerParticipantId: input.ownerParticipantId,
        currentOwnerLabel: input.ownerLabel,
        executionLock,
        updatedAt: at,
    };
}
function releaseHallExecutionLock(taskCard, reason, at = new Date().toISOString()) {
    const activeLock = taskCard.executionLock && !taskCard.executionLock.releasedAt ? taskCard.executionLock : undefined;
    if (!activeLock)
        return taskCard;
    return {
        ...taskCard,
        executionLock: {
            ...activeLock,
            releasedAt: at,
            releasedReason: reason,
        },
        updatedAt: at,
    };
}
function assertHallExecutionAllowed(taskCard, participantId) {
    const activeLock = taskCard.executionLock && !taskCard.executionLock.releasedAt ? taskCard.executionLock : undefined;
    if (taskCard.stage !== "execution")
        return;
    if (!activeLock)
        return;
    if (activeLock.ownerParticipantId !== participantId) {
        throw new HallExecutionLockError(`${activeLock.ownerLabel} currently owns execution for ${taskCard.projectId}:${taskCard.taskId}.`, 403);
    }
}
