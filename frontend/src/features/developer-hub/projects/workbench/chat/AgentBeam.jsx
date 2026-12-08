import { memo, useEffect, useRef } from "react";

/**
 * Hạt beam chạy trên đoạn thẳng hub ⇄ node.
 *
 * Kỹ thuật: SVG <line> cho đường nối + <circle> đầu hạt + <line> đuôi ngắn.
 * Mọi thay đổi vị trí được ghi TRỰC TIẾP qua ref trong requestAnimationFrame,
 * không setState theo frame → React không re-render 60 lần/giây.
 *
 * mode:
 *   out  : step_start — tâm → node, TIMING.beamOut (650ms), chạy một lượt
 *   loop : đang chạy  — qua lại hai chiều, TIMING.beamLoop (900ms/đợt)
 *   back : step_end   — node → tâm, chạy một lượt rồi dừng
 *   idle : không hạt
 *
 * `token` tăng mỗi khi engine chuyển pha → lượt hạt mới bắt đầu lại từ đầu.
 * `particles` là số hạt trên mỗi đường nối (mặc định 3) → beam dày hơn khi chạy.
 */

const TRAIL_LENGTH = 18; // chiều dài đuôi ngắn phía sau hạt (đơn vị viewBox)
const HEAD_R = 2.5;

const prefersReducedMotion = () =>
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

const AgentBeam = ({
    x1,
    y1,
    x2,
    y2,
    color = "#94a3b8",
    mode = "idle",
    token = 0,
    duration,
    dim = false,
    particles = 3,
}) => {
    const headRefs = useRef([]);
    const trailRefs = useRef([]);
    const rafRef = useRef(0);
    const count = Math.max(1, Math.round(particles));

    useEffect(() => {
        const heads = headRefs.current.slice(0, count);
        const trails = trailRefs.current.slice(0, count);
        if (!heads.length || !trails.length) return undefined;

        const hideAt = (index) => {
            heads[index]?.setAttribute("opacity", "0");
            trails[index]?.setAttribute("opacity", "0");
        };
        const hide = () => {
            for (let index = 0; index < count; index += 1) hideAt(index);
        };

        if (mode === "idle" || prefersReducedMotion()) {
            hide();
            return undefined;
        }

        const dx = x2 - x1;
        const dy = y2 - y1;
        const length = Math.hypot(dx, dy) || 1;
        const ux = dx / length;
        const uy = dy / length;
        const total = duration || (mode === "loop" ? 900 : 650);

        const place = (index, progress) => {
            const head = heads[index];
            const trail = trails[index];
            if (!head || !trail) return;
            const p = Math.min(1, Math.max(0, progress));
            const hx = x1 + dx * p;
            const hy = y1 + dy * p;
            head.setAttribute("cx", hx);
            head.setAttribute("cy", hy);
            head.setAttribute("opacity", "1");

            // Đuôi nằm NGAY SAU hạt theo hướng bay (đuôi ngắn, không phải cả đường).
            trail.setAttribute("x1", hx);
            trail.setAttribute("y1", hy);
            trail.setAttribute("x2", hx - ux * TRAIL_LENGTH);
            trail.setAttribute("y2", hy - uy * TRAIL_LENGTH);
            trail.setAttribute("opacity", "0.55");
        };

        // stop() dọn rAF — engine đã lo việc "không còn animation nào sau turn_end"
        // bằng cách đưa mode về idle.
        let startAt = performance.now();
        let finished = false;

        // Nhiều hạt: mỗi hạt lệch pha để dòng beam dày hơn, vẫn đúng một đường nối.
        const strokeTravel = total * 0.55;
        const stagger = count > 1 ? (total - strokeTravel) / (count - 1) : 0;

        const tick = (now) => {
            if (finished) return;
            const elapsed = now - startAt;

            if (mode === "loop") {
                // Qua lại: mỗi đợt duration, đổi chiều khi chạm đầu kia.
                const laps = Math.floor(elapsed / total);
                const phase = (elapsed % total) / total;
                const forward = laps % 2 === 0;
                for (let index = 0; index < count; index += 1) {
                    const p = (phase + index / count) % 1;
                    place(index, forward ? p : 1 - p);
                }
                rafRef.current = requestAnimationFrame(tick);
                return;
            }

            // Một lượt: out (0→1) hoặc back (1→0), các hạt nối đuôi nhau.
            const progress = Math.min(1, elapsed / total);
            for (let index = 0; index < count; index += 1) {
                const local = (elapsed - index * stagger) / strokeTravel;
                if (local <= 0) {
                    hideAt(index);
                    continue;
                }
                const value = Math.min(1, local);
                place(index, mode === "back" ? 1 - value : value);
            }
            if (progress >= 1) {
                finished = true;
                hide();
                return;
            }
            rafRef.current = requestAnimationFrame(tick);
        };

        // Tab ẩn: dừng vòng lặp, lưu mốc để chạy tiếp (không nhảy cóc).
        let pausedAt = 0;
        const onVisibility = () => {
            if (document.hidden) {
                pausedAt = performance.now();
                cancelAnimationFrame(rafRef.current);
            } else if (pausedAt) {
                startAt += performance.now() - pausedAt;
                pausedAt = 0;
                rafRef.current = requestAnimationFrame(tick);
            }
        };

        for (let index = 0; index < count; index += 1) {
            place(index, mode === "back" ? 1 : 0);
        }
        rafRef.current = requestAnimationFrame(tick);
        document.addEventListener("visibilitychange", onVisibility);

        return () => {
            finished = true;
            cancelAnimationFrame(rafRef.current);
            document.removeEventListener("visibilitychange", onVisibility);
            hide();
        };
    }, [x1, y1, x2, y2, mode, token, duration, count]);

    const active = mode !== "idle";
    const stroke = dim ? "#94a3b8" : color;

    return (
        <g
            className={`agent-beam ${active ? `mode-${mode}` : ""}`}
            style={{ "--beam-color": color }}
            pointerEvents="none"
        >
            {Array.from({ length: count }).map((_, index) => (
                <g key={`particle-${index}`}>
                    <circle
                        ref={(element) => {
                            headRefs.current[index] = element;
                        }}
                        r={HEAD_R}
                        fill={stroke}
                        opacity="0"
                        className="agent-beam-head"
                    />
                    <line
                        ref={(element) => {
                            trailRefs.current[index] = element;
                        }}
                        x1={x1}
                        y1={y1}
                        x2={x1}
                        y2={y1}
                        stroke={stroke}
                        strokeWidth="1.25"
                        strokeLinecap="round"
                        opacity="0"
                        className="agent-beam-trail"
                    />
                </g>
            ))}
        </g>
    );
};

export default memo(AgentBeam);
