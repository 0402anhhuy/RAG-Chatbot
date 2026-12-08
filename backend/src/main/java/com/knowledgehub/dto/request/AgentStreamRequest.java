package com.knowledgehub.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.List;

/**
 * Một lượt chạy agent cho Workbench. Skill id lấy từ picker "/" hoặc do người
 * dùng gõ trực tiếp; server cũng đọc lại token "/" trong query.
 */
public record AgentStreamRequest(
        @NotBlank
        @Size(max = 20000)
        String query,
        List<String> skillIds,
        String skillMode,
        String provider,
        String model,
        Boolean includeThinking) {

}
