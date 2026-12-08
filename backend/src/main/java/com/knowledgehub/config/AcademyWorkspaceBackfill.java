package com.knowledgehub.config;

import com.knowledgehub.entity.Workspace;
import com.knowledgehub.entity.WorkspaceHub;
import com.knowledgehub.repository.ChatSessionRepository;
import com.knowledgehub.repository.CourseRepository;
import com.knowledgehub.repository.DocumentRepository;
import com.knowledgehub.repository.QuizRepository;
import com.knowledgehub.repository.StudyNoteRepository;
import com.knowledgehub.repository.WorkspaceRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;

/**
 * One-off backfill: biến các workspace Academy cũ thành Academy Project.
 *
 * <p>
 * Trước khi có mô hình project, Academy Hub dùng workspace đầu tiên và tự tạo
 * "My Workspace"; Course/Quiz service cũng tự tạo "Academy". Runner này đánh
 * dấu những workspace đó là {@link WorkspaceHub#ACADEMY} để chúng xuất hiện
 * trong danh sách project mà không phải di chuyển dữ liệu. Chạy lặp lại an
 * toàn: workspace đã có hub khác GENERAL sẽ được giữ nguyên.
 * </p>
 */
@Component
@RequiredArgsConstructor
@Slf4j
public class AcademyWorkspaceBackfill implements ApplicationRunner {

    private final WorkspaceRepository workspaceRepository;
    private final DocumentRepository documentRepository;
    private final CourseRepository courseRepository;
    private final QuizRepository quizRepository;
    private final StudyNoteRepository studyNoteRepository;
    private final ChatSessionRepository chatSessionRepository;

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        List<Workspace> workspaces = workspaceRepository.findAll();
        int migrated = 0;
        for (Workspace workspace : workspaces) {
            if (workspace.getHub() != null && workspace.getHub() != WorkspaceHub.GENERAL) {
                continue;
            }
            if (!looksLikeAcademy(workspace)) {
                continue;
            }
            workspace.setHub(WorkspaceHub.ACADEMY);
            workspaceRepository.save(workspace);
            migrated++;
        }
        if (migrated > 0) {
            log.info("Marked {} workspace(s) as Academy projects.", migrated);
        }
    }

    private boolean looksLikeAcademy(Workspace workspace) {
        String name = workspace.getName() == null
                ? ""
                : workspace.getName().trim().toLowerCase(Locale.ROOT);
        if (name.equals("academy") || name.equals("my workspace")) {
            return true;
        }
        return !documentRepository.findByWorkspaceId(workspace.getId()).isEmpty()
                || !courseRepository.findByWorkspaceIdOrderByCreatedAtAsc(workspace.getId()).isEmpty()
                || !quizRepository.findByWorkspaceIdOrderByCreatedAtDesc(workspace.getId()).isEmpty()
                || !studyNoteRepository.findByWorkspaceIdOrderByCreatedAtDesc(workspace.getId()).isEmpty()
                || !chatSessionRepository.findByWorkspaceId(workspace.getId()).isEmpty();
    }
}
