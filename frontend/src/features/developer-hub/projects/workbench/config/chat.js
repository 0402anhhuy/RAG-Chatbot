import {
    Bot,
    Bug,
    Code2,
    Cpu,
    FileText,
    GitBranch,
    Layers,
    PanelsTopLeft,
    RotateCcw,
    Search,
    Server,
    Sparkles,
    TestTube,
} from "lucide-react";

/** Bộ lọc conversation trong panel chat. */
export const CONVO_FILTERS = [
    { value: "ACTIVE", label: "Active" },
    { value: "ARCHIVED", label: "Archived" },
    { value: "ALL", label: "All" },
];

/** Gợi ý mở đầu cho khung chat (2x2 như ảnh mẫu). */
export const CHAT_SUGGESTIONS = [
    {
        id: "explain",
        icon: Code2,
        title: "Explain codebase",
        desc: "Understand the project structure",
        prompt: "Explain the architecture of this project.",
    },
    {
        id: "bugs",
        icon: Bug,
        title: "Find bugs",
        desc: "Scan for issues and vulnerabilities",
        prompt: "Scan this project for bugs and security issues.",
    },
    {
        id: "tests",
        icon: TestTube,
        title: "Write tests",
        desc: "Cover the riskiest paths first",
        prompt: "Write tests for the most important modules in this project.",
    },
    {
        id: "feature",
        icon: Sparkles,
        title: "Plan a feature",
        desc: "Turn an idea into a task list",
        prompt: "Help me plan a new feature end to end: ",
    },
];

const SKILL_TOKEN_PATTERN = /(?:^|\s)\/([A-Za-z0-9][A-Za-z0-9._-]*)(?=\s|$)/g;

/** Token "/skill-id" đã gõ trong prompt. */
export const skillTokensIn = (text) => {
    const found = [];
    for (const match of String(text || "").matchAll(SKILL_TOKEN_PATTERN)) {
        if (!found.includes(match[1])) found.push(match[1]);
    }
    return found;
};

/** Chỉ những token khớp skill thật đang có (tránh nhầm "/src" với skill). */
export const pickedSkillIds = (text, skills = []) => {
    const known = new Set(skills.map((skill) => skill.id));
    return skillTokensIn(text).filter((id) => known.has(id));
};

/** Vị trí "/query" (skill), "!query" (agent) hoặc "#query" (workflow) đang gõ ở cuối con trỏ. */
export const activeSlashQuery = (text, cursor) => {
    const value = String(text || "");
    const before = value.slice(0, cursor ?? value.length);
    const match = before.match(/(?:^|\s)([/!#])([^\s/!#]*)$/);
    if (!match) return null;
    return {
        trigger: match[1],
        query: match[2] || "",
        start: before.length - match[2].length - 1,
    };
};

/** Bỏ các token skill (dùng khi chọn Auto). */
export const removeSkillTokens = (text, skills = []) => {
    const known = new Set(skills.map((skill) => skill.id));
    return String(text || "")
        .replace(SKILL_TOKEN_PATTERN, (match, id, offset, source) => {
            if (!known.has(id)) return match;
            const before = source.slice(0, offset);
            return before.length === 0 || /\s$/.test(before) ? "" : " ";
        })
        .replace(/[ \t]{2,}/g, " ")
        .replace(/^[ \t]+/, "");
};

/** Bỏ token của đúng một skill (khi user tháo pill của skill đó). */
export const removeSkillToken = (text, skillId) => {
    const id = String(skillId || "");
    if (!id) return String(text || "");
    const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(`(^|\\s)\\/${escaped}(?=\\s|$)`);
    const source = String(text || "");
    const match = source.match(pattern);
    if (!match) return source;
    const removed = `${source.slice(0, match.index)}${match[1]}${source.slice(
        match.index + match[0].length,
    )}`;
    return removed.replace(/[ \t]{2,}/g, " ").replace(/^[ \t]+/, "").trimEnd();
};

/** Nhãn gợi ý cú pháp dưới ô prompt. */
export const CHAT_SLASH_HINTS = [
    { key: "!", label: "agents" },
    { key: "/", label: "skills" },
    { key: "#", label: "workflows" },
    { key: "@", label: "files" },
    { key: "↑", label: "history" },
    { key: "?", label: "help" },
];

/** Icon cho item ở Canvas (workflow/agent đều có iconKey từ BE). */
const CANVAS_ICON_MAP = {
    bot: Bot,
    cpu: Cpu,
    server: Server,
    code: Code2,
    file: FileText,
    fileplus: FileText,
    "file-plus": FileText,
    search: Search,
    db: Layers,
    cloud: Layers,
    shield: Layers,
    network: GitBranch,
    git: GitBranch,
    refresh: RotateCcw,
    terminal: Code2,
    palette: Sparkles,
    monitor: PanelsTopLeft,
    layers: Layers,
};

export const canvasIconFor = (item) =>
    CANVAS_ICON_MAP[item?.iconKey] || (item?.kind === "agent" ? Cpu : Layers);

/** Cấu hình cho picker mở ra từ nút "+". */
export const PICKER_CONFIG = {
    agent: {
        title: "Filter agents…",
        hint: "TYPE TO FILTER · ↑↓ NAVIGATE · ENTER PICK · ESC CLOSE",
        empty: "No agents match that filter.",
        badge: "agent",
    },
    skill: {
        title: "Filter skills…",
        hint: "TYPE TO FILTER · ↑↓ NAVIGATE · ENTER PICK · ESC CLOSE",
        empty: "No skills match that filter.",
        badge: "skill",
    },
    workflow: {
        title: "Filter workflows…",
        hint: "TYPE TO FILTER · ↑↓ NAVIGATE · ENTER PICK · ESC CLOSE",
        empty: "No workflows match that filter.",
        badge: "workflow",
    },
};
