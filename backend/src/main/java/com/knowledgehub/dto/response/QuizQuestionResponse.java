package com.knowledgehub.dto.response;

import java.util.List;
import java.util.UUID;

/**
 * Một câu hỏi đầy đủ của đề, dùng cho màn hình làm full assessment.
 */
public record QuizQuestionResponse(
        UUID id,
        int position,
        String prompt,
        List<String> options,
        int correctIndex,
        String explanation,
        String ragSource) {
}
