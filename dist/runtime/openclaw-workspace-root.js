"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveOpenClawWorkspaceRoot = resolveOpenClawWorkspaceRoot;
exports.resolveOpenClawAgentWorkspaceRoot = resolveOpenClawAgentWorkspaceRoot;
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
function resolveOpenClawWorkspaceRoot(input) {
    const explicit = input.explicitWorkspaceRoot?.trim();
    if (explicit)
        return (0, node_path_1.resolve)(explicit);
    const configText = input.configText ?? safeReadTextFileSync(input.configPath);
    const inferred = inferWorkspaceRootFromConfigText(configText, (0, node_path_1.dirname)(input.configPath));
    if (inferred)
        return inferred;
    return (0, node_path_1.join)(input.openclawHomeDir, "workspace");
}
function resolveOpenClawAgentWorkspaceRoot(input) {
    const agentId = input.agentId.trim();
    const workspaceRoot = resolveOpenClawWorkspaceRoot(input);
    if (normalizeLookupKey(agentId) === "main")
        return workspaceRoot;
    const explicitWorkspace = normalizeWorkspaceOverride(input.rawWorkspace);
    if (explicitWorkspace) {
        return (0, node_path_1.resolve)((0, node_path_1.dirname)(input.configPath), explicitWorkspace);
    }
    const configText = input.configText ?? safeReadTextFileSync(input.configPath);
    const configuredWorkspace = findConfiguredAgentWorkspace(configText, (0, node_path_1.dirname)(input.configPath), agentId);
    if (configuredWorkspace)
        return configuredWorkspace;
    return (0, node_path_1.join)(workspaceRoot, "agents", agentId);
}
function safeReadTextFileSync(path) {
    try {
        return (0, node_fs_1.readFileSync)(path, "utf8");
    }
    catch {
        return undefined;
    }
}
function inferWorkspaceRootFromConfigText(raw, configDir) {
    if (!raw?.trim())
        return undefined;
    try {
        return inferWorkspaceRootFromConfigObject(JSON.parse(raw), configDir);
    }
    catch {
        return undefined;
    }
}
function inferWorkspaceRootFromConfigObject(input, configDir) {
    const root = asObject(input);
    const agents = asObject(root?.agents);
    const list = asArray(agents?.list);
    const mainRow = list
        .map((item) => asObject(item))
        .find((row) => normalizeLookupKey(asString(row?.id)?.trim() ?? asString(row?.name)?.trim() ?? "") === "main");
    const explicitMainWorkspace = normalizeWorkspaceOverride(asString(mainRow?.workspace));
    if (explicitMainWorkspace)
        return (0, node_path_1.resolve)(configDir, explicitMainWorkspace);
    const inferredRoots = new Set();
    for (const item of list) {
        const row = asObject(item);
        const rawWorkspace = normalizeWorkspaceOverride(asString(row?.workspace));
        if (!rawWorkspace)
            continue;
        const workspacePath = (0, node_path_1.resolve)(configDir, rawWorkspace);
        const parentDir = (0, node_path_1.dirname)(workspacePath);
        if ((0, node_path_1.basename)(parentDir).toLowerCase() !== "agents")
            continue;
        inferredRoots.add((0, node_path_1.dirname)(parentDir));
    }
    if (inferredRoots.size === 1)
        return [...inferredRoots][0];
    return undefined;
}
function findConfiguredAgentWorkspace(raw, configDir, agentId) {
    if (!raw?.trim())
        return undefined;
    try {
        const root = asObject(JSON.parse(raw));
        const agents = asObject(root?.agents);
        const list = asArray(agents?.list);
        const normalizedId = normalizeLookupKey(agentId);
        const match = list
            .map((item) => asObject(item))
            .find((row) => {
            const rowId = normalizeLookupKey(asString(row?.id)?.trim() ?? "");
            const rowName = normalizeLookupKey(asString(row?.name)?.trim() ?? "");
            return rowId === normalizedId || rowName === normalizedId;
        });
        const rawWorkspace = normalizeWorkspaceOverride(asString(match?.workspace));
        return rawWorkspace ? (0, node_path_1.resolve)(configDir, rawWorkspace) : undefined;
    }
    catch {
        return undefined;
    }
}
function normalizeWorkspaceOverride(value) {
    const trimmed = value?.trim();
    if (!trimmed)
        return undefined;
    if (trimmed === "未标注" || trimmed === "unlisted")
        return undefined;
    return trimmed;
}
function normalizeLookupKey(input) {
    return input.trim().toLowerCase();
}
function asObject(input) {
    return input !== null && typeof input === "object" && !Array.isArray(input)
        ? input
        : undefined;
}
function asArray(input) {
    return Array.isArray(input) ? input : [];
}
function asString(input) {
    return typeof input === "string" ? input : undefined;
}
