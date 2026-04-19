"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.OpenClawReadonlyAdapter = void 0;
const openclaw_mappers_1 = require("../mappers/openclaw-mappers");
const session_status_parser_1 = require("../mappers/session-status-parser");
const budget_governance_1 = require("../runtime/budget-governance");
const budget_policy_1 = require("../runtime/budget-policy");
const project_store_1 = require("../runtime/project-store");
const project_summary_1 = require("../runtime/project-summary");
const task_store_1 = require("../runtime/task-store");
const task_summary_1 = require("../runtime/task-summary");
/**
 * Official-first adapter (read path only).
 *
 * In readonly mode it uses a no-op client.
 * In live mode it uses a client that is currently guarded and not enabled yet.
 */
/** Active session states that may change between polling cycles. */
const ACTIVE_SESSION_STATES = new Set(["running", "blocked", "waiting_approval"]);
class OpenClawReadonlyAdapter {
    client;
    /** Cached status snapshots from the previous polling cycle, keyed by sessionKey. */
    cachedStatuses = new Map();
    /** Session keys seen in the previous snapshot – used to detect new sessions. */
    previousSessionKeys = new Set();
    /** Session keys that were in an active state during the previous snapshot. */
    previousActiveKeys = new Set();
    constructor(client) {
        this.client = client;
    }
    async listSessions() {
        const raw = await this.client.sessionsList();
        return (0, openclaw_mappers_1.mapSessionsListToSummaries)(raw);
    }
    async listSessionStatuses(sessionKeys) {
        const statuses = await Promise.all(sessionKeys.map(async (sessionKey) => {
            const raw = await this.client.sessionStatus(sessionKey);
            return (0, session_status_parser_1.parseSessionStatusText)(sessionKey, raw.rawText);
        }));
        return statuses;
    }
    async listCronJobs() {
        const raw = await this.client.cronList();
        return (0, openclaw_mappers_1.mapCronListToSummaries)(raw);
    }
    async listApprovals() {
        const raw = await this.client.approvalsGet();
        return (0, openclaw_mappers_1.mapApprovalsGetToSummaries)(raw);
    }
    async snapshot() {
        const sessions = await this.listSessions();
        const currentKeys = new Set(sessions.map((s) => s.sessionKey));
        // Determine which sessions need a fresh status query:
        //  1. Sessions not seen in the previous snapshot (new)
        //  2. Sessions in an active state (running / blocked / waiting_approval)
        //  3. Sessions that were active last cycle but no longer are (final refresh)
        const keysToQuery = sessions
            .filter((s) => !this.previousSessionKeys.has(s.sessionKey) ||
            ACTIVE_SESSION_STATES.has(s.state) ||
            this.previousActiveKeys.has(s.sessionKey))
            .map((s) => s.sessionKey);
        // Fetch only the subset that needs refreshing
        if (keysToQuery.length > 0) {
            const freshStatuses = await this.listSessionStatuses(keysToQuery);
            for (const status of freshStatuses) {
                this.cachedStatuses.set(status.sessionKey, status);
            }
        }
        // Prune sessions that no longer exist
        for (const key of this.cachedStatuses.keys()) {
            if (!currentKeys.has(key)) {
                this.cachedStatuses.delete(key);
            }
        }
        this.previousSessionKeys = currentKeys;
        this.previousActiveKeys = new Set(sessions.filter((s) => ACTIVE_SESSION_STATES.has(s.state)).map((s) => s.sessionKey));
        const statuses = Array.from(this.cachedStatuses.values());
        const cronJobs = await this.listCronJobs();
        const approvals = await this.listApprovals();
        const [projects, tasks] = await Promise.all([(0, project_store_1.loadProjectStore)(), (0, task_store_1.loadTaskStore)()]);
        const budgetPolicy = await (0, budget_policy_1.loadBudgetPolicy)();
        const tasksSummary = (0, task_summary_1.computeTasksSummary)(tasks, projects.projects.length);
        const projectSummaries = (0, project_summary_1.computeProjectSummaries)(projects, tasks);
        const budgetSummary = (0, budget_governance_1.computeBudgetSummary)(sessions, statuses, tasks, projects, budgetPolicy.policy);
        if (budgetPolicy.issues.length > 0) {
            console.warn("[mission-control] budget policy issues", {
                path: budgetPolicy.path,
                issues: budgetPolicy.issues,
            });
        }
        return {
            sessions,
            statuses,
            cronJobs,
            approvals,
            projects,
            projectSummaries,
            tasks,
            tasksSummary,
            budgetSummary,
            generatedAt: new Date().toISOString(),
        };
    }
}
exports.OpenClawReadonlyAdapter = OpenClawReadonlyAdapter;
