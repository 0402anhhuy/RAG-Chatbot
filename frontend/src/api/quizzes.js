import { buildQuery, request } from "@/api/client.js";

// Đề kiểm tra của tab Quizzes. status / score / lastAttempt do BE suy ra từ các
// lượt làm của userId nên FE chỉ hiển thị.
export const quizApi = {
    list: ({ ownerId, workspaceId, userId, status, search } = {}) => {
        return request(`/quizzes${buildQuery({
            ownerId: ownerId,
            workspaceId: workspaceId,
            userId: userId,
            status: status,
            search: search,
        })}`);
    },

    // Số liệu thanh "Quick Metrics" đầu tab
    stats: ({ ownerId, workspaceId, userId } = {}) => {
        return request(`/quizzes/stats${buildQuery({
            ownerId: ownerId,
            workspaceId: workspaceId,
            userId: userId,
        })}`);
    },

    getById: (quizId) => request(`/quizzes/${quizId}`),

    getQuestions: (quizId) => request(`/quizzes/${quizId}/questions`),

    create: (_ownerId, quiz) =>
        request("/quizzes", {
            method: "POST",
            body: JSON.stringify(quiz),
        }),

    update: (quizId, changes) =>
        request(`/quizzes/${quizId}`, {
            method: "PATCH",
            body: JSON.stringify(changes),
        }),

    remove: (quizId) =>
        request(`/quizzes/${quizId}`, {
            method: "DELETE",
        }),

    // "Start Full Assessment"
    startAttempt: (quizId) =>
        request(`/quizzes/${quizId}/attempts`, {
            method: "POST",
        }),

    // Nộp bài: correctCount / questionCount để BE ghi điểm
    submitAttempt: (quizId, payload) =>
        request(`/quizzes/${quizId}/attempts/submit`, {
            method: "POST",
            body: JSON.stringify(payload || {}),
        }),
};
