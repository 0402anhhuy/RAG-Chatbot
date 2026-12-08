package com.knowledgehub.controller.academyhub;

import com.knowledgehub.dto.request.CourseCreateRequest;
import com.knowledgehub.dto.request.CourseUpdateRequest;
import com.knowledgehub.dto.response.CourseResponse;
import com.knowledgehub.entity.User;
import com.knowledgehub.rag.RagWorkspaceAccess;
import com.knowledgehub.service.interfaces.CourseService;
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
 * Khóa học của Academy Hub (tab Courses). Tài liệu học tập nằm trong
 * CourseResponse.materials và được lấy từ documents của cùng workspace.
 */
@RestController
@RequiredArgsConstructor
@RequestMapping("/api/courses")
public class AcademyCourseController {

    private final CourseService courseService;
    private final RagWorkspaceAccess workspaceAccess;

    /**
     * Danh sách khóa học trong đúng project (workspaceId bắt buộc).
     *
     * @param status completed | in_progress | để trống = tất cả
     */
    @GetMapping
    public ResponseEntity<List<CourseResponse>> list(
            @AuthenticationPrincipal User user,
            @RequestParam UUID workspaceId,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String search) {
        workspaceAccess.requireReadAccess(user.getId(), workspaceId, List.of());
        return ResponseEntity.ok(courseService.getCourses(user.getId(), workspaceId, status, search));
    }

    @GetMapping("/{courseId}")
    public ResponseEntity<CourseResponse> get(
            @AuthenticationPrincipal User user,
            @PathVariable UUID courseId) {
        requireCourseAccess(user, courseId);
        return ResponseEntity.ok(courseService.getCourse(courseId));
    }

    /**
     * "Join Course" — thêm khóa học vào project hiện tại.
     */
    @PostMapping
    public ResponseEntity<CourseResponse> create(
            @AuthenticationPrincipal User user,
            @Valid @RequestBody CourseCreateRequest request) {
        if (request.workspaceId() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "workspaceId is required");
        }
        workspaceAccess.requireReadAccess(user.getId(), request.workspaceId(), List.of());
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(courseService.create(user.getId(), request));
    }

    @PatchMapping("/{courseId}")
    public ResponseEntity<CourseResponse> update(
            @AuthenticationPrincipal User user,
            @PathVariable UUID courseId,
            @Valid @RequestBody CourseUpdateRequest changes) {
        requireCourseAccess(user, courseId);
        return ResponseEntity.ok(courseService.update(courseId, changes));
    }

    @DeleteMapping("/{courseId}")
    public ResponseEntity<Void> delete(
            @AuthenticationPrincipal User user,
            @PathVariable UUID courseId) {
        requireCourseAccess(user, courseId);
        courseService.delete(courseId);
        return ResponseEntity.noContent().build();
    }

    /**
     * Bỏ khóa khỏi danh sách nhưng giữ lại tài liệu đã upload.
     */
    @PostMapping("/{courseId}/leave")
    public ResponseEntity<Void> leave(
            @AuthenticationPrincipal User user,
            @PathVariable UUID courseId) {
        requireCourseAccess(user, courseId);
        courseService.leave(courseId);
        return ResponseEntity.noContent().build();
    }

    private void requireCourseAccess(User user, UUID courseId) {
        CourseResponse course = courseService.getCourse(courseId);
        if (course.workspaceId() == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Course not found");
        }
        workspaceAccess.requireReadAccess(user.getId(), course.workspaceId(), List.of());
    }
}
