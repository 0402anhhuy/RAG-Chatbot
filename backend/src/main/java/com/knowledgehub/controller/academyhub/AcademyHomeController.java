package com.knowledgehub.controller.academyhub;

import com.knowledgehub.dto.response.AcademyHomeResponse;
import com.knowledgehub.entity.User;
import com.knowledgehub.rag.RagWorkspaceAccess;
import com.knowledgehub.service.interfaces.AcademyHomeService;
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
 * Dashboard của một Academy Project (tab Overview/Home).
 */
@RestController
@RequiredArgsConstructor
@RequestMapping("/api/academy-home")
public class AcademyHomeController {

    private final AcademyHomeService academyHomeService;
    private final RagWorkspaceAccess workspaceAccess;

    /**
     * @param workspaceId project đang mở (bắt buộc)
     * @param range 7d | 30d | all (mặc định 30d)
     */
    @GetMapping
    public ResponseEntity<AcademyHomeResponse> getHome(
            @AuthenticationPrincipal User user,
            @RequestParam UUID workspaceId,
            @RequestParam(required = false) String range) {
        workspaceAccess.requireReadAccess(user.getId(), workspaceId, List.of());
        return ResponseEntity.ok(
                academyHomeService.getHome(user.getId(), workspaceId, range));
    }
}
