package com.knowledgehub.controller.academyhub;

import com.knowledgehub.dto.request.QuizAttemptRequest;
import com.knowledgehub.dto.request.QuizCreateRequest;
import com.knowledgehub.dto.request.QuizUpdateRequest;
import com.knowledgehub.dto.response.QuizQuestionResponse;
import com.knowledgehub.dto.response.QuizResponse;
import com.knowledgehub.dto.response.QuizStatsResponse;
import com.knowledgehub.entity.User;
import com.knowledgehub.rag.RagWorkspaceAccess;
import com.knowledgehub.service.interfaces.QuizService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

/**
 * Đề kiểm tra của tab Quizzes (Academy Hub).
 *
 * <p>
 * Mọi endpoint đều scope theo project (workspaceId); status/score được suy ra
 * từ lượt làm của chính người dùng đang đăng nhập.
 * </p>
 */
@RestController
@RequiredArgsConstructor
@RequestMapping("/api/quizzes")
public class AcademyQuizController {

    private final QuizService quizService;
    private final RagWorkspaceAccess workspaceAccess;

    @GetMapping
    public ResponseEntity<List<QuizResponse>> list(
            @AuthenticationPrincipal User user,
            @RequestParam UUID workspaceId,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String search) {
        workspaceAccess.requireReadAccess(user.getId(), workspaceId, List.of());
        return ResponseEntity.ok(quizService.getQuizzes(
                user.getId(), workspaceId, user.getId(), status, search));
    }

    @GetMapping("/stats")
    public ResponseEntity<QuizStatsResponse> stats(
            @AuthenticationPrincipal User user,
            @RequestParam UUID workspaceId) {
        workspaceAccess.requireReadAccess(user.getId(), workspaceId, List.of());
        return ResponseEntity.ok(quizService.getStats(user.getId(), workspaceId, user.getId()));
    }

    @GetMapping("/{quizId}")
    public ResponseEntity<QuizResponse> get(
            @AuthenticationPrincipal User user,
            @PathVariable UUID quizId) {
        requireQuizAccess(user, quizId);
        return ResponseEntity.ok(quizService.getQuiz(quizId, user.getId()));
    }

    @GetMapping("/{quizId}/questions")
    public ResponseEntity<List<QuizQuestionResponse>> questions(
            @AuthenticationPrincipal User user,
            @PathVariable UUID quizId) {
        requireQuizAccess(user, quizId);
        return ResponseEntity.ok(quizService.getQuestions(quizId));
    }

    @PostMapping
    public ResponseEntity<QuizResponse> create(
            @AuthenticationPrincipal User user,
            @Valid @RequestBody QuizCreateRequest request) {
        if (request.workspaceId() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "workspaceId is required");
        }
        workspaceAccess.requireReadAccess(user.getId(), request.workspaceId(), List.of());
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(quizService.create(user.getId(), request));
    }

    @PatchMapping("/{quizId}")
    public ResponseEntity<QuizResponse> update(
            @AuthenticationPrincipal User user,
            @PathVariable UUID quizId,
            @Valid @RequestBody QuizUpdateRequest changes) {
        requireQuizAccess(user, quizId);
        return ResponseEntity.ok(quizService.update(quizId, changes));
    }

    @DeleteMapping("/{quizId}")
    public ResponseEntity<Void> delete(
            @AuthenticationPrincipal User user,
            @PathVariable UUID quizId) {
        requireQuizAccess(user, quizId);
        quizService.delete(quizId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{quizId}/attempts")
    public ResponseEntity<QuizResponse> startAttempt(
            @AuthenticationPrincipal User user,
            @PathVariable UUID quizId) {
        requireQuizAccess(user, quizId);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(quizService.startAttempt(quizId, user.getId()));
    }

    @PostMapping("/{quizId}/attempts/submit")
    public ResponseEntity<QuizResponse> submitAttempt(
            @AuthenticationPrincipal User user,
            @PathVariable UUID quizId,
            @RequestBody(required = false) QuizAttemptRequest request) {
        requireQuizAccess(user, quizId);
        return ResponseEntity.ok(quizService.submitAttempt(quizId, user.getId(), request));
    }

    private void requireQuizAccess(User user, UUID quizId) {
        QuizResponse quiz = quizService.getQuiz(quizId, user.getId());
        if (quiz.workspaceId() == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Quiz not found");
        }
        workspaceAccess.requireReadAccess(user.getId(), quiz.workspaceId(), List.of());
    }
}
