import { memo } from "react";
import { AlertTriangle } from "lucide-react";
import { R_NODE, R_RING, labelAnchorOf, ringGeometry } from "./graphLayout.js";

const NODE_RING = ringGeometry(R_RING);

// Icon không xoay — chỉ RING xoay quanh node (theo yêu cầu).
const iconClass = () => "agent-node-icon";

const formatMs = (ms) => {
    const value = Math.max(0, Number(ms) || 0);
    if (value < 1000) return `${Math.round(value)} ms`;
    if (value < 60000) {
        const seconds = value / 1000;
        return `${seconds < 10 ? seconds.toFixed(1) : Math.round(seconds)} s`;
    }
    return `${Math.floor(value / 60000)}m ${Math.round((value % 60000) / 1000)}s`;
};

const formatTokens = (tokens) => {
    const value = Math.max(0, Math.round(Number(tokens) || 0));
    if (value < 1000) return `${value}`;
    if (value < 10000) return `${(value / 1000).toFixed(1)}k`;
    return `${Math.round(value / 1000)}k`;
};

/**
 * Một node con của Agent Map.
 *
 * Trạng thái (từ engine):
 *   idle      → opacity 0.3, không ring
 *   receiving → sáng, có beam đang tới (ring chưa xoay)
 *   running   → ring xoay quanh node
 *   done      → SÁNG RÕ: ring đầy 100%, chữ và icon opacity 1, giữ màu riêng
 *   error     → ring đỏ + icon cảnh báo (không chỉ dựa vào màu)
 *
 * Badge ×N hiển thị khi node được dùng nhiều lần trong cùng một turn.
 * Bấm node để lọc activity log theo node đó (bấm lại để bỏ lọc).
 */

const AgentNode = memo(function AgentNode({
    node,
    meta,
    position,
    reducedMotion = false,
    selected = false,
    onSelect = null,
    stats = null,
}) {
    const { Icon, color, label } = meta;
    const state = node.status;
    const used = state !== "idle";
    const failed = state === "error";
    const running = state === "running" || state === "receiving";
    const percent = state === "done" ? 100 : (node.percent ?? 0);
    const anchor = labelAnchorOf(position);
    const showRing = used && !reducedMotion;

    const summary = stats
        ? `${label}: ${stats.steps} step${stats.steps === 1 ? "" : "s"} · ${formatMs(stats.ms)} · ~${formatTokens(stats.tokens)} tok`
        : `${label}: no steps`;

    const handleSelect = (event) => {
        if (!onSelect) return;
        event.stopPropagation();
        onSelect(meta.id);
    };

    return (
        <g
            className={`agent-node state-${state} ${selected ? "is-selected" : ""} ${onSelect ? "is-clickable" : ""}`}
            style={{ "--node-color": color }}
            transform={`translate(${position.x} ${position.y})`}
            role={onSelect ? "button" : undefined}
            tabIndex={onSelect ? 0 : undefined}
            aria-pressed={onSelect ? selected : undefined}
            aria-label={onSelect ? summary : undefined}
            onClick={handleSelect}
            onKeyDown={(event) => {
                if (!onSelect) return;
                if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    handleSelect(event);
                }
            }}
        >
            <title>{summary}</title>

            {/* Vùng bấm trong suốt — icon/nhãn đều pointer-events:none */}
            <circle
                r={R_NODE + 8}
                className="agent-node-hit"
                fill="transparent"
            />

            <circle r={R_NODE} className="agent-node-disc" />
            <circle
                r={R_NODE}
                className="agent-node-border"
                stroke={failed ? "#ef4444" : color}
                strokeWidth="0.75"
            />

            {/* Progress ring: cùng kiểu cho mọi node; idle thì không có ring */}
            {showRing && (
                <circle
                    r={R_RING}
                    className={`agent-node-progress ${running ? "is-spinning" : ""}`}
                    stroke={failed ? "#ef4444" : color}
                    strokeWidth="1.75"
                    strokeDasharray={NODE_RING.circumference}
                    strokeDashoffset={
                        running && node.percent == null
                            ? NODE_RING.circumference * 0.25
                            : NODE_RING.dashOffset(percent)
                    }
                    /* Bắt đầu cung ở 12 giờ (xoay quanh tâm node, không dùng CSS transform) */
                    transform="rotate(-90)"
                />
            )}

            {/* Vòng chọn: khoanh node đang lọc, không phụ thuộc trạng thái */}
            {selected && (
                <circle r={R_RING + 3} className="agent-node-select" />
            )}

            <Icon
                size={16}
                className={iconClass(state)}
                x={-8}
                y={-8}
                color={failed ? "#f87171" : color}
            />

            {/* Lỗi: icon cảnh báo tách biệt, không phụ thuộc màu */}
            {failed && (
                <AlertTriangle
                    size={9}
                    className="agent-node-warn"
                    x={8}
                    y={-15}
                    color="#f87171"
                />
            )}

            {node.count > 1 && (
                <>
                    <circle
                        r="7.5"
                        cx={R_NODE - 1}
                        cy={-(R_NODE - 1)}
                        className="agent-node-badge"
                    />
                    <text
                        className="agent-node-badge-text"
                        x={R_NODE - 1}
                        y={-(R_NODE - 3.5)}
                    >
                        ×{node.count}
                    </text>
                </>
            )}

            <text
                className="agent-node-label"
                x={anchor.x - position.x}
                y={anchor.y - position.y}
                textAnchor={anchor.textAnchor}
                dominantBaseline={anchor.dominantBaseline}
            >
                {label}
            </text>
        </g>
    );
});

export default AgentNode;
