import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ListTree, Waypoints, AlertTriangle, Check, Loader2 } from "lucide-react";
import AgentBeam from "./AgentBeam.jsx";
import AgentNode from "./AgentNode.jsx";
import { groupTurns, isToolEdit, PART_TYPE } from "./chatParts.js";
import {
    AGENT_HUB,
    AGENT_IDLE_COLOR,
    AGENT_MAP_BY_ID,
    nodeIdOfPart,
} from "./config/agentMap.js";
import {
    HUB_POSITION,
    NODE_POSITIONS,
    ORBIT_RADIUS,
    R_HUB,
    RING_GAP,
    VIEW_BOX,
    edgeToNode,
    ringGeometry,
} from "./graphLayout.js";
import { useAgentMap } from "./state/agentMapState.js";
import { useReducedMotion } from "./hooks/useReducedMotion.js";

const HUB_RING = ringGeometry(R_HUB + RING_GAP);

const STEPS = [
    { id: "understand", label: "Understand" },
    { id: "find", label: "Find code" },
    { id: "copilot", label: "Copilot" },
    { id: "check", label: "Check" },
    { id: "ready", label: "Ready" },
];

const TOOL_MATCHERS = {
    find: /(read|list|grep|search|find|open|cat|glob|tree|dir|file)/i,
    copilot:
        /(edit|write|patch|apply|replace|create|delete|move|rename|build|compile)/i,
    check: /(test|lint|build|run|check|typecheck|verify)/i,
};

/** Thanh step phía trên — giữ nguyên hành vi cũ, chỉ đọc parts. */
const stageStates = (parts, runStatus) => {
    // Lượt đã chạy xong (hoặc lượt cũ đọc từ lịch sử, run đang idle) → mọi mốc
    // đều hoàn tất. Không phải lượt nào cũng chạy tool test/lint (mốc Check),
    // nên nếu suy từ tool thì Check sẽ kẹt không tick trong khi thanh đã đầy.
    if (runStatus === "done" || (runStatus === "idle" && parts.length)) {
        return STEPS.map(() => "done");
    }

    const tools = parts.filter((part) => part.type === PART_TYPE.TOOL);
    const stageDone = (matcher) => {
        const matched = tools.filter((part) =>
            matcher.test(String(part.name || "")),
        );
        return (
            matched.length > 0 &&
            matched.every((part) => part.status === "success")
        );
    };
    const flags = [
        Boolean(parts.length),
        stageDone(TOOL_MATCHERS.find),
        stageDone(TOOL_MATCHERS.copilot),
        stageDone(TOOL_MATCHERS.check),
        runStatus === "done",
    ];
    const pendingIndex = flags.findIndex((done) => !done);
    const terminal = runStatus === "error" || runStatus === "stopped";
    const active = ["thinking", "tool", "responding"].includes(runStatus);
    return flags.map((done, index) => {
        if (done) return "done";
        if (index === pendingIndex) {
            if (terminal) return "error";
            return active ? "current" : "pending";
        }
        return "pending";
    });
};

/** Edge màu: xám khi chưa dùng, màu riêng khi đã dùng, đỏ khi lỗi. */
const edgeColorOf = (node) => {
    if (node.status === "error") return "#ef4444";
    if (node.status === "idle") return AGENT_IDLE_COLOR;
    return AGENT_MAP_BY_ID[node.id]?.color || AGENT_IDLE_COLOR;
};

/* ---------------------------------------------------------- activity feed */

// Câu log theo node con: đang chạy / đã xong.
const TOOL_TEXT = {
    files: { run: "Đang lấy file", done: "Đã lấy file", edit: "Đang sửa file", editDone: "Đã sửa file" },
    build: { run: "Đang build", done: "Đã build" },
    test: { run: "Đang chạy test", done: "Đã chạy test" },
    skill: { run: "Đang dùng skill", done: "Đã dùng skill" },
    workflow: { run: "Đang chạy workflow", done: "Đã chạy workflow" },
    subagent: { run: "Đang gọi agent", done: "Đã gọi agent" },
};

/* ------------------------------------------------------- time / token stats */

/** Thời lượng một part (đang chạy thì tính tới `now`). */
const durationOfPart = (part, now = Date.now()) => {
    const started = Number(part?.startedAt) || 0;
    if (!started) return 0;
    const ended =
        Number(part?.endedAt) || (part.status === "running" ? now : started);
    return Math.max(0, ended - started);
};

/** Ước lượng token của một part từ nội dung (BE chỉ trả usage theo cả lượt). */
const inputChars = (input) => {
    if (input == null) return 0;
    if (typeof input === "string") return input.length;
    try {
        return String(JSON.stringify(input) || "").length;
    } catch {
        return 0;
    }
};

const tokensOfPart = (part) => {
    const explicit = Number(part?.tokens ?? part?.meta?.tokens);
    if (Number.isFinite(explicit) && explicit > 0) return Math.round(explicit);

    const chars =
        String(part?.text || "").length +
        inputChars(part?.input) +
        String(part?.output || "").length;
    return Math.ceil(chars / 4);
};

/** 850 → "850 ms", 42600 → "42.6 s", 92000 → "1m 32s" */
const formatDuration = (ms) => {
    const value = Math.max(0, Number(ms) || 0);
    if (value < 1000) return `${Math.round(value)} ms`;
    if (value < 60000) {
        const seconds = value / 1000;
        return `${seconds < 10 ? seconds.toFixed(1) : Math.round(seconds)} s`;
    }
    const minutes = Math.floor(value / 60000);
    const seconds = Math.round((value % 60000) / 1000);
    return `${minutes}m ${seconds}s`;
};

/** 812 → "812", 1240 → "1.2k", 12800 → "13k" */
const formatTokens = (tokens) => {
    const value = Math.max(0, Math.round(Number(tokens) || 0));
    if (value < 1000) return `${value}`;
    if (value < 10000) return `${(value / 1000).toFixed(1)}k`;
    return `${Math.round(value / 1000)}k`;
};

/** Đối tượng của tool: đường dẫn file, câu lệnh… để ghép vào câu log. */
const toolTarget = (part) => {
    const input = part?.input;
    if (typeof input === "string") return input;
    if (!input || typeof input !== "object") return "";
    const found =
        input.path ||
        input.file ||
        input.file_path ||
        input.filePath ||
        input.filename ||
        input.target ||
        input.skill ||
        input.skillId ||
        input.pattern ||
        input.query ||
        input.command;
    return found ? String(found) : "";
};

/** part → một dòng feed: nhãn node (màu riêng) + câu log + trạng thái. */
const feedEntryOf = (part, now = Date.now()) => {
    const nodeId = nodeIdOfPart(part);
    const meta = nodeId ? AGENT_MAP_BY_ID[nodeId] : null;
    const state =
        part.status === "error"
            ? "error"
            : part.status === "stopped"
              ? "stopped"
              : part.status === "running"
                ? "running"
                : "done";
    const ms = durationOfPart(part, now);
    const tokens = tokensOfPart(part);

    if (part.type === PART_TYPE.TEXT) {
        const response = AGENT_MAP_BY_ID.response;
        return {
            id: part.id,
            nodeId: "response",
            label: response.label,
            color: response.color,
            text: part.text || "",
            isPill: true,
            state,
            ms,
            tokens,
        };
    }

    if (part.type === PART_TYPE.THINKING) {
        const thinking = AGENT_MAP_BY_ID.thinking;
        return {
            id: part.id,
            nodeId: "thinking",
            label: thinking.label,
            color: thinking.color,
            text:
                part.status === "running"
                    ? "Copilot is thinking…"
                    : "Copilot has finished thinking",
            state,
            ms,
            tokens,
        };
    }

    const tool = part.name || "tool";
    const target = toolTarget(part);
    const suffix = target ? ` ${target}` : "";
    const phrases = TOOL_TEXT[nodeId];
    let text;

    if (nodeId === "files") {
        const editing = isToolEdit(part);
        const base =
            part.status === "running"
                ? editing
                    ? phrases.edit
                    : phrases.run
                : editing
                  ? phrases.editDone
                  : phrases.done;
        text = `${base}${suffix}`;
    } else if (phrases) {
        text = `${part.status === "running" ? phrases.run : phrases.done}${suffix}`;
    } else {
        text = `Đang chạy ${tool}${suffix}`;
    }

    return {
        id: part.id || tool,
        nodeId,
        label: meta?.label || "Tool",
        color: meta?.color || AGENT_IDLE_COLOR,
        text,
        state,
        ms,
        tokens,
    };
};

/** `code` trong câu trả lời → <code> mono, phần còn lại giữ nguyên text. */
const renderInlineCode = (text) =>
    String(text)
        .split(/(`[^`]*`)/g)
        .map((chunk, index) =>
            chunk.length > 2 && chunk.startsWith("`") && chunk.endsWith("`") ? (
                <code key={`code-${index}`} className="agent-feed-code">
                    {chunk.slice(1, -1)}
                </code>
            ) : (
                chunk
            ),
        );

const GraphView = ({ messages, runStatus = "idle", emptyState = null }) => {
    const turns = useMemo(() => groupTurns(messages), [messages]);
    const [turnIndex, setTurnIndex] = useState(
        turns.length ? turns.length - 1 : 0,
    );
    const feedRef = useRef(null);
    const reducedMotion = useReducedMotion();
    const [selectedNodeId, setSelectedNodeId] = useState(null);
    const [now, setNow] = useState(Date.now());
    // Có lượt mới → tự chuyển sang lượt đó
    useEffect(() => {
        if (turns.length) setTurnIndex(turns.length - 1);
    }, [turns.length]);

    const safeIndex = Math.min(
        Math.max(turnIndex, 0),
        Math.max(0, turns.length - 1),
    );
    const turn = turns[safeIndex] || null;
    const assistant = turn?.assistant || null;
    const parts = useMemo(() => assistant?.parts || [], [assistant]);

    // Đang có part chạy → nhích đồng hồ để thời lượng tự cộng dồn.
    const hasRunning = parts.some((part) => part.status === "running");
    useEffect(() => {
        if (!hasRunning) return undefined;
        const id = window.setInterval(() => setNow(Date.now()), 500);
        return () => window.clearInterval(id);
    }, [hasRunning]);

    // Đổi lượt → bỏ lọc node, tránh feed trống vì node không có trong lượt mới.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(() => setSelectedNodeId(null), [turn?.id, safeIndex]);

    // Lượt cuối đang chạy → animate; xem lại lượt cũ → settle, sáng các node đã dùng.
    const isLiveTurn = turns.length > 0 && safeIndex === turns.length - 1;
    const animate =
        isLiveTurn &&
        !["done", "error", "stopped"].includes(runStatus) &&
        Boolean(parts.length);
    const turnKey = `${turn?.id || "none"}:${safeIndex}`;

    // Xem lại lượt cũ (hoặc lượt đọc từ lịch sử) → coi như đã xong, để hub và
    // thanh step không hiển thị trạng thái "đang chạy" của lượt hiện tại.
    const turnStatus = isLiveTurn ? runStatus : parts.length ? "done" : "idle";

    const { nodes, hub } = useAgentMap({
        parts,
        runStatus: turnStatus,
        animate,
        turnKey,
    });

    const feedEntries = useMemo(
        () => parts.map((part) => feedEntryOf(part, now)),
        [parts, now],
    );

    // Tổng hợp theo node: số step, thời gian, token (ước lượng từ nội dung).
    const nodeStats = useMemo(() => {
        const stats = {};
        feedEntries.forEach((entry) => {
            if (!entry.nodeId) return;
            const current = stats[entry.nodeId] || {
                steps: 0,
                ms: 0,
                tokens: 0,
            };
            stats[entry.nodeId] = {
                steps: current.steps + 1,
                ms: current.ms + entry.ms,
                tokens: current.tokens + entry.tokens,
            };
        });
        return stats;
    }, [feedEntries]);

    const totalStats = useMemo(
        () =>
            feedEntries.reduce(
                (acc, entry) => ({
                    steps: acc.steps + 1,
                    ms: acc.ms + entry.ms,
                    tokens: acc.tokens + entry.tokens,
                }),
                { steps: 0, ms: 0, tokens: 0 },
            ),
        [feedEntries],
    );

    const selectedMeta = selectedNodeId
        ? AGENT_MAP_BY_ID[selectedNodeId]
        : null;
    const selectedStats = selectedNodeId
        ? nodeStats[selectedNodeId] || { steps: 0, ms: 0, tokens: 0 }
        : null;
    const scopeStats = selectedStats || totalStats;
    const visibleEntries = selectedNodeId
        ? feedEntries.filter((entry) => entry.nodeId === selectedNodeId)
        : feedEntries;

    const toggleNode = useCallback(
        (nodeId) =>
            setSelectedNodeId((prev) => (prev === nodeId ? null : nodeId)),
        [],
    );

    // Log luôn bám dòng mới nhất khi stream chạy
    const feedTail = `${selectedNodeId || "all"}:${parts.length}:${parts[parts.length - 1]?.text?.length || 0}`;
    useEffect(() => {
        const el = feedRef.current;
        if (el) el.scrollTop = el.scrollHeight;
    }, [feedTail]);

    const canPrev = safeIndex > 0;
    const canNext = safeIndex < turns.length - 1;

    const states = stageStates(parts, turnStatus);
    const doneStages = states.filter((state) => state === "done").length;
    const progressIndex = states.includes("current")
        ? states.indexOf("current")
        : states.lastIndexOf("done");
    const progressPercent =
        progressIndex > 0 ? (progressIndex / (STEPS.length - 1)) * 100 : 0;

    const hubColor =
        hub.state === "error"
            ? AGENT_HUB.failedColor
            : hub.state === "done"
              ? AGENT_HUB.doneColor
              : hub.color || AGENT_HUB.color;
    const hubBusy = hub.state === "running" && !reducedMotion;

    return (
        <div className="agent-graph">
            <div className="agent-graph-toolbar">
                <div className="agent-graph-meta">
                    <div className="agent-graph-turnnav">
                        <button
                            type="button"
                            className="btn-icon-ghost"
                            onClick={() => setTurnIndex(safeIndex - 1)}
                            disabled={!canPrev}
                            title="Previous turn"
                        >
                            ‹
                        </button>
                        <span>
                            Turn {turns.length ? safeIndex + 1 : 0}/{turns.length} ·{" "}
                            {parts.length} step
                            {parts.length === 1 ? "" : "s"}
                        </span>
                        <button
                            type="button"
                            className="btn-icon-ghost"
                            onClick={() => setTurnIndex(safeIndex + 1)}
                            disabled={!canNext}
                            title="Next turn"
                        >
                            ›
                        </button>
                    </div>

                    {turn && (
                        <span className="agent-graph-progress">
                            {doneStages}/{STEPS.length} done
                        </span>
                    )}
                </div>

                {turn && (
                    <span
                        className="agent-activity-pill"
                        title="Số bước agent đã chạy trong lượt này"
                    >
                        <ListTree size={13} />
                        <span>Activity</span>
                        <b>{parts.length}</b>
                    </span>
                )}
            </div>

            {turn && (
                <div className="agent-stepper" aria-label="Agent progress">
                    <div
                        className="agent-stepper-track"
                        style={{ "--stage-progress": progressPercent / 100 }}
                    >
                        {STEPS.map((step, index) => (
                            <span
                                key={step.id}
                                className={`agent-step ${states[index]}`}
                                data-step={step.id}
                            >
                                <i className="agent-step-dot">
                                    {states[index] === "done" ? (
                                        <Check size={8} />
                                    ) : states[index] === "error" ? (
                                        <AlertTriangle size={8} />
                                    ) : states[index] === "current" ? (
                                        <Loader2
                                            size={8}
                                            className="agent-spin"
                                        />
                                    ) : null}
                                </i>
                                <span>{step.label}</span>
                            </span>
                        ))}
                    </div>
                </div>
            )}

            <div className="agent-graph-workbench">
                <div className="agent-graph-stage">
                    {!turn && emptyState}

                    {turn && (
                        <div className="agent-graph-canvas">
                            <svg
                                className="agent-map-svg"
                                viewBox={`0 0 ${VIEW_BOX} ${VIEW_BOX}`}
                                preserveAspectRatio="xMidYMid meet"
                                aria-label="Agent map"
                            >
                                {/* Vòng quỹ đạo mờ: trục thị giác cho 8 node, không mang dữ liệu */}
                                <circle
                                    cx={HUB_POSITION.x}
                                    cy={HUB_POSITION.y}
                                    r={ORBIT_RADIUS}
                                    className="agent-orbit-ring"
                                />

                                {/* Đường nối: thẳng, mép hub → mép node. Chỉ hub với node con. */}
                                {NODE_POSITIONS.map((position) => {
                                    const node = nodes[position.id];
                                    const edge = edgeToNode(position);
                                    return (
                                        <line
                                            key={`edge-${position.id}`}
                                            x1={edge.x1}
                                            y1={edge.y1}
                                            x2={edge.x2}
                                            y2={edge.y2}
                                            className={`agent-edge-line ${node.status}`}
                                            stroke={edgeColorOf(node)}
                                            strokeWidth="0.75"
                                            strokeLinecap="round"
                                        />
                                    );
                                })}

                                {/* Beam: nhiều hạt chạy trên mỗi đường nối, tắt khi reduced-motion */}
                                {!reducedMotion &&
                                    NODE_POSITIONS.map((position) => {
                                        const node = nodes[position.id];
                                        if (node.beam.mode === "idle") return null;
                                        const edge = edgeToNode(position);
                                        return (
                                            <AgentBeam
                                                key={`beam-${position.id}`}
                                                x1={edge.x1}
                                                y1={edge.y1}
                                                x2={edge.x2}
                                                y2={edge.y2}
                                                color={edgeColorOf(node)}
                                                mode={node.beam.mode}
                                                token={node.beam.token}
                                                particles={
                                                    node.beam.mode === "loop"
                                                        ? 4
                                                        : 3
                                                }
                                            />
                                        );
                                    })}

                                {/* Hub */}
                                <g
                                    className={`agent-hub state-${hub.state}`}
                                    transform={`translate(${HUB_POSITION.x} ${HUB_POSITION.y})`}
                                    style={{ "--hub-color": hubColor }}
                                >
                                    <circle r={R_HUB} className="agent-hub-disc" />
                                    <circle
                                        r={R_HUB + RING_GAP}
                                        className={`agent-hub-progress ${hubBusy ? "is-spinning" : ""}`}
                                        stroke={hubColor}
                                        strokeWidth="1.75"
                                        strokeDasharray={HUB_RING.circumference}
                                        strokeDashoffset={
                                            hub.state === "running" &&
                                            hub.percent == null
                                                ? HUB_RING.circumference * 0.25
                                                : HUB_RING.dashOffset(
                                                      hub.percent ?? 0,
                                                  )
                                        }
                                        transform="rotate(-90)"
                                    />
                                    <Waypoints
                                        size={16}
                                        x="-8"
                                        y="-15"
                                        className="agent-hub-icon"
                                    />
                                    {/* Nhãn nằm TRONG disc: không đè ring, không chạm đường nối */}
                                    <text
                                        className="agent-hub-state"
                                        y={14}
                                        fill={
                                            hub.state === "done"
                                                ? AGENT_HUB.doneColor
                                                : hub.state === "error"
                                                  ? AGENT_HUB.failedColor
                                                  : undefined
                                        }
                                    >
                                        {hub.state === "running" && hub.percent != null
                                            ? `${Math.round(hub.percent)}%`
                                            : hub.label}
                                    </text>
                                </g>

                                {/* 8 node con — luôn render đủ, vị trí cố định */}
                                {NODE_POSITIONS.map((position) => (
                                    <AgentNode
                                        key={position.id}
                                        node={nodes[position.id]}
                                        meta={AGENT_MAP_BY_ID[position.id]}
                                        position={position}
                                        reducedMotion={reducedMotion}
                                        selected={selectedNodeId === position.id}
                                        onSelect={toggleNode}
                                        stats={nodeStats[position.id]}
                                    />
                                ))}
                            </svg>

                            <div
                                className="agent-feed"
                                ref={feedRef}
                                aria-label="Activity log"
                            >
                                {feedEntries.length > 0 && (
                                    <div
                                        className="agent-feed-head"
                                        style={{
                                            "--feed-color":
                                                selectedMeta?.color ||
                                                AGENT_IDLE_COLOR,
                                        }}
                                    >
                                        <span className="agent-feed-head-label">
                                            {selectedMeta
                                                ? `${selectedMeta.label} only`
                                                : "All steps"}
                                        </span>
                                        <span className="agent-feed-head-stat">
                                            {scopeStats.steps} step
                                            {scopeStats.steps === 1 ? "" : "s"}
                                        </span>
                                        <span className="agent-feed-head-stat">
                                            {formatDuration(scopeStats.ms)}
                                        </span>
                                        <span
                                            className="agent-feed-head-stat"
                                            title="Token ước lượng từ nội dung của bước"
                                        >
                                            ~{formatTokens(scopeStats.tokens)} tok
                                        </span>
                                        {selectedNodeId && (
                                            <button
                                                type="button"
                                                className="agent-feed-showall"
                                                onClick={() =>
                                                    setSelectedNodeId(null)
                                                }
                                            >
                                                show all
                                            </button>
                                        )}
                                    </div>
                                )}

                                {feedEntries.length === 0 && (
                                    <p className="agent-feed-empty">
                                        Waiting for the first step…
                                    </p>
                                )}

                                {feedEntries.length > 0 &&
                                    visibleEntries.length === 0 && (
                                        <p className="agent-feed-empty">
                                            This node has no steps in this turn.
                                        </p>
                                    )}

                                {visibleEntries.map((entry, index) => {
                                    const key = `feed-${entry.id || index}`;
                                    const running = entry.state === "running";

                                    // Response: khối trích dẫn có vạch màu node, không phải pill
                                    if (entry.isPill) {
                                        return (
                                            <div
                                                key={key}
                                                className={`agent-feed-quote ${entry.state}`}
                                                style={{
                                                    "--feed-color": entry.color,
                                                }}
                                            >
                                                <span className="agent-feed-tag">
                                                    [{entry.label}]
                                                </span>{" "}
                                                {entry.text
                                                    ? renderInlineCode(entry.text)
                                                    : running
                                                      ? "Đang soạn câu trả lời…"
                                                      : "—"}
                                                {running && (
                                                    <i className="agent-feed-caret" />
                                                )}
                                            </div>
                                        );
                                    }

                                    return (
                                        <div
                                            key={key}
                                            className={`agent-feed-row ${entry.state}`}
                                            style={{
                                                "--feed-color": entry.color,
                                            }}
                                            title={`~${formatTokens(entry.tokens)} tok`}
                                        >
                                            <span className="agent-feed-tag">
                                                [{entry.label}]
                                            </span>
                                            <span className="agent-feed-text">
                                                {entry.text}
                                            </span>
                                            <span className="agent-feed-time">
                                                {formatDuration(entry.ms)}
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default GraphView;
