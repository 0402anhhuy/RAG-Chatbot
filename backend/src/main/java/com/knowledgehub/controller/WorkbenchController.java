package com.knowledgehub.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.knowledgehub.dto.request.AgentStreamRequest;
import com.knowledgehub.dto.request.ChatMessageRequest;
import com.knowledgehub.dto.request.ChatSessionUpdateRequest;
import com.knowledgehub.dto.request.WorkbenchFileCreateRequest;
import com.knowledgehub.dto.request.WorkbenchFileUpdateRequest;
import com.knowledgehub.dto.request.WorkbenchSettingsUpdateRequest;
import com.knowledgehub.dto.request.WorkbenchSyncRequest;
import com.knowledgehub.dto.response.ChatMessageResponse;
import com.knowledgehub.dto.response.WorkbenchFileContentResponse;
import com.knowledgehub.dto.response.WorkbenchFileResponse;
import com.knowledgehub.dto.response.WorkbenchSettingsResponse;
import com.knowledgehub.dto.response.WorkbenchSkillResponse;
import com.knowledgehub.entity.MessageRole;
import com.knowledgehub.entity.User;
import com.knowledgehub.rag.RagCallContext;
import com.knowledgehub.rag.RagServiceClient;
import com.knowledgehub.service.interfaces.ChatService;
import com.knowledgehub.service.interfaces.WorkbenchService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.method.annotation.StreamingResponseBody;

import java.io.IOException;
import java.io.OutputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;
import java.util.concurrent.atomic.AtomicReference;

/**
 * API cho tab IDE trong một project: cây file, đọc/lưu file trên editor, sync
 * với thư mục local, tải transcript và cấu hình thanh prompt.
 */
@RestController
@RequiredArgsConstructor
@RequestMapping("/api/projects/{projectId}/workbench")
public class WorkbenchController {

    private final WorkbenchService workbenchService;
    private final ChatService chatService;
    private final RagServiceClient ragServiceClient;
    private final ObjectMapper objectMapper;

    // ------------------------------------------------------------------ files
    @GetMapping("/files")
    public ResponseEntity<List<WorkbenchFileResponse>> listFiles(
            @PathVariable UUID projectId,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String extension,
            @RequestParam(defaultValue = "true") boolean tree) {
        return ResponseEntity.ok(workbenchService.listFiles(projectId, search, extension, tree));
    }

    @PostMapping("/files")
    public ResponseEntity<WorkbenchFileResponse> createFile(
            @PathVariable UUID projectId,
            @Valid @RequestBody WorkbenchFileCreateRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(workbenchService.createFile(projectId, request));
    }

    @GetMapping("/files/{fileId}")
    public ResponseEntity<WorkbenchFileContentResponse> getFile(
            @PathVariable UUID projectId,
            @PathVariable UUID fileId) {
        return ResponseEntity.ok(workbenchService.getFileContent(projectId, fileId));
    }

    @PatchMapping("/files/{fileId}")
    public ResponseEntity<WorkbenchFileContentResponse> saveFile(
            @PathVariable UUID projectId,
            @PathVariable UUID fileId,
            @RequestBody WorkbenchFileUpdateRequest request) {
        return ResponseEntity.ok(workbenchService.saveFileContent(projectId, fileId, request));
    }

    @DeleteMapping("/files/{fileId}")
    public ResponseEntity<Void> deleteFile(
            @PathVariable UUID projectId,
            @PathVariable UUID fileId) {
        workbenchService.deleteFile(projectId, fileId);
        return ResponseEntity.noContent().build();
    }

    /**
     * "Sync to folder": đẩy toàn bộ file đang có trên máy lên workspace.
     */
    @PostMapping("/sync")
    public ResponseEntity<List<WorkbenchFileResponse>> sync(
            @PathVariable UUID projectId,
            @Valid @RequestBody List<@Valid WorkbenchSyncRequest> files) {
        return ResponseEntity.ok(workbenchService.syncToWorkspace(projectId, files));
    }

    /**
     * "Upload file": nội dung một file dạng text (markdown, code, txt...).
     */
    @PostMapping("/upload")
    public ResponseEntity<WorkbenchFileResponse> upload(
            @PathVariable UUID projectId,
            @Valid @RequestBody WorkbenchSyncRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(workbenchService.uploadFile(projectId, request.path(), request.content()));
    }

    /**
     * "Download workspace": cả workspace dưới dạng một file markdown để FE tải
     * về.
     */
    @GetMapping(value = "/download", produces = MediaType.TEXT_MARKDOWN_VALUE)
    public ResponseEntity<String> downloadWorkspace(
            @PathVariable UUID projectId,
            @RequestParam(required = false) String filename) {
        String content = workbenchService.buildTranscript(projectId, null);
        String safeName = filename == null || filename.isBlank() ? "workspace.md" : filename.trim();
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + safeName + "\"")
                .body(content);
    }

    /**
     * "Download transcript (.md)" của conversation đang mở.
     */
    @GetMapping(value = "/conversations/{conversationId}/transcript", produces = MediaType.TEXT_MARKDOWN_VALUE)
    public ResponseEntity<String> downloadTranscript(
            @PathVariable UUID projectId,
            @PathVariable UUID conversationId) {
        String content = workbenchService.buildTranscript(projectId, conversationId);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"transcript.md\"")
                .body(content);
    }

    // --------------------------------------------------------------- settings
    @GetMapping("/settings")
    public ResponseEntity<WorkbenchSettingsResponse> getSettings(
            @PathVariable UUID projectId,
            @RequestParam(required = false) UUID conversationId) {
        return ResponseEntity.ok(workbenchService.getSettings(projectId, conversationId));
    }

    @PatchMapping("/settings")
    public ResponseEntity<WorkbenchSettingsResponse> updateSettings(
            @PathVariable UUID projectId,
            @RequestParam UUID conversationId,
            @RequestBody WorkbenchSettingsUpdateRequest request) {
        return ResponseEntity.ok(workbenchService.updateSettings(projectId, conversationId, request));
    }

    // ------------------------------------------------------------------ skills
    /**
     * Skill thật trong thư mục {@code skills/} của repo, do rag-service quét.
     */
    @GetMapping("/skills")
    public ResponseEntity<List<WorkbenchSkillResponse>> listSkills(
            @PathVariable UUID projectId) {
        workbenchService.requireProject(projectId);
        return ResponseEntity.ok(workbenchService.listSkills());
    }

    // ------------------------------------------------------------- agent stream
    /**
     * Chạy agent thật: Spring chuyển SSE từ rag-service về FE, đồng thời lưu
     * user message + assistant message (kèm parts để Stream/Graph replay được).
     */
    @PostMapping(value = "/agent/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public ResponseEntity<StreamingResponseBody> streamAgent(
            @AuthenticationPrincipal User user,
            @PathVariable UUID projectId,
            @RequestParam UUID conversationId,
            @Valid @RequestBody AgentStreamRequest request) {

        if (user == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentication required");
        }
        workbenchService.requireConversation(projectId, conversationId);

        List<ChatMessageResponse> previous =
                chatService.getMessages(user.getId(), conversationId);
        List<Map<String, String>> history = previous.stream()
                .skip(Math.max(0, previous.size() - 16))
                .map(message -> Map.of(
                        "role", message.role() == MessageRole.USER ? "user" : "assistant",
                        "content", message.content() == null ? "" : message.content()))
                .toList();

        String context = workbenchService.buildAgentContext(projectId, request.query());
        WorkbenchSettingsResponse settings =
                workbenchService.getSettings(projectId, conversationId);

        if (previous.isEmpty()) {
            renameConversationFromPrompt(user.getId(), conversationId, request.query());
        }

        chatService.addMessage(user.getId(), conversationId, new ChatMessageRequest(
                request.query(), MessageRole.USER, null, null, 0L, 0d));

        Map<String, Object> body = new HashMap<>();
        body.put("query", request.query());
        body.put("skillIds", request.skillIds() == null ? List.of() : request.skillIds());
        body.put("skillMode",
                request.skillMode() == null || request.skillMode().isBlank()
                        ? "Auto"
                        : request.skillMode());
        body.put("projectId", projectId.toString());
        body.put("userId", user.getId().toString());
        body.put("includeThinking",
                request.includeThinking() != null
                        ? request.includeThinking()
                        : !settings.hideThinking());
        body.put("projectContext", context);
        body.put("history", history);
        if (request.provider() != null && !request.provider().isBlank()) {
            body.put("provider", request.provider());
        }
        if (request.model() != null && !request.model().isBlank()) {
            body.put("model", request.model());
        }

        final String requestJson;
        try {
            requestJson = objectMapper.writeValueAsString(body);
        } catch (Exception exception) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Unable to encode the agent request", exception);
        }

        StringBuilder answer = new StringBuilder();
        AtomicReference<String> partsJson = new AtomicReference<>();
        AtomicLong completionTokens = new AtomicLong(0);

        StreamingResponseBody stream = output -> {
            try {
                ragServiceClient.streamAgent(
                        requestJson,
                        RagCallContext.of(user.getId(), projectId, null),
                        line -> {
                            try {
                                output.write(line.getBytes(StandardCharsets.UTF_8));
                                output.write('\n');
                                output.flush();
                            } catch (IOException exception) {
                                throw new UncheckedIOException(exception);
                            }
                            collectProgress(line, answer, partsJson, completionTokens);
                        });
            } catch (UncheckedIOException exception) {
                // Client đã đóng kết nối: không ghi thêm gì được nữa.
            } catch (RuntimeException exception) {
                // rag-service lỗi/không chạy: trả lỗi trong chính SSE thay vì
                // để Spring trả 500 sau khi header đã gửi đi.
                writeStreamError(output, describeAgentFailure(exception));
            } finally {
                persistAssistantMessage(
                        user.getId(), conversationId, answer, partsJson, completionTokens);
            }
        };

        return ResponseEntity.ok()
                .contentType(MediaType.TEXT_EVENT_STREAM)
                .header(HttpHeaders.CACHE_CONTROL, "no-cache")
                .header(HttpHeaders.CONNECTION, "keep-alive")
                .header("X-Accel-Buffering", "no")
                .body(stream);
    }

    /**
     * Lỗi trước/dứt giữa stream vẫn phải đi ra dưới dạng SSE để FE hiển thị
     * đúng message thay vì "Failed to load resource: 500".
     */
    private void writeStreamError(OutputStream output, String message) {
        try {
            Map<String, Object> payload = new HashMap<>();
            payload.put("type", "error");
            payload.put("message", message);
            String data = objectMapper.writeValueAsString(payload);
            output.write(("event: error\ndata: " + data + "\n\n").getBytes(StandardCharsets.UTF_8));
            output.flush();
        } catch (IOException ignored) {
            // Client đã ngắt kết nối; không còn gì để gửi.
        }
    }

    private String describeAgentFailure(RuntimeException exception) {
        String reason = exception instanceof ResponseStatusException statusException
                ? statusException.getReason()
                : exception.getMessage();
        if (reason == null || reason.isBlank()) {
            reason = "The RAG agent service is unavailable. Start rag-service and try again.";
        }
        reason = reason.replaceAll("\\s+", " ").trim();
        if (reason.length() > 400) {
            reason = reason.substring(0, 400).trim() + "…";
        }
        return reason;
    }

    private void collectProgress(
            String line,
            StringBuilder answer,
            AtomicReference<String> partsJson,
            AtomicLong completionTokens) {
        if (line == null || !line.startsWith("data:")) {
            return;
        }
        String payload = line.substring(5).trim();
        if (payload.isEmpty()) {
            return;
        }
        try {
            JsonNode node = objectMapper.readTree(payload);
            String type = node.path("type").asText("");
            if ("text_delta".equals(type)) {
                answer.append(node.path("text").asText(""));
            }
            if (node.has("parts") && node.get("parts").isArray()) {
                partsJson.set(objectMapper.writeValueAsString(node.get("parts")));
            }
            JsonNode usage = node.get("usage");
            if (usage != null && usage.isObject()) {
                long tokens = usage.path("completion_tokens").asLong(0);
                if (tokens > 0) {
                    completionTokens.set(tokens);
                }
            }
        } catch (Exception ignored) {
            // Non-JSON keep-alive comments or provider text must not break the proxy.
        }
    }

    private void persistAssistantMessage(
            UUID userId,
            UUID conversationId,
            StringBuilder answer,
            AtomicReference<String> partsJson,
            AtomicLong completionTokens) {
        String content = answer.toString().trim();
        String parts = partsJson.get();
        if (content.isEmpty() && parts == null) {
            return;
        }
        try {
            chatService.addMessage(userId, conversationId, new ChatMessageRequest(
                    content,
                    MessageRole.ASSISTANT,
                    null,
                    parts,
                    completionTokens.get(),
                    0d));
        } catch (Exception ignored) {
            // The client already received the stream; a persistence failure must
            // not crash the async response.
        }
    }

    private void renameConversationFromPrompt(UUID userId, UUID conversationId, String query) {
        String title = query == null ? "" : query.replaceAll("\\s+", " ").trim();
        title = title
                .replaceAll("(?:^|\\s)/[A-Za-z0-9][\\w.-]*(?=\\s|$)", " ")
                .replaceAll("\\s+", " ")
                .trim();
        if (title.isEmpty()) {
            return;
        }
        try {
            String current = chatService.getSession(userId, conversationId).title();
            if (current != null
                    && !current.isBlank()
                    && !"New conversation".equalsIgnoreCase(current)
                    && !"New Chat".equalsIgnoreCase(current)) {
                return;
            }
            if (title.length() > 60) {
                title = title.substring(0, 60).trim() + "…";
            }
            chatService.updateSession(
                    userId,
                    conversationId,
                    new ChatSessionUpdateRequest(title, null, null, null));
        } catch (Exception ignored) {
            // Renaming is a convenience; never block the agent run for it.
        }
    }
}
