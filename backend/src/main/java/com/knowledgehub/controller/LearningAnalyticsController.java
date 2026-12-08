package com.knowledgehub.controller;

import com.knowledgehub.dto.response.LearningAnalyticsResponse;
import com.knowledgehub.entity.User;
import com.knowledgehub.rag.RagWorkspaceAccess;
import com.knowledgehub.service.interfaces.LearningAnalyticsService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

/**
 * Số liệu học tập của tab Analytics (Academy Hub) trong một project.
 *
 * <p>
 * Mastery, competency breakdown, điểm gần đây và knowledge gap đều tính từ dữ
 * liệu bài làm thật của project được chọn.
 * </p>
 */
@RestController
@RequiredArgsConstructor
@RequestMapping("/api/learning-analytics")
public class LearningAnalyticsController {

    private final LearningAnalyticsService learningAnalyticsService;
    private final RagWorkspaceAccess workspaceAccess;

    @GetMapping
    public ResponseEntity<LearningAnalyticsResponse> getAnalytics(
            @AuthenticationPrincipal User user,
            @RequestParam UUID workspaceId,
            @RequestParam(required = false) String range) {
        workspaceAccess.requireReadAccess(user.getId(), workspaceId, List.of());
        return ResponseEntity.ok(
                learningAnalyticsService.getAnalytics(user.getId(), workspaceId, user.getId(), range));
    }
}
