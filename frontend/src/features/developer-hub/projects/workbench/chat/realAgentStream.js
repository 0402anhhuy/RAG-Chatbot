import { API_BASE_URL } from "@/api/config.js";
import { getSessionToken } from "@/lib/session";

/**
 * Kết nối SSE thật tới backend agent (`/workbench/agent/stream`).
 *
 * Backend phát đúng shape event mà `chatParts.applyEvent` đã dùng:
 *   thinking_delta | text_delta | tool_start | tool_result | done | error
 * Trả về hàm abort giống mock transport cũ.
 */
const parseBlock = (block) => {
    let event = "message";
    const data = [];

    for (const raw of block.split("\n")) {
        const line = raw.replace(/\r$/, "");
        if (!line || line.startsWith(":")) continue;
        if (line.startsWith("event:")) {
            event = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
            data.push(line.slice(5).replace(/^ /, ""));
        }
    }

    if (!data.length) return null;
    try {
        const payload = JSON.parse(data.join("\n"));
        if (!payload.type) payload.type = event;
        return payload;
    } catch {
        return null;
    }
};

export const startAgentStream = ({ path, body, onEvent, onError, onDone }) => {
    const controller = new AbortController();

    (async () => {
        const token = getSessionToken();
        const response = await fetch(`${API_BASE_URL}${path}`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Accept: "text/event-stream",
                ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify(body || {}),
            signal: controller.signal,
        });

        if (!response.ok) {
            if (response.status === 401) {
                throw new Error("Session has expired. Please sign in again.");
            }
            const payload = await response.json().catch(() => ({}));
            throw new Error(
                payload?.message || `Agent stream failed with status ${response.status}`,
            );
        }
        if (!response.body) {
            throw new Error("Agent stream returned no body.");
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let finished = false;

        while (!finished) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });

            let separator = buffer.indexOf("\n\n");
            while (separator >= 0) {
                const block = buffer.slice(0, separator);
                buffer = buffer.slice(separator + 2);
                const event = parseBlock(block);
                if (event) {
                    onEvent?.(event);
                    if (event.type === "done") {
                        finished = true;
                        onDone?.();
                        return;
                    }
                    if (event.type === "error") {
                        finished = true;
                        onError?.(new Error(event.message || "Agent stream failed."));
                        return;
                    }
                }
                separator = buffer.indexOf("\n\n");
            }
        }

        // Không có event "done" nghĩa là proxy/SSE bị cắt giữa chừng; đừng
        // đánh dấu lượt chạy là thành công.
        if (!finished) {
            onError?.(new Error("Agent stream ended before the run finished."));
        }
    })().catch((error) => {
        if (error?.name === "AbortError") return;
        onError?.(error);
    });

    return () => controller.abort();
};

export default startAgentStream;
