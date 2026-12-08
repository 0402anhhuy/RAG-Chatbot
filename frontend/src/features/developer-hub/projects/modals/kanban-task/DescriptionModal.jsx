import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Sparkles, X } from "lucide-react";
import { useFocusTrap } from "@/hooks/useFocusTrap.js";
import { markdownToHtml } from "@/features/developer-hub/projects/workbench/helpers/markdown.js";
import { highlightMarkdownSource } from "@/features/developer-hub/projects/workbench/helpers/syntax.js";
import "@/features/developer-hub/projects/modals/kanban-task/DescriptionModal.css";

/**
 * Textarea trong suốt đặt chồng lên một <pre> đã tô màu markdown.
 * Hai lớp dùng CHUNG font/padding/line-height nên chữ khớp từng ký tự;
 * cuộn dọc thì đồng bộ, wrap để cả hai lớp cùng xuống dòng như nhau.
 */
const MarkdownEditor = ({
    id,
    value,
    onChange,
    placeholder,
    disabled,
    ariaLabelledBy,
}) => {
    const highlightRef = useRef(null);
    const html = useMemo(() => `${highlightMarkdownSource(value)}\n`, [value]);

    return (
        <div className="dm-md-editor">
            <pre ref={highlightRef} className="dm-md-highlight" aria-hidden="true">
                <code dangerouslySetInnerHTML={{ __html: html }} />
            </pre>
            {!value && <span className="dm-md-placeholder">{placeholder}</span>}
            <textarea
                id={id}
                role="tabpanel"
                aria-labelledby={ariaLabelledBy}
                className="dm-textarea dm-result-input dm-md-input"
                value={value}
                onChange={onChange}
                spellCheck={false}
                disabled={disabled}
                onScroll={(event) => {
                    if (highlightRef.current)
                        highlightRef.current.scrollTop = event.currentTarget.scrollTop;
                }}
            />
        </div>
    );
};

/**
 * Modal "Generate Task Description" — lớp trên của form task.
 *
 * Luồng: mô tả yêu cầu (trái) → Generate → kết quả ở tab Edit/Preview (phải)
 * → Save đưa nội dung về ô Description của form. Task chỉ lưu khi bấm
 * Create Task / Save Changes ở form phía dưới.
 *
 * Không đổi form khi Cancel / X / Esc (chỉ hỏi lại nếu có thay đổi chưa lưu).
 */

const CONFIRM_OVERWRITE = "overwrite";
const CONFIRM_DISCARD = "discard";

const DescriptionModal = ({
    isOpen,
    initialValue = "",
    initialTab = "edit",
    onSave,
    onClose,
    generate,
    /** Ngữ cảnh thêm từ form (title, projectId) — chỉ chuyển tiếp cho `generate`. */
    context = null,
    // Copy có thể ghi đè để tái dùng modal cho nội dung khác (vd. prompt agent).
    title = "Generate Task Description",
    subtitle = "Describe what the task should do, then generate a structured description.",
    promptLabel = "What should this task do?",
    promptPlaceholder = "Describe the task requirements, acceptance criteria, or technical context...",
    generatingText = "Generating description…",
    resultLabel = "Generated description",
    resultPlaceholder = "Generated description will appear here...",
    emptyPreviewText = "Nothing to preview yet. Generate or write a description first.",
    readyText = "Description generated — review before saving",
    errorFallback = "Could not generate a description. Please try again.",
    emptyResultError = "The generator returned an empty description.",
    confirmOverwriteText = "Generating will replace the current description. Continue?",
    viewLabel = "Description view",
}) => {
    const [prompt, setPrompt] = useState("");
    const [draft, setDraft] = useState(initialValue);
    const [tab, setTab] = useState(initialTab);
    const [isGenerating, setIsGenerating] = useState(false);
    const [error, setError] = useState("");
    const [confirm, setConfirm] = useState(null); // null | "overwrite" | "discard"
    const [state, setState] = useState("idle"); // idle | loading | ready | error

    const cardRef = useRef(null);
    const promptRef = useRef(null);
    const saveRef = useRef(null);
    const requestRef = useRef(0);
    const aliveRef = useRef(true);

    // Mở lại: nạp nội dung hiện có của form, reset mọi trạng thái tạm.
    useEffect(() => {
        if (!isOpen) return;
        aliveRef.current = true;
        requestRef.current += 1;
        setDraft(initialValue || "");
        setTab(initialTab === "preview" ? "preview" : "edit");
        setPrompt("");
        setError("");
        setConfirm(null);
        setIsGenerating(false);
        setState("idle");
        return () => {
            // Đóng modal khi đang generate → bỏ qua kết quả trả về sau đó.
            aliveRef.current = false;
            requestRef.current += 1;
        };
        // Chỉ chạy khi mở/đóng, không reset khi gõ
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isOpen]);

    const dirty = draft !== (initialValue || "");
    const canGenerate = prompt.trim().length > 0 && !isGenerating;

    const previewHtml = useMemo(
        () => (tab === "preview" && draft.trim() ? markdownToHtml(draft) : ""),
        [tab, draft],
    );

    // ---- actions -----------------------------------------------------------

    const runGenerate = async () => {
        if (!canGenerate) return;
        if (draft.trim()) {
            setConfirm(CONFIRM_OVERWRITE);
            return;
        }
        await doGenerate();
    };

    const doGenerate = async () => {
        const requestId = requestRef.current + 1;
        requestRef.current = requestId;
        setConfirm(null);
        setError("");
        setIsGenerating(true);
        setState("loading");
        try {
            const result = await generate({
                prompt: prompt.trim(),
                current: draft,
                ...(context || {}),
            });
            if (!aliveRef.current || requestRef.current !== requestId) return;
            if (typeof result !== "string" || !result.trim()) {
                throw new Error(emptyResultError);
            }
            setDraft(result);
            setTab("edit");
            setState("ready");
        } catch (err) {
            if (!aliveRef.current || requestRef.current !== requestId) return;
            // Giữ nguyên yêu cầu đã nhập và nội dung cũ.
            setError(err?.message || errorFallback);
            setState("error");
        } finally {
            if (aliveRef.current && requestRef.current === requestId)
                setIsGenerating(false);
        }
    };

    const requestClose = () => {
        if (dirty) {
            setConfirm(CONFIRM_DISCARD);
            return;
        }
        onClose?.();
    };

    const handleSave = () => {
        onSave(draft);
    };

    useFocusTrap({
        containerRef: cardRef,
        active: isOpen && !confirm,
        initialFocusRef: promptRef,
        onEscape: () => {
            if (confirm) {
                setConfirm(null);
                return;
            }
            requestClose();
        },
    });

    if (!isOpen) return null;

    return createPortal(
        <div className="dm-overlay" role="presentation">
            <div
                ref={cardRef}
                className="dm-card"
                role="dialog"
                aria-modal="true"
                aria-label={title}
            >
                <header className="dm-header">
                    <div className="dm-heading">
                        <h3>{title}</h3>
                        <p>{subtitle}</p>
                    </div>
                    <button
                        type="button"
                        className="dm-close"
                        onClick={requestClose}
                        aria-label={`Close ${title.toLowerCase()}`}
                    >
                        <X size={17} />
                    </button>
                </header>

                <div className="dm-body">
                    {/* ---------- Cột trái: yêu cầu ---------- */}
                    <section
                        className="dm-pane dm-pane-prompt"
                        aria-label={promptLabel}
                    >
                        <label className="dm-eyebrow" htmlFor="dm-prompt">
                            {promptLabel}
                        </label>
                        <textarea
                            id="dm-prompt"
                            ref={promptRef}
                            className="dm-textarea dm-prompt-input"
                            value={prompt}
                            onChange={(event) => setPrompt(event.target.value)}
                            placeholder={promptPlaceholder}
                            disabled={isGenerating}
                        />
                        <div className="dm-prompt-footer">
                            <span className="dm-counter">
                                {prompt.length} chars
                            </span>
                            <button
                                type="button"
                                className="dm-generate"
                                onClick={runGenerate}
                                disabled={!canGenerate}
                            >
                                <Sparkles size={14} />
                                <span>
                                    {isGenerating
                                        ? "Generating..."
                                        : "Generate"}
                                </span>
                            </button>
                        </div>
                    </section>

                    {/* ---------- Cột phải: kết quả ---------- */}
                    <section
                        className="dm-pane dm-pane-result"
                        aria-label={resultLabel}
                    >
                        <div
                            className="dm-tabs"
                            role="tablist"
                            aria-label={viewLabel}
                        >
                            <button
                                type="button"
                                role="tab"
                                id="dm-tab-edit"
                                aria-selected={tab === "edit"}
                                aria-controls="dm-panel-edit"
                                className={`dm-tab ${tab === "edit" ? "is-active" : ""}`}
                                onClick={() => setTab("edit")}
                            >
                                Edit
                            </button>
                            <button
                                type="button"
                                role="tab"
                                id="dm-tab-preview"
                                aria-selected={tab === "preview"}
                                aria-controls="dm-panel-preview"
                                className={`dm-tab ${tab === "preview" ? "is-active" : ""}`}
                                onClick={() => setTab("preview")}
                            >
                                Preview
                            </button>
                        </div>

                        <div className="dm-result-wrap">
                            {isGenerating && (
                                <div className="dm-loading" role="status">
                                    <span
                                        className="dm-spinner"
                                        aria-hidden="true"
                                    />
                                    <span>{generatingText}</span>
                                </div>
                            )}

                            {tab === "edit" ? (
                                <MarkdownEditor
                                    id="dm-panel-edit"
                                    ariaLabelledBy="dm-tab-edit"
                                    value={draft}
                                    onChange={(event) => {
                                        setDraft(event.target.value);
                                        if (error) setError("");
                                    }}
                                    placeholder={resultPlaceholder}
                                    disabled={isGenerating}
                                />
                            ) : (
                                <div
                                    id="dm-panel-preview"
                                    role="tabpanel"
                                    aria-labelledby="dm-tab-preview"
                                    className="dm-preview"
                                >
                                    {draft.trim() ? (
                                        // markdownToHtml đã escape HTML trước khi render → không chạy script
                                        <div
                                            className="dm-preview-content md-preview"
                                            dangerouslySetInnerHTML={{
                                                __html: previewHtml,
                                            }}
                                        />
                                    ) : (
                                        <p className="dm-preview-empty">
                                            {emptyPreviewText}
                                        </p>
                                    )}
                                </div>
                            )}
                        </div>

                        {error && (
                            <p className="dm-error" role="alert">
                                {error}
                            </p>
                        )}
                    </section>
                </div>

                <footer className="dm-footer">
                    <span className="dm-state-text">
                        {state === "loading"
                            ? "Generating…"
                            : state === "error"
                              ? "Generation failed"
                              : state === "ready"
                                ? readyText
                                : ""}
                    </span>
                    <div className="dm-footer-actions">
                        <button
                            type="button"
                            className="dm-btn-ghost"
                            onClick={requestClose}
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            ref={saveRef}
                            className="dm-btn-primary"
                            onClick={handleSave}
                            disabled={!dirty || isGenerating}
                        >
                            Save
                        </button>
                    </div>
                </footer>

                {confirm && (
                    <div className="dm-confirm-overlay" role="presentation">
                        <div
                            className="dm-confirm"
                            role="alertdialog"
                            aria-modal="true"
                            aria-label="Confirm"
                        >
                            <p>
                                {confirm === CONFIRM_OVERWRITE
                                    ? confirmOverwriteText
                                    : "You have unsaved changes. Discard them?"}
                            </p>
                            <div className="dm-confirm-actions">
                                <button
                                    type="button"
                                    className="dm-btn-ghost"
                                    onClick={() => setConfirm(null)}
                                >
                                    Keep editing
                                </button>
                                <button
                                    type="button"
                                    className="dm-btn-primary"
                                    onClick={() =>
                                        confirm === CONFIRM_OVERWRITE
                                            ? doGenerate()
                                            : onClose?.()
                                    }
                                >
                                    {confirm === CONFIRM_OVERWRITE
                                        ? "Overwrite"
                                        : "Discard"}
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>,
        document.body,
    );
};

export default DescriptionModal;
