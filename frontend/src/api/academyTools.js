import { buildQuery, request } from "@/api/client.js";

// Công cụ học tập của một Academy Project. Mọi request đều kèm workspaceId để
// BE chỉ đọc tài liệu/lượt chạy thuộc đúng project.
export const academyToolApi = {
    list: (userId, workspaceId) =>
        request(`/users/${userId}/academy-tools${buildQuery({ workspaceId })}`),

    context: (userId, toolId, workspaceId) =>
        request(
            `/users/${userId}/academy-tools/${toolId}/context${buildQuery({ workspaceId })}`,
        ),

    // Chạy tool: { documentIds, prompt, topic, difficulty, questionCount }
    run: (userId, toolId, workspaceId, payload = {}) =>
        request(
            `/users/${userId}/academy-tools/${toolId}/run${buildQuery({ workspaceId })}`,
            {
                method: "POST",
                body: JSON.stringify(payload),
            },
        ),

    latest: (userId, toolId, workspaceId) =>
        request(
            `/users/${userId}/academy-tools/${toolId}/latest${buildQuery({ workspaceId })}`,
        ),

    runs: (userId, toolId, workspaceId, limit) =>
        request(
            `/users/${userId}/academy-tools/${toolId}/runs${buildQuery({
                workspaceId,
                limit,
            })}`,
        ),
};
