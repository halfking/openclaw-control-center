"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AVATAR_UPLOADS_DIR = exports.AVATAR_PREFERENCES_PATH = void 0;
exports.defaultAvatarPreferences = defaultAvatarPreferences;
exports.loadAvatarPreferences = loadAvatarPreferences;
exports.saveAvatarPreferences = saveAvatarPreferences;
exports.resolveEffectiveAvatar = resolveEffectiveAvatar;
exports.listAvatarUploads = listAvatarUploads;
exports.upsertAgentAvatarPreference = upsertAgentAvatarPreference;
const promises_1 = require("node:fs/promises");
const node_path_1 = require("node:path");
exports.AVATAR_PREFERENCES_PATH = (0, node_path_1.join)(process.cwd(), "runtime", "avatar-preferences.json");
exports.AVATAR_UPLOADS_DIR = (0, node_path_1.join)(process.cwd(), "runtime", "avatars");
function defaultAvatarPreferences(now = new Date().toISOString()) {
    return {
        version: 1,
        updatedAt: now,
        agents: {},
    };
}
async function loadAvatarPreferences() {
    let parsed;
    let issues = [];
    try {
        const raw = await (0, promises_1.readFile)(exports.AVATAR_PREFERENCES_PATH, "utf8");
        parsed = JSON.parse(raw);
    }
    catch (error) {
        const fallback = defaultAvatarPreferences();
        if (isNotFoundError(error)) {
            return {
                path: exports.AVATAR_PREFERENCES_PATH,
                preferences: fallback,
                issues,
            };
        }
        const reason = error instanceof Error ? error.message : "unable to read preference file";
        issues = [`avatar preferences fallback applied: ${reason}`];
        // 只读模式：不自动创建文件，只返回默认配置
        return {
            path: exports.AVATAR_PREFERENCES_PATH,
            preferences: fallback,
            issues,
        };
    }
    const normalized = normalizeAvatarPreferences(parsed);
    // 只读模式：不自动修复写入文件，只返回问题和规范化后的配置
    return {
        path: exports.AVATAR_PREFERENCES_PATH,
        preferences: normalized.preferences,
        issues: normalized.issues,
    };
}
async function saveAvatarPreferences(preferences) {
    const normalized = normalizeAvatarPreferences(preferences);
    await writeAvatarPreferences(normalized.preferences);
    return {
        path: exports.AVATAR_PREFERENCES_PATH,
        preferences: normalized.preferences,
        issues: normalized.issues,
    };
}
function resolveEffectiveAvatar(input) {
    const pref = input.preferences.agents[input.agentId];
    if (!pref || pref.mode === "agent") {
        return { mode: "pixel", animal: input.agentAnimal };
    }
    if (pref.mode === "custom" && typeof pref.image === "string" && pref.image.trim()) {
        return { mode: "custom", image: pref.image.trim() };
    }
    if (pref.mode === "pixel" && typeof pref.animal === "string" && pref.animal.trim()) {
        return { mode: "pixel", animal: pref.animal.trim() };
    }
    return { mode: "pixel", animal: input.agentAnimal };
}
async function listAvatarUploads() {
    let entries;
    try {
        entries = await (0, promises_1.readdir)(exports.AVATAR_UPLOADS_DIR, { withFileTypes: true });
    }
    catch {
        return [];
    }
    const files = entries
        .filter((entry) => entry.isFile())
        .map((entry) => entry.name)
        .filter((name) => {
        const ext = (0, node_path_1.extname)(name).toLowerCase();
        return ext === ".png" || ext === ".jpg" || ext === ".jpeg" || ext === ".webp";
    });
    const out = [];
    for (const fileName of files) {
        try {
            const filePath = (0, node_path_1.join)(exports.AVATAR_UPLOADS_DIR, fileName);
            const info = await (0, promises_1.stat)(filePath);
            out.push({
                fileName,
                sizeBytes: info.size,
                updatedAt: info.mtime.toISOString(),
            });
        }
        catch {
            // Ignore races / deleted files.
        }
    }
    return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}
function upsertAgentAvatarPreference(input) {
    const now = input.now ?? new Date().toISOString();
    const agentId = String(input.agentId || "").trim();
    if (!agentId)
        return input.preferences;
    const next = {
        ...input.preferences,
        version: 1,
        updatedAt: now,
        agents: { ...input.preferences.agents },
    };
    const mode = input.mode;
    const preference = {
        mode,
        updatedAt: now,
    };
    if (mode === "pixel") {
        const animal = String(input.animal || "").trim().toLowerCase();
        if (animal)
            preference.animal = animal;
    }
    if (mode === "custom") {
        const image = String(input.image || "").trim();
        if (image)
            preference.image = image;
    }
    next.agents[agentId] = preference;
    return next;
}
function normalizeAvatarPreferences(input) {
    const now = new Date().toISOString();
    const base = defaultAvatarPreferences(now);
    const issues = [];
    const obj = asObject(input);
    if (!obj) {
        issues.push("avatar preferences must be a JSON object");
        return { preferences: base, issues };
    }
    const agents = {};
    const rawAgents = asObject(obj.agents);
    if (rawAgents) {
        for (const [rawAgentId, rawPref] of Object.entries(rawAgents)) {
            const agentId = String(rawAgentId || "").trim();
            if (!agentId)
                continue;
            const prefObj = asObject(rawPref);
            if (!prefObj)
                continue;
            const mode = normalizeMode(prefObj.mode);
            if (!mode)
                continue;
            const updatedAt = typeof prefObj.updatedAt === "string" && !Number.isNaN(Date.parse(prefObj.updatedAt))
                ? new Date(prefObj.updatedAt).toISOString()
                : now;
            const normalized = { mode, updatedAt };
            if (mode === "pixel" && typeof prefObj.animal === "string") {
                const animal = prefObj.animal.trim().toLowerCase();
                if (animal)
                    normalized.animal = animal;
            }
            if (mode === "custom" && typeof prefObj.image === "string") {
                const image = prefObj.image.trim();
                if (image)
                    normalized.image = image;
            }
            agents[agentId] = normalized;
        }
    }
    return {
        preferences: {
            version: 1,
            updatedAt: now,
            agents,
        },
        issues,
    };
}
function normalizeMode(input) {
    if (typeof input !== "string")
        return undefined;
    const trimmed = input.trim().toLowerCase();
    if (trimmed === "agent" || trimmed === "pixel" || trimmed === "custom")
        return trimmed;
    return undefined;
}
function asObject(input) {
    if (!input || typeof input !== "object")
        return undefined;
    if (Array.isArray(input))
        return undefined;
    return input;
}
function isNotFoundError(error) {
    return Boolean(error &&
        typeof error === "object" &&
        "code" in error &&
        error.code === "ENOENT");
}
async function writeAvatarPreferences(preferences) {
    await (0, promises_1.mkdir)((0, node_path_1.join)(process.cwd(), "runtime"), { recursive: true });
    await (0, promises_1.writeFile)(exports.AVATAR_PREFERENCES_PATH, `${JSON.stringify(preferences, null, 2)}\n`, "utf8");
}
