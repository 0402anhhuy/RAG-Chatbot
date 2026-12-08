import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
    Folder,
    FileText,
    FileCode,
    RefreshCw,
    MoreVertical,
    Upload,
    FolderSync,
    Download,
    ChevronsUpDown,
    ChevronsDownUp,
    Search,
    Plus,
    Maximize2,
    Minimize2,
    RotateCw,
    MessageSquare,
    MessageCircleMore,
    GitCompare,
    Paperclip,
    Bot,
    Sparkles,
    Zap,
    Check,
    EyeOff,
    Save,
    Loader2,
    Trash2,
    GitBranch,
    BookOpen,
    Pencil,
    ArrowUp,
    ArrowDownToLine,
    ArrowDownFromLine,
    Square,
    Globe,
    X,
    Play,
    ZoomIn,
    ZoomOut,
    RotateCcw,
    CheckCircle2,
    PanelsTopLeft,
    Layers,
    AtSign,
    Eye,
    CodeXml,
    PanelRight,
    ArrowRightLeft,
    Shield,
    ChevronDown,
    ChevronUp,
    Copy,
    FolderPlus,
    Link2,
} from "lucide-react";
import JSZip from "jszip";
import { agentApi, chatApi, workflowApi, workbenchApi } from "@/api";

// Workbench nằm ở tabs/projects/tabs/workbench nên cần 5 cấp "../" để về src.
import CustomSelector from "@/components/selector/CustomSelector.jsx";
import ChatWelcome from "@/features/developer-hub/projects/workbench/ChatWelcome.jsx";
import ChatThread from "@/features/developer-hub/projects/workbench/chat/ChatThread.jsx";
import ViewToggle from "@/features/developer-hub/projects/workbench/chat/ViewToggle.jsx";
import { useAgentChat } from "@/features/developer-hub/projects/workbench/chat/useAgentChat.js";
import "@/features/developer-hub/projects/workbench/chat/chat.css";
import {
    CONVO_FILTERS,
    PICKER_CONFIG,
    activeSlashQuery,
    canvasIconFor,
    pickedSkillIds,
    removeSkillToken,
    removeSkillTokens,
} from "@/features/developer-hub/projects/workbench/config/chat.js";
import { useToast } from "@/context/ToastContext.jsx";
import { useAsyncData } from "@/hooks/useAsyncData.js";
import WorkbenchFileTree from "@/features/developer-hub/projects/workbench/components/WorkbenchFileTree.jsx";
import WorkbenchGalaxy from "@/features/developer-hub/projects/workbench/components/WorkbenchGalaxy.jsx";
import WorkbenchFilePreview from "@/features/developer-hub/projects/workbench/components/WorkbenchFilePreview.jsx";
import {
    dataUrlToBlob,
    documentKindOfPath,
    isBase64DataUrl,
    isBinaryExtension,
} from "@/features/developer-hub/projects/workbench/helpers/binary.js";
import { fileCache } from "@/features/developer-hub/projects/workbench/store/workbenchFileCache.js";
import GitMarkIcon from "@/features/developer-hub/projects/workbench/components/GitMarkIcon.jsx";
import CreateAgentModal from "@/features/developer-hub/projects/modals/agents/CreateAgentModal.jsx";
import DocumentTypeIcon from "@/components/document-icon/DocumentTypeIcon.jsx";
import {
    buildFileTree,
    collectExtensions,
    collectFolderPaths,
    formatBytes,
    languageOfPath,
} from "@/features/developer-hub/projects/workbench/helpers/fileTree.js";
import { highlightCode } from "@/features/developer-hub/projects/workbench/helpers/syntax.js";
import { markdownToHtml } from "@/features/developer-hub/projects/workbench/helpers/markdown.js";
import "@/features/developer-hub/projects/workbench/helpers/markdown.css";
import {
    buildTranscriptMarkdown,
    downloadTextFile,
} from "@/features/developer-hub/projects/workbench/helpers/transcript.js";
import "@/features/developer-hub/projects/workbench/WorkbenchWorkspace.css";
import { getSessionUser } from "@/lib/session";
import { useFocusTrap } from "@/hooks/useFocusTrap.js";

// Mô tả skill trong SKILL.md khá dài; picker chỉ cần một câu ngắn.
const shortText = (value, max = 140) => {
    const text = String(value || "").replace(/\s+/g, " ").trim();
    if (text.length <= max) return text;
    const cut = text.lastIndexOf(" ", max);
    return `${text.slice(0, cut > max / 2 ? cut : max).trim()}…`;
};

const formatRelative = (value) => {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const diffMinutes = Math.round((Date.now() - date.getTime()) / 60000);
    if (diffMinutes < 1) return "just now";
    if (diffMinutes < 60) return `${diffMinutes}m ago`;
    if (diffMinutes < 60 * 24) return `${Math.round(diffMinutes / 60)}h ago`;
    if (diffMinutes < 60 * 24 * 7) return `${Math.round(diffMinutes / (60 * 24))}d ago`;
    return date.toLocaleDateString();
};

const downloadBlob = (blob, filename) => {
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
};

// Nhãn ngôn ngữ hiển thị ở status bar editor
const LANGUAGE_LABEL = {
    markdown: "Markdown",
    java: "Java",
    javascript: "JavaScript",
    typescript: "TypeScript",
    python: "Python",
    json: "JSON",
    sql: "SQL",
    html: "HTML",
    css: "CSS",
    xml: "XML",
    yaml: "YAML",
    shell: "Shell",
    properties: "Properties",
    plaintext: "Plain text",
};

/** Icon nhỏ theo loại file cho tab + file bar (md dùng badge chính thức). */
const renderFileGlyph = (file, size = 13) => {
    if (!file) return <FileText size={size} />;
    const ext = String(file.path || file.name || "")
        .split(".")
        .pop()
        ?.toLowerCase();
    if (ext === "md" || ext === "markdown" || file.language === "markdown") {
        return <DocumentTypeIcon ext="md" size={size + 2} labelled />;
    }
    if (file.name === ".gitignore") return <GitMarkIcon size={size} />;
    if ((file.language || "plaintext") !== "plaintext") return <FileCode size={size} />;
    return <FileText size={size} />;
};

// Canvas workflow builder: node kích thước là bội số của bước lưới 22px để
// input/output handle luôn rơi đúng lên các chấm của background.
const CANVAS_GRID = 22;
const CANVAS_NODE_WIDTH = 264;
const CANVAS_NODE_HEIGHT = 110;
const CANVAS_PARALLEL_ITEM = {
    id: "parallel",
    kind: "workflow",
    name: "Parallel",
    color: "#8B5CF6",
    iconKey: "network",
    role: "Fan-out",
    type: "FLOW",
};

// Snap về lưới 22px nhưng KHÔNG chặn toạ độ âm: kéo node được ra mọi phía của
// canvas (kể cả vùng đã pan lên trên/bên trái gốc).
const snapToCanvasGrid = (value) =>
    Math.round(Number(value || 0) / CANVAS_GRID) * CANVAS_GRID;

// File lớn hơn ngưỡng này chỉ escape HTML để tô màu, bỏ qua scanner regex —
// tránh treo main thread khi mở file minified/bundle lớn.
const MAX_HIGHLIGHT_CHARS = 300_000;
// Giới hạn upload để không nhồi file quá lớn vào 1 request JSON/base64.
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

/** Một dòng trong menu thao tác file/folder: chỉ icon + tiêu đề, không mô tả. */
const TreeActionItem = ({ icon: Icon, label, danger = false, ...props }) => (
    <button
        type="button"
        className={`dropdown-menu-item${danger ? " danger" : ""}`}
        {...props}
    >
        <Icon size={14} />
        <span>{label}</span>
    </button>
);

const WorkbenchWorkspace = ({
    project = null,
    activeSubView = "ide",
    conversation = null,
    onOpenConversation,
    onSubViewChange,
    _onOpenWorkflows,
}) => {
    const projectId = project?.id || null;
    const sessionUser = getSessionUser();
    const firstName = (sessionUser?.name || "there").trim().split(/\s+/)[0] || "there";
    const { showToast } = useToast();

    // ---------------------------------------------------------------- files
    const [files, setFiles] = useState([]);
    const [extensionFilter, setExtensionFilter] = useState("all");
    // Mở file: cache nội dung theo id (kèm updatedAt) để lần mở lại tức thì,
    // và id file đang tải để hiện trạng thái mở.
    const [openingFileId, setOpeningFileId] = useState(null);
    const openFileRequestRef = useRef(0);
    const prefetchingRef = useRef(new Set());
    const staleCheckRef = useRef(new Map());

    // Modal "Search files by name or path" (Ctrl/Cmd+P) — dữ liệu lấy từ files
    // thật của workspace trong tab IDE (workbenchApi.listFiles).
    const [isFilePaletteOpen, setIsFilePaletteOpen] = useState(false);
    const [filePaletteQuery, setFilePaletteQuery] = useState("");
    const [filePaletteIndex, setFilePaletteIndex] = useState(0);
    const [expandedFolders, setExpandedFolders] = useState(new Set());
    const [isFilesMenuOpen, setIsFilesMenuOpen] = useState(false);
    const [isCreateFileOpen, setIsCreateFileOpen] = useState(false);
    const [newFilePath, setNewFilePath] = useState("");
    const [creatingFile, setCreatingFile] = useState(false);

    // Menu thao tác nhanh cho 1 file/folder trong cây Files (nút "..." khi hover)
    const [fileActionMenu, setFileActionMenu] = useState(null);
    const fileActionMenuRef = useRef(null);
    const [fileActionBusy, setFileActionBusy] = useState(false);
    const [renamingNode, setRenamingNode] = useState(false);
    const [renamePath, setRenamePath] = useState("");

    // --------------------------------------------------------------- editor
    const [activeFile, setActiveFile] = useState(null);
    const [draft, setDraft] = useState("");
    const [savingFile, setSavingFile] = useState(false);
    // Tab đang mở trong editor (pill ở đầu khung code)
    const [openTabs, setOpenTabs] = useState([]);
    // File .md có 2 chế độ: xem code / xem preview
    const [editorMode, setEditorMode] = useState("code");
    // File ghim vào khung chat bằng nút @
    const [chatAttachments, setChatAttachments] = useState([]);
    // Skill đã chọn trong picker → pill ngay trong khung nhập (không chèn "/id")
    const [pickedSkillPills, setPickedSkillPills] = useState([]);
    const [cursor, setCursor] = useState({ line: 1, col: 1 });
    const fileInputRef = useRef(null);
    const folderInputRef = useRef(null);
    const filePaletteRef = useRef(null);
    const filePaletteInputRef = useRef(null);
    const preRef = useRef(null);
    const gutterRef = useRef(null);

    // -------------------------------------------------- resizable IDE columns
    const [filesWidth, setFilesWidth] = useState(250);
    const [chatWidth, setChatWidth] = useState(420);
    const [isChatPaneOpen, setIsChatPaneOpen] = useState(true);

    // Chat panel dùng chung cho cột 3 của IDE và cho tab Chat riêng

    const startResize = (side) => (event) => {
        event.preventDefault();
        const startX = event.clientX;
        const startWidth = side === "files" ? filesWidth : chatWidth;
        const target = event.currentTarget;
        target.setPointerCapture(event.pointerId);

        const onMove = (moveEvent) => {
            const delta = moveEvent.clientX - startX;
            const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
            if (side === "files") {
                setFilesWidth(clamp(startWidth + delta, 220, 600));
            } else {
                setChatWidth(clamp(startWidth - delta, 320, 640));
            }
        };
        const onUp = () => {
            target.removeEventListener("pointermove", onMove);
            target.removeEventListener("pointerup", onUp);
            target.removeEventListener("pointercancel", onUp);
        };
        target.addEventListener("pointermove", onMove);
        target.addEventListener("pointerup", onUp);
        target.addEventListener("pointercancel", onUp);
    };

    // ----------------------------------------------------------- conversations
    const [conversations, setConversations] = useState([]);
    const [convoFilter, setConvoFilter] = useState("ACTIVE");
    const [isConvoListOpen, setIsConvoListOpen] = useState(false);
    const [activeConversationId, setActiveConversationId] = useState(conversation?.id || null);
    // `messages` đã chuyển vào useAgentChat (nguồn state duy nhất cho 2 view).
    // Ở đây chỉ giữ tin nhắn cũ nạp từ BE để đưa vào hook.
    const [historyMessages, setHistoryMessages] = useState([]);
    const [creatingConvo, setCreatingConvo] = useState(false);

    // -------------------------------------------------------------- settings
    const [settings, setSettings] = useState(null);
    const [skills, setSkills] = useState([]);
    const [isToolsPopupOpen, setIsToolsPopupOpen] = useState(false);
    const [prompt, setPrompt] = useState("");
    const promptTextareaRef = useRef(null);
    // Lịch sử prompt kiểu terminal: ↑ lùi về prompt cũ, ↓ tiến tới và trả lại
    // bản nháp đang gõ. -1 = không duyệt lịch sử.
    const promptHistoryIndexRef = useRef(-1);
    const promptDraftRef = useRef("");
    const [expandedTool, setExpandedTool] = useState(null);
    const [canvasSidebarTab, setCanvasSidebarTab] = useState("workflows");
    const [workflows, setWorkflows] = useState([]);
    const [agents, setAgents] = useState([]);
    const [selectedWorkflowId, setSelectedWorkflowId] = useState(null);

    // ------------------------------------------------------------- preview
    const [previewFile, setPreviewFile] = useState(null);
    const [previewHtml, setPreviewHtml] = useState("");
    const [previewRaw, setPreviewRaw] = useState(false);
    const [previewLoading, setPreviewLoading] = useState(false);

    // ------------------------------------------------------ chat composer UI
    const [pickerQuery, setPickerQuery] = useState("");
    const [slashStart, setSlashStart] = useState(null);
    const pickerInputRef = useRef(null);

    // --------------------------------------------------------- changes diff
    const [changeFile, setChangeFile] = useState(null);
    const [changeContent, setChangeContent] = useState("");
    const [changeLoading, setChangeLoading] = useState(false);

    // --------------------------------------------------------------- canvas
    const [canvasFilter, setCanvasFilter] = useState("");
    const [canvasNodes, setCanvasNodes] = useState([]);
    const [canvasEdges, setCanvasEdges] = useState([]);
    const [canvasZoom, setCanvasZoom] = useState(1);
    const [canvasPan, setCanvasPan] = useState({ x: 0, y: 0 });
    const [canvasPanning, setCanvasPanning] = useState(false);
    const [canvasDragOver, setCanvasDragOver] = useState(false);
    const [selectedCanvasNodeKey, setSelectedCanvasNodeKey] = useState(null);
    // Nhiều node được chọn cùng lúc (Ctrl/Cmd + click) để xóa hàng loạt.
    const [selectedCanvasNodeKeys, setSelectedCanvasNodeKeys] = useState([]);
    const [draggingCanvasNodeKey, setDraggingCanvasNodeKey] = useState(null);
    const [canvasAddStepFor, setCanvasAddStepFor] = useState(null);
    // Đang kéo dây nối từ handle output của một node tới node khác.
    const [canvasConnecting, setCanvasConnecting] = useState(null);
    const [canvasConnectTargetKey, setCanvasConnectTargetKey] = useState(null);
    // Thả dây nối ra vùng trống: mở menu chọn agent tại đúng điểm thả.
    const [canvasFreeAdd, setCanvasFreeAdd] = useState(null);
    const [canvasRunStatus, setCanvasRunStatus] = useState("ready");
    const [canvasRunLog, setCanvasRunLog] = useState("");
    const [canvasTimestamp, setCanvasTimestamp] = useState(() =>
        new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    );
    const [isCanvasMessagesOpen, setIsCanvasMessagesOpen] = useState(false);
    const [isCanvasRailVisible, setIsCanvasRailVisible] = useState(true);
    const [isNewAgentOpen, setIsNewAgentOpen] = useState(false);
    const canvasGridRef = useRef(null);
    const canvasPanStartRef = useRef(null);
    const canvasNodeDragRef = useRef(null);
    const canvasConnectRef = useRef(null);
    // Auto-pan liên tục khi kéo node tới sát mép canvas (rAF).
    const canvasAutoPanRef = useRef({ raf: null, dx: 0, dy: 0 });
    // Giữ giá trị zoom/pan mới nhất cho wheel listener gắn một lần.
    const canvasViewRef = useRef({ zoom: canvasZoom, pan: canvasPan });
    canvasViewRef.current = { zoom: canvasZoom, pan: canvasPan };

    // Cuộn chuột trong vùng canvas để zoom, giữ điểm dưới con trỏ đứng yên.
    useEffect(() => {
        const grid = canvasGridRef.current;
        if (!grid) return undefined;
        const handleWheel = (event) => {
            if (event.target.closest?.(".wb-flow-add-menu")) return;
            if (!event.deltaY) return;
            event.preventDefault();
            const { zoom, pan } = canvasViewRef.current;
            const step = event.deltaY > 0 ? -0.1 : 0.1;
            const nextZoom = Math.min(
                1.6,
                Math.max(0.5, Number((zoom + step).toFixed(2))),
            );
            if (nextZoom === zoom) return;
            const rect = grid.getBoundingClientRect();
            const px = event.clientX - rect.left;
            const py = event.clientY - rect.top;
            const nextPan = {
                x: px - ((px - pan.x) / zoom) * nextZoom,
                y: py - ((py - pan.y) / zoom) * nextZoom,
            };
            canvasViewRef.current = { zoom: nextZoom, pan: nextPan };
            setCanvasPan(nextPan);
            setCanvasZoom(nextZoom);
        };
        grid.addEventListener("wheel", handleWheel, { passive: false });
        return () => grid.removeEventListener("wheel", handleWheel);
    }, [activeSubView]);

    const activeConversation =
        conversations.find((item) => item.id === activeConversationId) || null;
    // Ref tới handleCreateConversation để effect auto-open dùng được mà không
    // gặp lỗi "access before initialization" (hàm khai báo phía dưới).
    const createConversationRef = useRef(null);

    const tree = useMemo(() => buildFileTree(files), [files]);
    // Lọc cây một lần mỗi khi files/filter đổi, không lọc lại ở mỗi render.
    const filteredTree = useMemo(
        () => filterTree(tree, "", extensionFilter),
        [tree, extensionFilter],
    );
    const extensionOptions = useMemo(
        () => [
            { value: "all", label: "All types" },
            ...collectExtensions(files).map((ext) => ({ value: ext, label: `.${ext}` })),
        ],
        [files],
    );

    // File markdown có thêm 2 chế độ xem code / xem preview
    const isMarkdownFile =
        Boolean(activeFile) &&
        (activeFile.language === "markdown" ||
            /\.(md|markdown)$/i.test(activeFile.path || activeFile.name || ""));
    // PDF/Word/Excel/ảnh: render bằng viewer chứ không đưa vào text editor.
    const activeDocumentKind = activeFile
        ? documentKindOfPath(activeFile.path || activeFile.name || "")
        : null;
    const hasBinaryContent = Boolean(activeFile) && isBase64DataUrl(activeFile.content || "");
    const isDocumentFile = Boolean(activeDocumentKind) || hasBinaryContent;
    // Không so sánh chuỗi base64 vài chục MB mỗi lần render.
    const isDirty =
        activeFile && !isDocumentFile ? draft !== (activeFile.content ?? "") : false;
    // Ref để callback async biết file nào đang mở và có đang sửa dở không.
    const activeFileIdRef = useRef(null);
    const isDirtyRef = useRef(false);
    activeFileIdRef.current = activeFile?.id ?? null;
    isDirtyRef.current = isDirty;
    const languageLabel = activeFile
        ? LANGUAGE_LABEL[languageOfPath(activeFile.path)] || "Plain text"
        : "";

    // Highlight KHÔNG chặn lúc chuyển file / gõ phím:
    // - cache HTML theo (fileId + nội dung) để quay lại file đã mở là tức thì;
    // - khi highlight chưa sẵn sàng, ẩn lớp <pre> và cho textarea hiện text
    //   thường (native, rất nhanh); highlight chạy xong trên bản deferred rồi mới
    //   bật lại lớp màu.
    const deferredDraft = useDeferredValue(draft);
    const highlightCacheRef = useRef(new Map());
    const highlightCacheKey =
        activeFile && !isDocumentFile
            ? `${activeFile.id}:${draft.length}:${draft.slice(0, 48)}`
            : "";

    const highlightedCode = useMemo(() => {
        if (!activeFile || isDocumentFile) return "";
        const cache = highlightCacheRef.current;
        const cached = highlightCacheKey ? cache.get(highlightCacheKey) : undefined;
        if (cached !== undefined) return cached;
        // Bản deferred chưa đuổi kịp nội dung hiện tại: chưa tô màu.
        if (deferredDraft !== draft) return "";
        const language = languageOfPath(activeFile.path);
        const html =
            draft.length > MAX_HIGHLIGHT_CHARS
                ? highlightCode(draft, "plaintext")
                : highlightCode(draft, language);
        if (highlightCacheKey) {
            cache.set(highlightCacheKey, html);
            if (cache.size > 8) {
                cache.delete(cache.keys().next().value);
            }
        }
        return html;
    }, [activeFile, draft, deferredDraft, highlightCacheKey, isDocumentFile]);

    const highlightPending =
        Boolean(activeFile) &&
        !isDocumentFile &&
        !highlightedCode &&
        deferredDraft !== draft;
    const draftLineCount = useMemo(
        () => (isDocumentFile ? 0 : draft ? draft.split("\n").length : 1),
        [draft, isDocumentFile],
    );
    // Gutter dùng một text node thay vì N <span> — nhanh hơn nhiều với file dài.
    const gutterText = useMemo(() => {
        const parts = new Array(draftLineCount);
        for (let index = 0; index < draftLineCount; index += 1) {
            parts[index] = String(index + 1);
        }
        return parts.join("\n");
    }, [draftLineCount]);
    // Markdown preview chỉ tính khi đang ở chế độ preview.
    const markdownPreviewHtml = useMemo(() => {
        if (!isMarkdownFile || editorMode !== "preview") return "";
        return markdownToHtml(draft);
    }, [isMarkdownFile, editorMode, draft]);
    const draftSizeBytes = useMemo(() => {
        if (isDocumentFile) return activeFile?.sizeBytes ?? 0;
        return new Blob([draft]).size;
    }, [draft, isDocumentFile, activeFile]);

    // Đồng bộ scroll giữa textarea (có thật) và layer highlight + gutter
    const handleEditorScroll = (event) => {
        const source = event.target;
        if (preRef.current) {
            preRef.current.scrollTop = source.scrollTop;
            preRef.current.scrollLeft = source.scrollLeft;
        }
        if (gutterRef.current) {
            gutterRef.current.scrollTop = source.scrollTop;
        }
    };

    // ------------------------------------------------------------ load files
    const { loading: filesLoading, reload: reloadFiles } = useAsyncData(
        () => workbenchApi.listFiles(projectId),
        [projectId],
        {
            initialData: [],
            enabled: Boolean(projectId),
            onSuccess: (data) => setFiles(data || []),
            onError: (err) => {
                setFiles([]);
                showToast(err.message || "Unable to load workspace files.", "error");
            },
        },
    );

    // Ctrl+Shift+A: mở nhanh file picker (Add files or photos)
    useEffect(() => {
        const onKeyDown = (event) => {
            if (
                (event.ctrlKey || event.metaKey) &&
                event.shiftKey &&
                event.key.toLowerCase() === "a"
            ) {
                event.preventDefault();
                fileInputRef.current?.click();
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, []);

    // Workspace mới: mở sẵn các folder cấp 1 để nhìn thấy cấu trúc ngay.
    // Chỉ chạy khi danh sách file đổi (không reset thao tác mở/đóng của người dùng).
    useEffect(() => {
        setExpandedFolders(new Set(collectFolderPaths(tree).filter((path) => !path.includes("/"))));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [tree.length]);

    // ---------------------------------------------------- load conversations
    const { loading: conversationsLoading, reload: reloadConversations } = useAsyncData(
        () =>
            chatApi.listConversations({
                ownerId: sessionUser.id,
                status: convoFilter,
                projectId,
                size: 50,
            }),
        [projectId, sessionUser?.id, convoFilter],
        {
            enabled: Boolean(projectId && sessionUser?.id),
            onSuccess: (page) => setConversations(page?.items || []),
            onError: (err) => {
                setConversations([]);
                showToast(err.message || "Unable to load conversations.", "error");
            },
        },
    );

    // ------------------------------------------------ load real skill catalog
    // rag-service quét thư mục skills/ và trả về đúng các package đang có.
    const { loading: skillsLoading, reload: reloadSkills } = useAsyncData(
        () => workbenchApi.listSkills(projectId),
        [projectId],
        {
            initialData: [],
            enabled: Boolean(projectId),
            onSuccess: (data) => setSkills(data || []),
            onError: (err) => {
                setSkills([]);
                showToast(err.message || "Unable to load skills.", "error");
            },
        },
    );

    // --------------------------------------------------- conversation opening
    useEffect(() => {
        if (conversation?.id) {
            setActiveConversationId(conversation.id);
        } else {
            setActiveConversationId(null);
        }
    }, [conversation?.id]);

    // Vào tab Workbench: tự mở conversation gần nhất (hoặc tạo mới) để ô
    // prompt sẵn dùng, không cần bấm "New conversation" trước.
    const autoConvoRef = useRef(false);

    const openConversationById = useCallback(
        (item) => {
            if (!item?.id) return;
            setActiveConversationId(item.id);
            setPrompt("");
            promptHistoryIndexRef.current = -1;
            promptDraftRef.current = "";
            setPickedSkillPills([]);
            onOpenConversation?.({
                id: item.id,
                title: item.title,
                projectId,
                lastActivity: formatRelative(item.updatedAt),
            });
        },
        [onOpenConversation, projectId],
    );

    // Mở conversation cũ gần nhất nếu có
    const autoOpenConversation = useCallback(() => {
        const latest = conversations[0];
        if (latest) {
            openConversationById(latest);
            return true;
        }
        return false;
    }, [conversations, openConversationById]);

    // Ô prompt luôn dùng được: nếu chưa có conversation active thì mở/tạo ngay
    const ensureConversation = useCallback(async () => {
        if (activeConversationId) return activeConversationId;
        const latest = conversations[0];
        if (latest?.id) {
            openConversationById(latest);
            return latest.id;
        }
        const created = await createConversationRef.current?.();
        return created?.id || null;
    }, [activeConversationId, conversations, openConversationById]);

    // Mở conversation cũ gần nhất (hoặc tạo mới) ngay lần đầu vào tab Workbench.
    // Chỉ chạy 1 lần để không cần bấm "New conversation" mới nhập được prompt.
    useEffect(() => {
        if (autoConvoRef.current || activeConversationId || conversationsLoading) return;
        if (!projectId || !sessionUser?.id) return;
        if (!autoOpenConversation()) {
            autoConvoRef.current = true;
            createConversationRef.current?.();
        }
    }, [
        activeConversationId,
        autoOpenConversation,
        conversationsLoading,
        projectId,
        sessionUser?.id,
    ]);

    useAsyncData(
        () =>
            Promise.all([
                chatApi.getMessages(activeConversationId),
                workbenchApi.getSettings(projectId, activeConversationId),
            ]),
        [activeConversationId, projectId],
        {
            enabled: Boolean(activeConversationId),
            onSuccess: ([loadedMessages, loadedSettings]) => {
                setHistoryMessages(loadedMessages || []);
                setSettings(loadedSettings);
            },
            onError: (err) => {
                setHistoryMessages([]);
                setSettings(null);
                showToast(err.message || "Unable to open this conversation.", "error");
            },
        },
    );

    // ------------------------------------------------ agent chat (1 stream)
    // Hook sống duy nhất ở đây; Stream/Graph chỉ đọc state → đổi view không
    // mất dữ liệu và không gọi lại API.
    const handleAgentRunDone = useCallback(() => {
        reloadConversations?.();
    }, [reloadConversations]);

    const agent = useAgentChat({
        sessionId: activeConversationId,
        projectId,
        initialMessages: historyMessages,
        supportsReasoning: !settings?.hideThinking,
        onRunDone: handleAgentRunDone,
    });
    const { messages, isStreaming: agentStreaming, send: agentSend, stop: agentStop } =
        agent;
    const sending = agentStreaming;

    // Lịch sử prompt = các tin USER của conversation (đã gửi thật, cả cũ lẫn
    // vừa gửi). Ref để handler bàn phím luôn đọc danh sách mới nhất.
    const promptHistory = useMemo(
        () =>
            messages
                .filter((message) => message.role === "USER" && message.content)
                .map((message) => String(message.content)),
        [messages],
    );
    const promptHistoryRef = useRef(promptHistory);
    promptHistoryRef.current = promptHistory;

    // --------------------------------------------------- agent/workflow lists
    // Nạp từ API thật (/projects/{id}/agents, /workflows): agent picker trong
    // composer cần description + icon đầy đủ, không dùng Option rút gọn của
    // settings (chỉ có name/color). Danh sách này cũng dùng cho Canvas.
    const {
        loading: projectListsLoading,
        reload: reloadProjectLists,
    } = useAsyncData(
        () => Promise.all([workflowApi.list(projectId), agentApi.list(projectId)]),
        [projectId],
        {
            enabled: Boolean(projectId),
            onSuccess: ([loadedWorkflows, loadedAgents]) => {
                setWorkflows(loadedWorkflows || []);
                setAgents(loadedAgents || []);
            },
            onError: (err) =>
                showToast(err.message || "Unable to load workflows and agents.", "error"),
        },
    );

    // -------------------------------------------------------- file handlers
    const applyFileToEditor = (content) => {
        setActiveFile(content);
        setDraft(content.content ?? "");
        setEditorMode("code");
        setCursor({ line: 1, col: 1 });
        setOpenTabs((prev) =>
            prev.some((tab) => tab.id === content.id)
                ? prev
                : [
                      ...prev,
                      {
                          id: content.id,
                          name: content.name,
                          path: content.path,
                          language: content.language,
                      },
                  ],
        );
    };

    // File tài liệu cũ được lưu dạng text nên không preview được: cho upload lại
    // bản gốc, ghi đè đúng path để viewer render PDF/Word/Excel/PowerPoint.
    const handleReplaceDocument = async (picked, content) => {
        if (!projectId || !activeFile || !content) {
            showToast("Unable to read that file.", "error");
            return;
        }
        try {
            const updated = await workbenchApi.saveFile(projectId, activeFile.id, {
                content,
            });
            setFiles((prev) =>
                prev.map((item) =>
                    item.id === updated.id ? { ...item, ...updated } : item,
                ),
            );
            fileCache.put(updated);
            applyFileToEditor(updated);
            showToast(`${picked?.name || updated.name} uploaded.`, "success");
        } catch (err) {
            showToast(err.message || "Unable to replace the file.", "error");
        }
    };

    // Prefetch khi rê chuột lên file trong cây: nội dung sẵn trong cache nên
    // cú click mở file gần như tức thì.
    const prefetchFile = useCallback(
        (node) => {
            if (!projectId || !node?.id) return;
            // Không prefetch PDF/tài liệu: nội dung base64 vài MB, chỉ tải khi mở.
            if (isBinaryExtension(node.path || node.name || "")) return;
            if (fileCache.has(node.id) || prefetchingRef.current.has(node.id)) {
                return;
            }
            prefetchingRef.current.add(node.id);
            workbenchApi
                .getFile(projectId, node.id)
                .then((content) => {
                    fileCache.put(content);
                })
                .catch(() => {})
                .finally(() => {
                    prefetchingRef.current.delete(node.id);
                });
        },
        [projectId],
    );

    const loadFileIntoEditor = async (node, { force = false } = {}) => {
        if (!projectId || !node?.id) return;
        const cached = fileCache.get(node.id);
        if (!force && cached) {
            // Có cache: mở ngay lập tức (kể cả timestamp lệch), rồi làm mới
            // ngầm nếu bản trên server khác — chuyển file không phải chờ API.
            openFileRequestRef.current += 1;
            setOpeningFileId(null);
            applyFileToEditor(cached);
            const stale =
                Boolean(node.updatedAt) &&
                Boolean(cached.updatedAt) &&
                String(node.updatedAt) !== String(cached.updatedAt);
            const lastCheck = staleCheckRef.current.get(node.id) || 0;
            if (stale && Date.now() - lastCheck > 15000) {
                staleCheckRef.current.set(node.id, Date.now());
                workbenchApi
                    .getFile(projectId, node.id)
                    .then((fresh) => {
                        fileCache.put(fresh);
                        if (
                            activeFileIdRef.current === fresh.id &&
                            !isDirtyRef.current
                        ) {
                            setActiveFile(fresh);
                            setDraft(fresh.content ?? "");
                        }
                    })
                    .catch(() => {});
            }
            return;
        }
        const requestId = openFileRequestRef.current + 1;
        openFileRequestRef.current = requestId;
        setOpeningFileId(node.id);
        try {
            const content = await workbenchApi.getFile(projectId, node.id);
            if (requestId !== openFileRequestRef.current) return;
            fileCache.put(content);
            applyFileToEditor(content);
        } catch (err) {
            if (requestId === openFileRequestRef.current) {
                showToast(err.message || "Unable to open the file.", "error");
            }
        } finally {
            if (requestId === openFileRequestRef.current) setOpeningFileId(null);
        }
    };

    const handleOpenFile = async (node) => {
        if (!projectId || !node?.id) return;
        if (isDirty && activeFile && !window.confirm("Discard unsaved changes?")) return;
        await loadFileIntoEditor(node);
    };

    // ------------------------------------------------- file search palette
    // Danh sách file thật của workspace (workbenchApi.listFiles), lọc theo tên
    // hoặc path. Mở bằng ô search trong cột Files, icon search ở tab bar, Ctrl/Cmd+P.
    const paletteFiles = useMemo(() => {
        const keyword = filePaletteQuery.trim().toLowerCase();
        const sorted = [...files].sort((first, second) =>
            String(first.path || first.name || "").localeCompare(
                String(second.path || second.name || ""),
            ),
        );
        if (!keyword) return sorted;
        return sorted.filter((file) => {
            const name = String(file.name || "").toLowerCase();
            const path = String(file.path || "").toLowerCase();
            return name.includes(keyword) || path.includes(keyword);
        });
    }, [files, filePaletteQuery]);

    const closeFilePalette = useCallback(() => {
        setIsFilePaletteOpen(false);
    }, []);

    const openFilePalette = useCallback(() => {
        setFilePaletteQuery("");
        setFilePaletteIndex(0);
        setIsFilePaletteOpen(true);
        reloadFiles?.();
    }, [reloadFiles]);

    const handleFilePaletteSelect = (file) => {
        if (!file) return;
        closeFilePalette();
        handleOpenFile(file);
    };

    const handleFilePaletteKeyDown = (event) => {
        if (event.key === "ArrowDown") {
            event.preventDefault();
            setFilePaletteIndex((prev) =>
                paletteFiles.length ? (prev + 1) % paletteFiles.length : 0,
            );
            return;
        }
        if (event.key === "ArrowUp") {
            event.preventDefault();
            setFilePaletteIndex((prev) =>
                paletteFiles.length
                    ? (prev - 1 + paletteFiles.length) % paletteFiles.length
                    : 0,
            );
            return;
        }
        if (event.key === "Enter") {
            event.preventDefault();
            handleFilePaletteSelect(paletteFiles[filePaletteIndex]);
        }
    };

    useFocusTrap({
        containerRef: filePaletteRef,
        active: isFilePaletteOpen,
        onEscape: closeFilePalette,
        initialFocusRef: filePaletteInputRef,
    });

    useEffect(() => {
        if (!isFilePaletteOpen) return undefined;
        setFilePaletteIndex(0);
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            document.body.style.overflow = previousOverflow;
        };
    }, [isFilePaletteOpen]);

    useEffect(() => {
        if (!isFilePaletteOpen) return;
        filePaletteRef.current
            ?.querySelector(`[data-palette-index="${filePaletteIndex}"]`)
            ?.scrollIntoView({ block: "nearest" });
    }, [filePaletteIndex, isFilePaletteOpen, filePaletteQuery]);

    useEffect(() => {
        const onKeyDown = (event) => {
            if (
                (event.ctrlKey || event.metaKey) &&
                !event.shiftKey &&
                event.key.toLowerCase() === "p"
            ) {
                event.preventDefault();
                openFilePalette();
            }
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [openFilePalette]);

    // Đóng tab: nếu là tab đang mở thì chuyển sang tab bên cạnh
    const handleCloseTab = async (tab) => {
        const isActive = activeFile?.id === tab.id;
        if (isActive && isDirty && !window.confirm("Discard unsaved changes?")) return;

        const nextTabs = openTabs.filter((item) => item.id !== tab.id);
        setOpenTabs(nextTabs);
        if (!isActive) return;

        const neighbour = nextTabs[nextTabs.length - 1] || null;
        if (neighbour) {
            await loadFileIntoEditor(neighbour);
        } else {
            setActiveFile(null);
            setDraft("");
            setCursor({ line: 1, col: 1 });
        }
    };

    const handleReloadFile = async () => {
        if (!activeFile) return;
        if (isDirty && !window.confirm("Discard unsaved changes?")) return;
        await loadFileIntoEditor(activeFile, { force: true });
    };

    // File text -> Blob thường; file nhị phân (data URL) -> Blob đúng MIME.
    const blobFromContent = async (content) => {
        if (isBase64DataUrl(content)) {
            return dataUrlToBlob(content);
        }
        return new Blob([content ?? ""], { type: "text/plain;charset=utf-8" });
    };

    const handleDownloadFile = async () => {
        if (!activeFile) return;
        const blob = await blobFromContent(draft);
        downloadBlob(blob, activeFile.name || "file");
    };

    // Ghim file đang mở vào khung chat (nút @)
    const handleAttachToChat = () => {
        if (!activeFile) return;
        setChatAttachments((prev) =>
            prev.some((item) => item.id === activeFile.id)
                ? prev
                : [
                      ...prev,
                      {
                          id: activeFile.id,
                          name: activeFile.name,
                          path: activeFile.path,
                      },
                  ],
        );
    };

    const handleRemoveAttachment = (fileId) =>
        setChatAttachments((prev) => prev.filter((item) => item.id !== fileId));

    // Vị trí con trỏ cho status bar (Ln, Col)
    const updateCursor = (el) => {
        if (!el) return;
        const pos = el.selectionStart ?? 0;
        const before = String(el.value || "").slice(0, pos);
        const lastBreak = before.lastIndexOf("\n");
        setCursor({ line: before.split("\n").length, col: pos - lastBreak });
    };

    // Mở file từ view khác (Galaxy / Changes): quay về IDE rồi load nội dung
    const handleOpenFileFromView = async (file) => {
        if (!file?.id) return;
        onSubViewChange?.("ide");
        await handleOpenFile(file);
    };

    // Workspace mặc định: chỉ có .gitignore → mở sẵn để người dùng thấy ngay
    // (effect phải đặt sau khai báo handleOpenFile để tránh TDZ)
    const autoOpenedRef = useRef(false);
    const handleOpenFileRef = useRef(handleOpenFile);
    handleOpenFileRef.current = handleOpenFile;

    useEffect(() => {
        if (autoOpenedRef.current || filesLoading) return;
        if (files.length === 1 && files[0].path === ".gitignore" && !activeFile) {
            autoOpenedRef.current = true;
            handleOpenFileRef.current(files[0]);
        }
    }, [files, filesLoading, activeFile]);

    // ------------------------------------------------------------- preview
    const handlePreviewFile = async (file) => {
        if (!projectId || !file?.id) return;
        try {
            setPreviewLoading(true);
            const content = await workbenchApi.getFile(projectId, file.id);
            setPreviewFile(content);
            setPreviewHtml(markdownToHtml(content.content ?? ""));
        } catch (err) {
            showToast(err.message || "Unable to open the file.", "error");
        } finally {
            setPreviewLoading(false);
        }
    };

    // Nút "Run App" của khung preview: mở file markdown đầu tiên để render
    const handleRunPreview = () => {
        if (markdownFiles.length) {
            handlePreviewFile(previewFile || markdownFiles[0]);
            return;
        }
        showToast("No previewable file in this workspace yet.", "info");
    };

    const handleSaveFile = async () => {
        if (!projectId || !activeFile) return;
        try {
            setSavingFile(true);
            const saved = await workbenchApi.saveFile(projectId, activeFile.id, { content: draft });
            fileCache.put(saved);
            setActiveFile(saved);
            setDraft(saved.content ?? "");
            setFiles((prev) =>
                prev.map((file) =>
                    file.id === saved.id
                        ? {
                          ...file,
                          lineCount: saved.lineCount,
                          sizeBytes: saved.sizeBytes,
                          updatedAt: saved.updatedAt,
                          editedByUser: true,
                      }
                        : file,
                ),
            );
            showToast("File saved.", "success");
        } catch (err) {
            showToast(err.message || "Unable to save the file.", "error");
        } finally {
            setSavingFile(false);
        }
    };

    const deleteFileNode = async (node) => {
        if (!projectId || !node?.id) return false;
        try {
            await workbenchApi.deleteFile(projectId, node.id);
            fileCache.remove(node.id);
            setFiles((prev) => prev.filter((file) => file.id !== node.id));
            const nextTabs = openTabs.filter((tab) => tab.id !== node.id);
            setOpenTabs(nextTabs);
            if (activeFile?.id === node.id) {
                const neighbour = nextTabs[nextTabs.length - 1] || null;
                if (neighbour) {
                    loadFileIntoEditor(neighbour);
                } else {
                    setActiveFile(null);
                    setDraft("");
                }
            }
            setChatAttachments((prev) => prev.filter((item) => item.id !== node.id));
            return true;
        } catch (err) {
            showToast(err.message || "Unable to delete the file.", "error");
            return false;
        }
    };

    const handleDeleteFile = async () => {
        if (!activeFile) return;
        const deleted = await deleteFileNode(activeFile);
        if (deleted) showToast("File deleted.", "success");
    };

    // ------------------------------------------- file/folder quick actions
    const closeFileActions = useCallback(() => {
        setFileActionMenu(null);
        setRenamingNode(false);
        setRenamePath("");
    }, []);

    const openFileActions = (node, event) => {
        if (!node) return;
        if (fileActionMenu?.node?.path === node.path && fileActionMenu?.node?.kind === node.kind) {
            closeFileActions();
            return;
        }
        const rect = event?.currentTarget?.getBoundingClientRect();
        const menuWidth = 196;
        const padding = 8;
        // Giữ menu nằm gọn trong cột Files, cách viền phải (thanh resize) 8px.
        const paneRect = event?.currentTarget
            ?.closest?.(".wb-column-files-pane")
            ?.getBoundingClientRect();
        const boundsLeft = (paneRect?.left ?? 0) + padding;
        const boundsRight = (paneRect?.right ?? window.innerWidth) - padding;
        const left = rect
            ? Math.max(
                  boundsLeft,
                  Math.min(rect.right - menuWidth, boundsRight - menuWidth),
              )
            : boundsLeft;
        const anchorTop = rect ? rect.top : padding;
        const anchorBottom = rect ? rect.bottom : padding;
        // Mặc định mở xuống dưới, sát nút; useLayoutEffect sẽ lật lên trên nếu
        // không đủ chỗ (dựa trên chiều cao thật của menu).
        setFileActionMenu({
            node,
            left,
            top: anchorBottom + 6,
            anchorTop,
            anchorBottom,
        });
        setRenamingNode(false);
        setRenamePath(node.path);
    };

    // Đo chiều cao thật của menu: chỉ lật lên trên khi bên dưới không đủ chỗ,
    // và khi lật thì vẫn nằm sát mép trên của nút "..." (cách 6px).
    useLayoutEffect(() => {
        if (!fileActionMenu) return;
        const menuEl = fileActionMenuRef.current;
        if (!menuEl) return;
        const padding = 8;
        const gap = 6;
        const { anchorTop, anchorBottom, top } = fileActionMenu;
        const naturalHeight = Math.min(menuEl.scrollHeight, 430);
        const spaceBelow = window.innerHeight - anchorBottom - gap - padding;
        const spaceAbove = anchorTop - gap - padding;
        let nextTop = anchorBottom + gap;
        let nextMaxHeight;
        if (naturalHeight > spaceBelow) {
            if (spaceAbove >= naturalHeight) {
                nextTop = Math.max(padding, anchorTop - naturalHeight - gap);
                nextMaxHeight = spaceAbove;
            } else {
                nextMaxHeight = Math.max(140, spaceBelow);
            }
        }
        if (nextTop === top && nextMaxHeight === fileActionMenu.maxHeight) return;
        setFileActionMenu((prev) =>
            prev ? { ...prev, top: nextTop, maxHeight: nextMaxHeight } : prev,
        );
    }, [fileActionMenu, renamingNode]);

    // Đóng menu khi bấm ra ngoài, Esc, cuộn hoặc đổi kích thước cửa sổ.
    useEffect(() => {
        if (!fileActionMenu) return undefined;
        const handlePointerDown = (event) => {
            if (fileActionMenuRef.current?.contains(event.target)) return;
            if (event.target.closest?.(".wb-tree-more")) return;
            closeFileActions();
        };
        const handleKeyDown = (event) => {
            if (event.key === "Escape") closeFileActions();
        };
        const handleViewportChange = () => closeFileActions();
        document.addEventListener("mousedown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);
        window.addEventListener("resize", handleViewportChange);
        window.addEventListener("scroll", handleViewportChange, true);
        return () => {
            document.removeEventListener("mousedown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);
            window.removeEventListener("resize", handleViewportChange);
            window.removeEventListener("scroll", handleViewportChange, true);
        };
    }, [fileActionMenu, closeFileActions]);

    const filesInFolder = (folderPath) =>
        files.filter(
            (file) => file.path === folderPath || file.path.startsWith(`${folderPath}/`),
        );

    const uniqueCopyPath = (path) => {
        const slash = path.lastIndexOf("/");
        const dot = path.lastIndexOf(".");
        const hasExtension = dot > slash;
        const base = hasExtension ? path.slice(0, dot) : path;
        const extension = hasExtension ? path.slice(dot) : "";
        const existing = new Set(files.map((file) => file.path));
        let candidate = `${base}.copy${extension}`;
        let counter = 2;
        while (existing.has(candidate)) {
            candidate = `${base}.copy-${counter}${extension}`;
            counter += 1;
        }
        return candidate;
    };

    const uniqueFolderPath = (path) => {
        const existing = new Set(files.map((file) => file.path));
        let candidate = `${path}-copy`;
        let counter = 2;
        while ([...existing].some((filePath) => filePath.startsWith(`${candidate}/`))) {
            candidate = `${path}-copy-${counter}`;
            counter += 1;
        }
        return candidate;
    };

    const attachNodeToChat = (node) => {
        if (!node?.id) return;
        setChatAttachments((prev) =>
            prev.some((item) => item.id === node.id)
                ? prev
                : [...prev, { id: node.id, name: node.name, path: node.path }],
        );
        showToast(`${node.name} attached to chat.`, "success");
    };

    const downloadFileNode = async (node) => {
        if (!projectId || !node?.id) return;
        try {
            const data = await workbenchApi.getFile(projectId, node.id);
            const blob = await blobFromContent(data?.content ?? "");
            downloadBlob(blob, node.name || "file");
            showToast("File downloaded.", "success");
        } catch (err) {
            showToast(err.message || "Unable to download the file.", "error");
        }
    };

    const duplicateFileNode = async (node) => {
        if (!projectId || !node?.id) return;
        setFileActionBusy(true);
        try {
            const data = await workbenchApi.getFile(projectId, node.id);
            const created = await workbenchApi.createFile(projectId, {
                path: uniqueCopyPath(node.path),
                content: data?.content ?? "",
            });
            setFiles((prev) => [...prev.filter((file) => file.id !== created.id), created]);
            showToast("File duplicated.", "success");
            closeFileActions();
        } catch (err) {
            showToast(err.message || "Unable to duplicate the file.", "error");
        } finally {
            setFileActionBusy(false);
        }
    };

    const renameNode = async (node) => {
        if (!projectId || !node?.id) return;
        const nextPath = renamePath.trim().replace(/^\/+/, "");
        if (!nextPath || nextPath === node.path) {
            setRenamingNode(false);
            return;
        }
        if (files.some((file) => file.path === nextPath && file.id !== node.id)) {
            showToast("A file with that path already exists.", "info");
            return;
        }
        setFileActionBusy(true);
        try {
            const saved = await workbenchApi.saveFile(projectId, node.id, {
                path: nextPath,
            });
            setFiles((prev) =>
                prev.map((file) => (file.id === node.id ? saved : file)),
            );
            setOpenTabs((prev) => prev.map((tab) => (tab.id === node.id ? saved : tab)));
            if (activeFile?.id === node.id) setActiveFile(saved);
            showToast("File renamed.", "success");
            closeFileActions();
        } catch (err) {
            showToast(err.message || "Unable to rename the file.", "error");
        } finally {
            setFileActionBusy(false);
        }
    };

    const handleDeleteNode = async (node) => {
        if (node.kind === "folder") {
            const children = filesInFolder(node.path);
            if (!children.length) {
                showToast("This folder has no files.", "info");
                return;
            }
            if (
                !window.confirm(
                    `Delete folder "${node.name}" and its ${children.length} file${
                        children.length === 1 ? "" : "s"
                    }?`,
                )
            ) {
                return;
            }
            setFileActionBusy(true);
            try {
                for (const file of children) {
                    await deleteFileNode(file);
                }
                showToast("Folder deleted.", "success");
                closeFileActions();
            } finally {
                setFileActionBusy(false);
            }
            return;
        }
        if (!window.confirm(`Delete "${node.name}"?`)) return;
        setFileActionBusy(true);
        const deleted = await deleteFileNode(node);
        setFileActionBusy(false);
        if (deleted) {
            showToast("File deleted.", "success");
            closeFileActions();
        }
    };

    const handleNewFileInFolder = (node) => {
        setNewFilePath(`${node.path}/`);
        setExpandedFolders((prev) => new Set(prev).add(node.path));
        setIsCreateFileOpen(true);
        closeFileActions();
    };

    const handleNewFolderInFolder = async (node) => {
        const rawName = window.prompt("New folder name", "new-folder");
        const name = String(rawName || "")
            .trim()
            .replace(/^\/+|\/+$/g, "");
        if (!name) return;
        if (!projectId) return;
        setFileActionBusy(true);
        try {
            const created = await workbenchApi.createFile(projectId, {
                path: `${node.path}/${name}/.gitkeep`,
                content: "",
            });
            setFiles((prev) => [...prev.filter((file) => file.id !== created.id), created]);
            setExpandedFolders((prev) => new Set(prev).add(`${node.path}/${name}`));
            showToast("Folder created.", "success");
            closeFileActions();
        } catch (err) {
            showToast(err.message || "Unable to create the folder.", "error");
        } finally {
            setFileActionBusy(false);
        }
    };

    const downloadFolderNode = async (node) => {
        if (!projectId) return;
        const children = filesInFolder(node.path);
        if (!children.length) {
            showToast("This folder has no files.", "info");
            return;
        }
        setFileActionBusy(true);
        try {
            const zip = new JSZip();
            for (const file of children) {
                const data = await workbenchApi.getFile(projectId, file.id);
                const relativePath = file.path.startsWith(`${node.path}/`)
                    ? file.path.slice(node.path.length + 1)
                    : file.name;
                const content = data?.content ?? "";
                zip.file(
                    relativePath,
                    isBase64DataUrl(content) ? await dataUrlToBlob(content) : content,
                );
            }
            const blob = await zip.generateAsync({ type: "blob" });
            downloadBlob(blob, `${node.name || "folder"}.zip`);
            showToast("Folder downloaded.", "success");
            closeFileActions();
        } catch (err) {
            showToast(err.message || "Unable to download the folder.", "error");
        } finally {
            setFileActionBusy(false);
        }
    };

    const duplicateFolderNode = async (node) => {
        if (!projectId) return;
        const children = filesInFolder(node.path);
        if (!children.length) {
            showToast("This folder has no files.", "info");
            return;
        }
        setFileActionBusy(true);
        try {
            const targetRoot = uniqueFolderPath(node.path);
            const createdFiles = [];
            for (const file of children) {
                const data = await workbenchApi.getFile(projectId, file.id);
                const relativePath = file.path.startsWith(`${node.path}/`)
                    ? file.path.slice(node.path.length)
                    : `/${file.name}`;
                const created = await workbenchApi.createFile(projectId, {
                    path: `${targetRoot}${relativePath}`,
                    content: data?.content ?? "",
                });
                createdFiles.push(created);
            }
            setFiles((prev) => [...prev, ...createdFiles]);
            setExpandedFolders((prev) => new Set(prev).add(targetRoot));
            showToast("Folder duplicated.", "success");
            closeFileActions();
        } catch (err) {
            showToast(err.message || "Unable to duplicate the folder.", "error");
        } finally {
            setFileActionBusy(false);
        }
    };

    const copyNodePath = async (node) => {
        try {
            await navigator.clipboard.writeText(node.path);
            showToast("Path copied.", "success");
        } catch {
            showToast("Unable to copy the path.", "error");
        }
    };

    const handleCreateFile = async () => {
        if (!projectId) return;
        const path = newFilePath.trim();
        if (!path) {
            showToast("Enter a file path first.", "info");
            return;
        }
        try {
            setCreatingFile(true);
            const created = await workbenchApi.createFile(projectId, {
                path,
                content: "",
            });
            setFiles((prev) => [...prev.filter((file) => file.id !== created.id), created]);
            setIsCreateFileOpen(false);
            setNewFilePath("");
            showToast("File created.", "success");
        } catch (err) {
            showToast(err.message || "Unable to create the file.", "error");
        } finally {
            setCreatingFile(false);
        }
    };

    // Cây mở rộng tới folder chứa file vừa tạo/upload để người dùng thấy ngay.
    const revealPath = (path) => {
        const segments = path.split("/");
        const folders = segments
            .slice(0, -1)
            .map((_, index) => segments.slice(0, index + 1).join("/"));
        setExpandedFolders((prev) => new Set([...prev, ...folders]));
    };

    const handleUploadFiles = async (event) => {
        const input = event.target;
        const picked = Array.from(input.files || []);
        input.value = "";
        if (!projectId || !picked.length) return;
        const accepted = picked.filter((file) => {
            if (file.size <= MAX_UPLOAD_BYTES) return true;
            showToast(`${file.name} is larger than 25 MB and was skipped.`, "info");
            return false;
        });
        if (!accepted.length) return;

        try {
            const payload = await Promise.all(
                accepted.map(
                    (file) =>
                        new Promise((resolve) => {
                            const reader = new FileReader();
                            const path = file.webkitRelativePath || file.name;
                            reader.onload = () =>
                                resolve({
                                    path,
                                    content: String(reader.result ?? ""),
                                });
                            reader.onerror = () => resolve({ path, content: "" });
                            // PDF/Word/Excel/ảnh là nhị phân: gửi dạng data URL
                            // base64 để backend lưu nguyên vẹn và IDE render.
                            if (isBinaryExtension(path)) {
                                reader.readAsDataURL(file);
                            } else {
                                reader.readAsText(file);
                            }
                        }),
                ),
            );
            const saved = await workbenchApi.sync(projectId, payload);
            setFiles((prev) => {
                const byPath = new Map(prev.map((file) => [file.path, file]));
                saved.forEach((file) => byPath.set(file.path, file));
                return [...byPath.values()];
            });
            saved.forEach((file) => revealPath(file.path));
            showToast(`Uploaded ${saved.length} file(s).`, "success");
        } catch (err) {
            showToast(err.message || "Unable to upload files.", "error");
        }
    };

    const handleSyncToFolder = async () => {
        if (!projectId) return;
        const picker = folderInputRef.current;
        if (!picker) return;
        picker.value = "";
        picker.click();
    };

    const handleToggleFolder = (path) => {
        setExpandedFolders((prev) => {
            const next = new Set(prev);
            if (next.has(path)) next.delete(path);
            else next.add(path);
            return next;
        });
    };

    // Prop ổn định cho WorkbenchFileTree (đã memo): gõ trong editor hay chat
    // không làm cây file render lại.
    const treeHandlersRef = useRef({});
    treeHandlersRef.current = {
        openFile: handleOpenFile,
        toggleFolder: handleToggleFolder,
        openActions: openFileActions,
        prefetchFile,
    };
    const treeHandlers = useMemo(
        () => ({
            onOpenFile: (node) => treeHandlersRef.current.openFile(node),
            onToggleFolder: (path) => treeHandlersRef.current.toggleFolder(path),
            onMore: (node, event) => treeHandlersRef.current.openActions(node, event),
            onPrefetchFile: (node) => treeHandlersRef.current.prefetchFile(node),
        }),
        [],
    );

    const handleExpandAll = () => {
        const all = collectFolderPaths(tree);
        setExpandedFolders(new Set(all).size >= expandedFolders.size ? new Set() : new Set(all));
    };

    const handleDownloadWorkspace = async () => {
        if (!projectId) return;
        try {
            const filename = `${project?.name || "workspace"}.md`;
            const blob = await workbenchApi.downloadWorkspace(projectId, filename);
            downloadBlob(blob, filename);
            showToast("Workspace downloaded.", "success");
        } catch (err) {
            showToast(err.message || "Unable to download the workspace.", "error");
        }
    };

    // ------------------------------------------------------ convo handlers
    const handleSelectConversation = (item) => {
        openConversationById(item);
        setIsConvoListOpen(false);
    };

    const handleCreateConversation = async () => {
        if (!projectId || !sessionUser?.id) {
            showToast("Open a project first to start a conversation.", "info");
            return null;
        }
        try {
            setCreatingConvo(true);
            const created = await chatApi.createSession({
                projectId,
                title: "New conversation",
            });
            setConversations((prev) => [created, ...prev]);
            setActiveConversationId(created.id);
            setHistoryMessages([]);
            setPrompt("");
            promptHistoryIndexRef.current = -1;
            promptDraftRef.current = "";
            setPickedSkillPills([]);
            setIsConvoListOpen(false);
            onOpenConversation?.({
                id: created.id,
                title: created.title,
                projectId,
                lastActivity: "just now",
            });
            showToast("Conversation created.", "success");
            return created;
        } catch (err) {
            showToast(err.message || "Unable to create a conversation.", "error");
            return null;
        } finally {
            setCreatingConvo(false);
        }
    };

    // Cho các effect/handler phía trên gọi được hàm tạo conversation
    createConversationRef.current = handleCreateConversation;

    // Gợi ý trong khung chào: tạo conversation nếu chưa có rồi gửi luôn câu hỏi
    const handleSuggestionPick = async (text) => {
        const conversationId = activeConversationId || (await ensureConversation());
        if (!conversationId) return;
        await handleSendPrompt(text, conversationId);
    };

    // --------------------------------------------------- settings handlers
    const patchSettings = async (changes, successMessage) => {
        if (!projectId || !activeConversationId) {
            showToast("Open a conversation first to change these settings.", "info");
            return;
        }
        try {
            const saved = await workbenchApi.updateSettings(
                projectId,
                activeConversationId,
                changes,
            );
            setSettings(saved);
            setConversations((prev) =>
                prev.map((item) =>
                    item.id === activeConversationId
                        ? { ...item, model: saved.model || item.model }
                        : item,
                ),
            );
            if (successMessage) showToast(successMessage, "success");
        } catch (err) {
            showToast(err.message || "Unable to update settings.", "error");
        }
    };

    // Gửi prompt: đảm bảo có conversation, rồi đẩy vào agent stream (một kết nối).
    const handleSendPrompt = async (overrideText, overrideConversationId) => {
        const text = String(overrideText ?? prompt).trim();
        if (!text) {
            showToast("Type a message first.", "info");
            return;
        }
        // File ghim bằng nút @ → gửi kèm danh sách đường dẫn làm ngữ cảnh
        const context =
            chatAttachments.length > 0
                ? `${chatAttachments.map((item) => `@${item.path}`).join(" ")}\n\n`
                : "";
        const content = `${context}${text}`;
        // Chưa có conversation (vừa mở tab Workbench) → tự tạo rồi gửi luôn
        const conversationId =
            overrideConversationId || activeConversationId || (await ensureConversation());
        if (!conversationId) {
            showToast("Start a conversation and type a message first.", "info");
            return;
        }
        setPrompt("");
        promptHistoryIndexRef.current = -1;
        promptDraftRef.current = "";
        setPickedSkillPills([]);
        if (!overrideText) setChatAttachments([]);
        closePicker();
        setSettings((prev) => (prev ? { ...prev } : prev));
        const skillIds = pickedSkillIdList;
        await agentSend(content, {
            sessionId: conversationId,
            skillIds,
            skillMode: skillIds.length ? "Manual" : "Auto",
            provider: settings?.provider || null,
            model: settings?.model || null,
        });
    };

    const handleStopPrompt = () => agentStop();

    // Nạp lại tin nhắn cũ (chỉ lịch sử; không đụng tới stream đang chạy)
    const reloadHistory = () => {
        if (!activeConversationId) return;
        chatApi
            .getMessages(activeConversationId)
            .then((loaded) => setHistoryMessages(loaded || []))
            .catch((err) => showToast(err.message || "Unable to reload messages.", "error"));
    };

    // Nạp lại models/skills/agents từ BE cho conversation đang mở
    const handleReloadSettings = async () => {
        if (!projectId) return;
        try {
            const fresh = await workbenchApi.getSettings(
                projectId,
                activeConversationId || undefined,
            );
            setSettings(fresh);
            reloadSkills?.();
            reloadProjectLists?.();
            showToast("Models, skills, agents & workflows reloaded.", "success");
        } catch (err) {
            showToast(err.message || "Unable to reload settings.", "error");
        }
    };

    const handleDownloadLocalTranscript = () => {
        const content = buildTranscriptMarkdown({
            projectName: project?.name,
            title: activeConversation?.title,
            messages,
        });
        downloadTextFile("transcript.md", content);
        showToast("Transcript downloaded.", "success");
    };

    // ----------------------------------------------------- composer picker
    const openPicker = (kind) => {
        setPickerQuery("");
        setSlashStart(null);
        setIsToolsPopupOpen(false);
        setExpandedTool((prev) => (prev === kind ? null : kind));
        // Mở picker mà danh sách đang trống (BE vừa khởi động hoặc lần load đầu
        // lỗi) thì nạp lại ngay.
        if (kind === "skill" && !skills.length && !skillsLoading) {
            reloadSkills?.();
        }
        if (kind === "agent" && !agents.length && !projectListsLoading) {
            reloadProjectLists?.();
        }
        if (kind === "workflow" && !workflows.length && !projectListsLoading) {
            reloadProjectLists?.();
        }
    };

    const agentPickerItems = useMemo(
        () => [
            {
                value: "__none__",
                label: "No agent",
                color: "#64748B",
                iconKey: "bot",
                description: "Use the default assistant: no project agent is attached to this turn.",
                example: "default behaviour",
                badge: "mode",
                kind: "agent",
            },
            ...agents.map((agent) => ({
                value: agent.id,
                label: agent.name,
                color: agent.color,
                iconKey: agent.iconKey,
                description:
                    shortText(agent.description) || "No description for this agent yet.",
                example: `${agent.permissions || "Scoped edits"} · ${
                    agent.type === "BUILT_IN" ? "built-in template" : "custom agent"
                }`,
                badge: agent.type === "BUILT_IN" ? "built-in" : "custom",
                kind: "agent",
            })),
        ],
        [agents],
    );

    const pickedSkillIdList = useMemo(() => {
        // Pill đã chọn trong picker + token "/id" còn gõ tay trong prompt.
        const merged = [...pickedSkillPills];
        pickedSkillIds(prompt, skills).forEach((id) => {
            if (!merged.includes(id)) merged.push(id);
        });
        return merged;
    }, [pickedSkillPills, prompt, skills]);
    const selectedSkill = useMemo(() => {
        if (!pickedSkillIdList.length) return "Auto";
        const names = pickedSkillIdList.map(
            (id) => skills.find((skill) => skill.id === id)?.name || id,
        );
        return names.length > 1 ? `${names[0]} +${names.length - 1}` : names[0];
    }, [pickedSkillIdList, skills]);

    const skillPickerItems = useMemo(
        () => [
            {
                value: "__auto__",
                label: "Auto",
                color: "#8B5CF6",
                iconKey: "sparkles",
                description: `Agent tự chọn skill phù hợp từ ${skills.length} package trong skills/.`,
                example: "skills/*/SKILL.md",
                kind: "skill",
            },
            ...skills.map((skill) => ({
                value: skill.id,
                label: skill.name,
                color: "#8B5CF6",
                iconKey: "sparkles",
                description: shortText(skill.description) || "No description in SKILL.md.",
                example: `${skill.path} · ${skill.fileCount} file${skill.fileCount === 1 ? "" : "s"}`,
                kind: "skill",
            })),
        ],
        [skills],
    );

    const workflowPickerItems = useMemo(
        () => [
            {
                value: "__none__",
                label: "No workflow",
                color: "#64748B",
                iconKey: "layers",
                description: "Run a single turn without a workflow attached.",
                example: "default behaviour",
                badge: "mode",
                kind: "workflow",
            },
            ...workflows.map((workflow) => ({
                value: workflow.id,
                label: workflow.name,
                color: workflow.color,
                iconKey: workflow.iconKey,
                description:
                    shortText(workflow.description) ||
                    (workflow.stepsSummary ? `Steps: ${workflow.stepsSummary}` : "") ||
                    "No description for this workflow yet.",
                example: `${workflow.nodeCount || 0} node${
                    workflow.nodeCount === 1 ? "" : "s"
                } · ${workflow.type === "BUILT_IN" ? "built-in template" : "custom workflow"}`,
                badge: workflow.type === "BUILT_IN" ? "built-in" : "custom",
                kind: "workflow",
            })),
        ],
        [workflows],
    );

    const pickerItems =
        expandedTool === "agent"
            ? agentPickerItems
            : expandedTool === "skill"
              ? skillPickerItems
              : expandedTool === "workflow"
                ? workflowPickerItems
                : [];

    const pickerMeta = expandedTool ? PICKER_CONFIG[expandedTool] : null;

    const pickerQueryNormalized = pickerQuery.trim().toLowerCase();
    const filteredPickerItems = pickerQueryNormalized
        ? pickerItems.filter((item) =>
              `${item.label} ${item.description || ""}`
                  .toLowerCase()
                  .includes(pickerQueryNormalized),
          )
        : pickerItems;

    const closePicker = () => {
        setExpandedTool(null);
        setPickerQuery("");
        setSlashStart(null);
    };

    const focusPrompt = () => {
        window.requestAnimationFrame(() => promptTextareaRef.current?.focus());
    };

    // Xoá đoạn "/query" user đang gõ khi chọn skill từ slash picker, để prompt
    // sạch và skill chỉ còn là pill trong khung nhập.
    const clearSlashQuery = () => {
        if (slashStart == null) return;
        const textarea = promptTextareaRef.current;
        const cursor = textarea?.selectionStart ?? prompt.length;
        const next = `${prompt.slice(0, slashStart)}${prompt.slice(cursor)}`;
        setPrompt(next);
        window.requestAnimationFrame(() => {
            textarea?.focus();
            const position = Math.min(slashStart, next.length);
            textarea?.setSelectionRange(position, position);
        });
    };

    const addSkillPill = (skillId) => {
        setPickedSkillPills((prev) => (prev.includes(skillId) ? prev : [...prev, skillId]));
    };

    const removeSkillPill = (skillId) => {
        setPickedSkillPills((prev) => prev.filter((id) => id !== skillId));
        setPrompt((prev) => removeSkillToken(prev, skillId));
    };

    const clearAgent = () => patchSettings({ clearAgent: true }, "Agent cleared.");

    const clearWorkflow = () => patchSettings({ clearWorkflow: true }, "Workflow cleared.");

    const choosePickerItem = (item) => {
        if (expandedTool === "agent") {
            clearSlashQuery();
            if (item.value === "__none__") {
                patchSettings({ clearAgent: true }, "Agent cleared.");
            } else {
                patchSettings({ agentId: item.value }, `Agent set to ${item.label}.`);
            }
            closePicker();
            focusPrompt();
            return;
        } else if (expandedTool === "skill") {
            if (item.value === "__auto__") {
                setPickedSkillPills([]);
                setPrompt(removeSkillTokens(prompt, skills));
                if (activeConversationId) {
                    patchSettings({ skillMode: "Auto" }, null);
                }
                closePicker();
                focusPrompt();
                return;
            }
            addSkillPill(item.value);
            clearSlashQuery();
            if (activeConversationId) {
                patchSettings({ skillMode: "Manual" }, null);
            }
            closePicker();
            focusPrompt();
            return;
        } else if (expandedTool === "workflow") {
            clearSlashQuery();
            if (item.value === "__none__") {
                patchSettings({ clearWorkflow: true }, "Workflow cleared.");
            } else {
                patchSettings({ workflowId: item.value }, `Workflow set to ${item.label}.`);
            }
            closePicker();
            focusPrompt();
            return;
        }
        closePicker();
    };

    const resetPromptHistory = () => {
        promptHistoryIndexRef.current = -1;
        promptDraftRef.current = "";
    };

    const applyPromptFromHistory = (value, caretAtStart = false) => {
        setPrompt(value);
        window.requestAnimationFrame(() => {
            const textarea = promptTextareaRef.current;
            if (!textarea) return;
            const position = caretAtStart ? 0 : value.length;
            textarea.setSelectionRange(position, position);
        });
    };

    // ↑/↓ như terminal. Trả về true khi đã xử lý (caller preventDefault).
    const handlePromptHistoryKey = (event) => {
        const textarea = event.currentTarget;
        const history = promptHistoryRef.current;
        const index = promptHistoryIndexRef.current;
        const browsing = index !== -1;
        const value = textarea.value;
        const atStart = textarea.selectionStart === 0 && textarea.selectionEnd === 0;

        if (event.key === "ArrowUp") {
            if (!history.length) return false;
            if (browsing) {
                const next = Math.max(0, index - 1);
                promptHistoryIndexRef.current = next;
                applyPromptFromHistory(history[next]);
                return true;
            }
            // Chỉ bắt ↑ khi con trỏ ở đầu prompt (hoặc prompt trống), để ↑ vẫn
            // di chuyển dòng bình thường khi đang sửa giữa chừng.
            if (!atStart) return false;
            promptDraftRef.current = value;
            promptHistoryIndexRef.current = history.length - 1;
            applyPromptFromHistory(history[history.length - 1]);
            return true;
        }

        if (event.key === "ArrowDown") {
            if (!browsing) return false;
            if (index >= history.length - 1) {
                const draft = promptDraftRef.current;
                resetPromptHistory();
                applyPromptFromHistory(draft);
                return true;
            }
            const next = index + 1;
            promptHistoryIndexRef.current = next;
            applyPromptFromHistory(history[next]);
            return true;
        }
        return false;
    };

    const handlePromptChange = (event) => {
        // Người dùng gõ tay → thoát chế độ duyệt lịch sử.
        promptHistoryIndexRef.current = -1;
        const value = event.target.value;
        const cursor = event.target.selectionStart ?? value.length;
        setPrompt(value);

        const slash = activeSlashQuery(value, cursor);
        if (slash) {
            // "/" skill, "!" agent, "#" workflow (giống placeholder hint).
            const kind =
                slash.trigger === "!" ? "agent" : slash.trigger === "#" ? "workflow" : "skill";
            setSlashStart(slash.start);
            setPickerQuery(slash.query);
            setIsToolsPopupOpen(false);
            setExpandedTool(kind);
            if (kind === "skill" && !skills.length && !skillsLoading) {
                reloadSkills?.();
            }
            if (
                (kind === "agent" && !agents.length) ||
                (kind === "workflow" && !workflows.length)
            ) {
                if (!projectListsLoading) reloadProjectLists?.();
            }
            return;
        }
        if (slashStart != null) {
            setSlashStart(null);
            if (expandedTool === "skill" || expandedTool === "agent" || expandedTool === "workflow") {
                setExpandedTool(null);
                setPickerQuery("");
            }
        }
    };

    // -------------------------------------------------------- changes diff
    const handleSelectChangeFile = useCallback(
        async (file) => {
            if (!projectId || !file?.id) return;
            setChangeFile(file);
            setChangeLoading(true);
            setChangeContent("");
            try {
                const data = await workbenchApi.getFile(projectId, file.id);
                setChangeContent(data?.content ?? "");
            } catch (err) {
                showToast(err.message || "Unable to load the file.", "error");
            } finally {
                setChangeLoading(false);
            }
        },
        [projectId, showToast],
    );

    // --------------------------------------------------------------- canvas
    // Ctrl/Cmd + click để thêm/bớt node khỏi vùng chọn; click thường chọn 1 node.
    const selectCanvasNode = (key, additive = false) => {
        if (!additive) {
            setSelectedCanvasNodeKeys([key]);
            setSelectedCanvasNodeKey(key);
            return;
        }
        const isSelected = selectedCanvasNodeKeys.includes(key);
        const next = isSelected
            ? selectedCanvasNodeKeys.filter((itemKey) => itemKey !== key)
            : [...selectedCanvasNodeKeys, key];
        setSelectedCanvasNodeKeys(next);
        setSelectedCanvasNodeKey(isSelected ? next[next.length - 1] || null : key);
    };

    const handleCanvasDragStart = (event, item) => {
        setSelectedWorkflowId(item.id);
        event.dataTransfer.effectAllowed = "copy";
        event.dataTransfer.setData(
            "application/x-wb-canvas-item",
            JSON.stringify({
                id: item.id,
                kind: item.kind || canvasSidebarTab,
                name: item.name,
                color: item.color,
                iconKey: item.iconKey,
                stepsSummary: item.stepsSummary || "",
                role: item.role || "",
                type: item.type || "",
            }),
        );
    };

    const placeCanvasNode = (payload, x, y, fromKey = null) => {
        const key = `${payload.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const node = {
            key,
            ...payload,
            kind: payload.kind === "agents" ? "agent" : payload.kind || "workflow",
            x: snapToCanvasGrid(x),
            y: snapToCanvasGrid(y),
            config: {
                label: payload.name,
                instructions: "",
                model: currentModelValue || "",
                compactAfterRun: true,
                selfVerify: true,
                maxRounds: 1,
                permissionPreset: "inherit",
                contextFiles: [],
                attachments: [],
            },
        };
        setCanvasNodes((prev) => [...prev, node]);
        if (fromKey) {
            setCanvasEdges((prev) => [
                ...prev,
                { id: `edge-${fromKey}-${key}`, from: fromKey, to: key },
            ]);
        }
        setSelectedCanvasNodeKey(key);
        setSelectedCanvasNodeKeys([key]);
        return key;
    };

    // Node cuối chuỗi (không có edge đi ra) để tự nối khi thả agent mới từ rail.
    const lastCanvasNodeKey = () => {
        if (!canvasNodes.length) return null;
        const withOutgoing = new Set(canvasEdges.map((edge) => edge.from));
        for (let index = canvasNodes.length - 1; index >= 0; index -= 1) {
            if (!withOutgoing.has(canvasNodes[index].key)) {
                return canvasNodes[index].key;
            }
        }
        return canvasNodes[canvasNodes.length - 1].key;
    };

    const handleCanvasDrop = (event) => {
        event.preventDefault();
        setCanvasDragOver(false);
        const raw = event.dataTransfer.getData("application/x-wb-canvas-item");
        if (!raw) return;
        let payload;
        try {
            payload = JSON.parse(raw);
        } catch {
            return;
        }
        const rect = canvasGridRef.current?.getBoundingClientRect();
        if (!rect) return;
        placeCanvasNode(
            payload,
            (event.clientX - rect.left - canvasPan.x) / canvasZoom - CANVAS_NODE_WIDTH / 2,
            (event.clientY - rect.top - canvasPan.y) / canvasZoom - CANVAS_NODE_HEIGHT / 2,
            lastCanvasNodeKey(),
        );
        showToast(`${payload.name} added to the canvas.`, "success");
    };

    // Node nằm dưới con trỏ (dùng khi thả dây nối).
    const canvasNodeKeyAtPoint = (clientX, clientY) => {
        const el = document.elementFromPoint(clientX, clientY);
        return el?.closest?.(".wb-flow-node")?.dataset?.nodeKey || null;
    };

    // Giữ chuột trái trên nền canvas để kéo (pan) toàn bộ sơ đồ.
    const handleCanvasPointerDown = (event) => {
        if (event.button !== 0) return;
        if (
            event.target.closest?.(
                "button, a, input, textarea, select, .wb-canvas-tools, .wb-flow-node, .wb-flow-add-menu",
            )
        ) {
            return;
        }
        canvasConnectRef.current = null;
        setCanvasConnecting(null);
        setCanvasConnectTargetKey(null);
        setCanvasFreeAdd(null);
        setSelectedCanvasNodeKey(null);
        setSelectedCanvasNodeKeys([]);
        setCanvasAddStepFor(null);
        event.currentTarget.setPointerCapture?.(event.pointerId);
        canvasPanStartRef.current = {
            pointerId: event.pointerId,
            clientX: event.clientX,
            clientY: event.clientY,
            x: canvasPan.x,
            y: canvasPan.y,
        };
        setCanvasPanning(true);
    };

    const handleCanvasPointerMove = (event) => {
        const link = canvasConnectRef.current;
        if (link && link.pointerId === event.pointerId) {
            const rect = canvasGridRef.current?.getBoundingClientRect();
            if (!rect) return;
            setCanvasConnecting((prev) =>
                prev
                    ? {
                          ...prev,
                          x: (event.clientX - rect.left - canvasPan.x) / canvasZoom,
                          y: (event.clientY - rect.top - canvasPan.y) / canvasZoom,
                      }
                    : prev,
            );
            const hoveredKey = canvasNodeKeyAtPoint(event.clientX, event.clientY);
            setCanvasConnectTargetKey(
                hoveredKey && hoveredKey !== link.fromKey ? hoveredKey : null,
            );
            return;
        }
        const start = canvasPanStartRef.current;
        if (!start || start.pointerId !== event.pointerId) return;
        setCanvasPan({
            x: start.x + (event.clientX - start.clientX),
            y: start.y + (event.clientY - start.clientY),
        });
    };

    const handleCanvasPointerEnd = (event) => {
        const link = canvasConnectRef.current;
        if (link && link.pointerId === event.pointerId) {
            canvasConnectRef.current = null;
            setCanvasConnecting(null);
            setCanvasConnectTargetKey(null);
            if (event.type !== "pointercancel") {
                const targetKey = canvasNodeKeyAtPoint(event.clientX, event.clientY);
                if (targetKey) {
                    if (connectCanvasNodes(link.fromKey, targetKey)) {
                        showToast("Steps connected.", "success");
                    }
                } else {
                    // Thả ra vùng trống: mở menu chọn agent tại điểm thả để tạo
                    // node kế tiếp và nối luôn từ node nguồn.
                    const rect = canvasGridRef.current?.getBoundingClientRect();
                    const insideCanvas =
                        rect &&
                        event.clientX >= rect.left &&
                        event.clientX <= rect.right &&
                        event.clientY >= rect.top &&
                        event.clientY <= rect.bottom;
                    if (insideCanvas) {
                        setCanvasFreeAdd({
                            fromKey: link.fromKey,
                            x: (event.clientX - rect.left - canvasPan.x) / canvasZoom,
                            y: (event.clientY - rect.top - canvasPan.y) / canvasZoom,
                        });
                    }
                }
            }
            return;
        }
        const start = canvasPanStartRef.current;
        if (!start || start.pointerId !== event.pointerId) return;
        canvasPanStartRef.current = null;
        setCanvasPanning(false);
    };

    const handleCanvasAdd = (item) => {
        const index = canvasNodes.length;
        placeCanvasNode(
            {
                id: item.id,
                kind: item.kind || (canvasSidebarTab === "agents" ? "agent" : "workflow"),
                name: item.name,
                color: item.color,
                iconKey: item.iconKey,
                stepsSummary: item.stepsSummary || "",
                role: item.role || "",
                type: item.type || "",
            },
            snapToCanvasGrid(88 + (index % 3) * 88),
            snapToCanvasGrid(88 + Math.floor(index / 3) * 154),
        );
    };

    // Thêm bước kế tiếp từ handle "+" dưới một node, nối edge từ output của node
    // hiện tại tới input của node mới.
    const handleCanvasAddNextStep = (fromNode, item) => {
        placeCanvasNode(
            {
                id: item.id,
                kind: item.kind || "agent",
                name: item.name,
                color: item.color,
                iconKey: item.iconKey,
                stepsSummary: "",
                role: item.role || "",
                type: item.type || "",
            },
            fromNode.x,
            fromNode.y + CANVAS_NODE_HEIGHT + 88,
            fromNode.key,
        );
        setCanvasAddStepFor(null);
        setCanvasFreeAdd(null);
    };

    // Tạo node mới tại đúng điểm thả dây trên vùng trống, nối từ node nguồn.
    const handleCanvasAddAtPoint = (freeAdd, item) => {
        placeCanvasNode(
            {
                id: item.id,
                kind: item.kind || "agent",
                name: item.name,
                color: item.color,
                iconKey: item.iconKey,
                stepsSummary: "",
                role: item.role || "",
                type: item.type || "",
            },
            snapToCanvasGrid(freeAdd.x - CANVAS_NODE_WIDTH / 2),
            snapToCanvasGrid(freeAdd.y),
            freeAdd.fromKey,
        );
        setCanvasFreeAdd(null);
    };

    // Nối output của node nguồn tới input của node đích, chặn tự nối và vòng lặp.
    const connectCanvasNodes = (fromKey, toKey) => {
        if (!fromKey || !toKey || fromKey === toKey) return false;
        if (canvasEdges.some((edge) => edge.from === fromKey && edge.to === toKey)) {
            showToast("These steps are already connected.", "info");
            return false;
        }
        const adjacency = new Map();
        canvasEdges.forEach((edge) => {
            if (!adjacency.has(edge.from)) adjacency.set(edge.from, []);
            adjacency.get(edge.from).push(edge.to);
        });
        const stack = [toKey];
        const visited = new Set();
        while (stack.length) {
            const key = stack.pop();
            if (key === fromKey) {
                showToast("That would create a loop in the workflow.", "error");
                return false;
            }
            if (visited.has(key)) continue;
            visited.add(key);
            (adjacency.get(key) || []).forEach((next) => stack.push(next));
        }
        setCanvasEdges((prev) => [
            ...prev,
            { id: `edge-${fromKey}-${toKey}`, from: fromKey, to: toKey },
        ]);
        return true;
    };

    // Bắt đầu kéo dây từ handle output (ô tròn dưới node).
    const handleCanvasConnectStart = (event, node) => {
        if (event.button !== 0) return;
        event.preventDefault();
        event.stopPropagation();
        const rect = canvasGridRef.current?.getBoundingClientRect();
        if (!rect) return;
        setCanvasAddStepFor(null);
        setCanvasFreeAdd(null);
        selectCanvasNode(node.key);
        canvasConnectRef.current = {
            pointerId: event.pointerId,
            fromKey: node.key,
        };
        setCanvasConnectTargetKey(null);
        setCanvasConnecting({
            fromKey: node.key,
            x: (event.clientX - rect.left - canvasPan.x) / canvasZoom,
            y: (event.clientY - rect.top - canvasPan.y) / canvasZoom,
        });
        event.currentTarget.setPointerCapture?.(event.pointerId);
    };

    // Kéo node: pointer capture trên node, cập nhật x/y (snap lưới) nên edge
    // được tính lại theo state và di chuyển cùng node.
    const handleCanvasNodePointerDown = (event, node) => {
        if (event.button !== 0) return;
        if (event.target.closest?.("button, input, textarea, select")) return;
        const rect = canvasGridRef.current?.getBoundingClientRect();
        if (!rect) return;
        event.stopPropagation();
        event.currentTarget.setPointerCapture?.(event.pointerId);
        canvasNodeDragRef.current = {
            key: node.key,
            pointerId: event.pointerId,
            offsetX: (event.clientX - rect.left - canvasPan.x) / canvasZoom - node.x,
            offsetY: (event.clientY - rect.top - canvasPan.y) / canvasZoom - node.y,
        };
        selectCanvasNode(node.key, event.ctrlKey || event.metaKey);
        setDraggingCanvasNodeKey(node.key);
        setCanvasAddStepFor(null);
        setCanvasFreeAdd(null);
    };

    const stopCanvasAutoPan = () => {
        const auto = canvasAutoPanRef.current;
        if (auto.raf != null) window.cancelAnimationFrame(auto.raf);
        auto.raf = null;
        auto.dx = 0;
        auto.dy = 0;
    };

    const tickCanvasAutoPan = () => {
        const auto = canvasAutoPanRef.current;
        const drag = canvasNodeDragRef.current;
        if (!drag || (auto.dx === 0 && auto.dy === 0)) {
            auto.raf = null;
            return;
        }
        const { dx, dy } = auto;
        setCanvasPan((prev) => ({ x: prev.x + dx, y: prev.y + dy }));
        setCanvasNodes((prev) =>
            prev.map((node) =>
                node.key === drag.key
                    ? {
                          ...node,
                          x: snapToCanvasGrid(node.x - dx / canvasZoom),
                          y: snapToCanvasGrid(node.y - dy / canvasZoom),
                      }
                    : node,
            ),
        );
        auto.raf = window.requestAnimationFrame(tickCanvasAutoPan);
    };

    // Khi con trỏ nằm trong vùng mép, pan thế giới liên tục để node đi tiếp
    // ra ngoài khung nhìn thay vì dừng lại ở cạnh.
    const updateCanvasAutoPan = (clientX, clientY, rect) => {
        const edge = 56;
        const auto = canvasAutoPanRef.current;
        let dx = 0;
        let dy = 0;
        if (clientX < rect.left + edge) dx = 10;
        else if (clientX > rect.right - edge) dx = -10;
        if (clientY < rect.top + edge) dy = 10;
        else if (clientY > rect.bottom - edge) dy = -10;
        auto.dx = dx;
        auto.dy = dy;
        const active = dx !== 0 || dy !== 0;
        if (active && auto.raf == null) {
            auto.raf = window.requestAnimationFrame(tickCanvasAutoPan);
        } else if (!active && auto.raf != null) {
            window.cancelAnimationFrame(auto.raf);
            auto.raf = null;
        }
    };

    useEffect(
        () => () => {
            const auto = canvasAutoPanRef.current;
            if (auto.raf != null) window.cancelAnimationFrame(auto.raf);
        },
        [],
    );

    const handleCanvasNodePointerMove = (event) => {
        const drag = canvasNodeDragRef.current;
        if (!drag || drag.pointerId !== event.pointerId) return;
        const rect = canvasGridRef.current?.getBoundingClientRect();
        if (!rect) return;

        updateCanvasAutoPan(event.clientX, event.clientY, rect);

        const nextX = (event.clientX - rect.left - canvasPan.x) / canvasZoom - drag.offsetX;
        const nextY = (event.clientY - rect.top - canvasPan.y) / canvasZoom - drag.offsetY;
        setCanvasNodes((prev) =>
            prev.map((node) =>
                node.key === drag.key
                    ? {
                          ...node,
                          x: snapToCanvasGrid(nextX),
                          y: snapToCanvasGrid(nextY),
                      }
                    : node,
            ),
        );
    };

    const handleCanvasNodePointerEnd = (event) => {
        const drag = canvasNodeDragRef.current;
        if (!drag || drag.pointerId !== event.pointerId) return;
        canvasNodeDragRef.current = null;
        stopCanvasAutoPan();
        setDraggingCanvasNodeKey(null);
    };

    const removeCanvasNodes = useCallback((keys) => {
        const removeKeys = new Set(keys);
        if (!removeKeys.size) return;
        setCanvasNodes((prev) => prev.filter((node) => !removeKeys.has(node.key)));
        setCanvasEdges((prev) =>
            prev.filter((edge) => !removeKeys.has(edge.from) && !removeKeys.has(edge.to)),
        );
        setSelectedCanvasNodeKeys((prev) => prev.filter((key) => !removeKeys.has(key)));
        setSelectedCanvasNodeKey((prev) => (removeKeys.has(prev) ? null : prev));
        setCanvasAddStepFor((prev) => (removeKeys.has(prev) ? null : prev));
        setCanvasFreeAdd((prev) => (removeKeys.has(prev?.fromKey) ? null : prev));
    }, []);

    const removeCanvasNode = (key) => removeCanvasNodes([key]);

    // Phím Delete xóa toàn bộ node đang được chọn trên canvas.
    useEffect(() => {
        if (activeSubView !== "canvas") return undefined;
        const onKeyDown = (event) => {
            if (event.key !== "Delete") return;
            const tag = event.target?.tagName;
            if (
                tag === "INPUT" ||
                tag === "TEXTAREA" ||
                tag === "SELECT" ||
                event.target?.isContentEditable
            ) {
                return;
            }
            if (!selectedCanvasNodeKeys.length) return;
            event.preventDefault();
            removeCanvasNodes(selectedCanvasNodeKeys);
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [activeSubView, selectedCanvasNodeKeys, removeCanvasNodes]);

    const updateCanvasNodeConfig = (key, patch) => {
        setCanvasNodes((prev) =>
            prev.map((node) =>
                node.key === key
                    ? { ...node, config: { ...node.config, ...patch } }
                    : node,
            ),
        );
    };

    const handleCanvasRun = () => {
        if (!canvasNodes.length) {
            showToast("Add an agent to the canvas first.", "info");
            return;
        }
        const stamp = new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
        });
        setCanvasRunStatus("running");
        setCanvasTimestamp(stamp);
        setIsCanvasMessagesOpen(true);
        window.setTimeout(() => {
            setCanvasRunStatus("ready");
            setCanvasTimestamp(
                new Date().toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                }),
            );
            setCanvasRunLog(
                `Workflow finished · ${canvasNodes.length} step${
                    canvasNodes.length > 1 ? "s" : ""
                } executed.`,
            );
            showToast("Workflow finished.", "success");
        }, 900);
    };

    const handleCanvasSave = () => {
        setCanvasTimestamp(
            new Date().toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
            }),
        );
        showToast("Workflow saved.", "success");
    };

    const handleCanvasSaveTemplate = () => {
        showToast("Saved as workflow template.", "success");
    };

    // Modal CreateAgentModal tự gọi BE; chỉ cần thêm agent vừa tạo vào rail.
    const handleCanvasAgentCreated = (created) => {
        if (created) setAgents((prev) => [...prev, created]);
        showToast("Agent created.", "success");
    };

    const modelOptions = useMemo(() => {
        const options = (settings?.models || []).map((model) => ({
            value: `${model.provider}::${model.model}`,
            label: model.connected ? model.label : `${model.label} · connect key`,
        }));
        return options.length ? options : [{ value: "", label: "No model available" }];
    }, [settings?.models]);

    const currentModelValue =
        settings?.provider && settings?.model ? `${settings.provider}::${settings.model}` : "";
    const activeModelLabel =
        modelOptions.find((option) => option.value === currentModelValue)?.label?.split(" · ")[0] ||
        settings?.model ||
        "";

    // ------------------------------------------------------ derived lists
    // Changes: các file bạn đã tự chỉnh trong IDE (dữ liệu thật từ BE)
    const changedFiles = useMemo(
        () =>
            files
                .filter((file) => file.editedByUser)
                .sort((a, b) => new Date(b.updatedAt || 0) - new Date(a.updatedAt || 0)),
        [files],
    );

    // Preview: danh sách markdown trong workspace
    const markdownFiles = useMemo(
        () => files.filter((file) => (file.language || "") === "markdown"),
        [files],
    );

    const selectedAgent = useMemo(() => {
        if (!settings?.agentId) return null;
        return (
            agents.find((agent) => agent.id === settings.agentId) ||
            settings?.agents?.find((agent) => agent.id === settings.agentId) ||
            null
        );
    }, [agents, settings?.agentId, settings?.agents]);
    const selectedAgentName = selectedAgent?.name || "None";
    const selectedWorkflow = useMemo(() => {
        if (!settings?.workflowId) return null;
        return (
            workflows.find((workflow) => workflow.id === settings.workflowId) ||
            settings?.workflows?.find((workflow) => workflow.id === settings.workflowId) ||
            null
        );
    }, [workflows, settings?.workflowId, settings?.workflows]);
    const selectedWorkflowName = selectedWorkflow?.name || "None";

    // Changes: tổng số dòng thêm cho cột trái + nội dung file đang xem
    const changesAddTotal = changedFiles.reduce((sum, file) => sum + (file.lineCount || 0), 0);
    const changeLines = changeContent ? changeContent.split("\n") : [];

    // Canvas: danh sách bên trái theo tab + filter realtime
    const canvasItems = canvasSidebarTab === "workflows" ? workflows : agents;
    const canvasQuery = canvasFilter.trim().toLowerCase();
    const filteredCanvasItems = canvasItems.filter(
        (item) => !canvasQuery || (item.name || "").toLowerCase().includes(canvasQuery),
    );
    const canvasNodeMap = useMemo(
        () => new Map(canvasNodes.map((node) => [node.key, node])),
        [canvasNodes],
    );
    const selectedCanvasNode =
        canvasNodes.find((node) => node.key === selectedCanvasNodeKey) || null;
    const selectedCanvasSlug = selectedCanvasNode
        ? String(selectedCanvasNode.name || selectedCanvasNode.config?.label || "")
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, "-")
              .replace(/^-|-$/g, "")
        : "";

    // Tự mở file đầu tiên khi vào tab Changes
    useEffect(() => {
        if (activeSubView !== "changes") return;
        if (!changedFiles.length) {
            setChangeFile(null);
            setChangeContent("");
            return;
        }
        if (!changeFile || !changedFiles.some((file) => file.id === changeFile.id)) {
            handleSelectChangeFile(changedFiles[0]);
        }
    }, [activeSubView, changedFiles, changeFile, handleSelectChangeFile]);

    // Đóng popup/picker khi đổi tab hoặc đổi conversation
    useEffect(() => {
        setExpandedTool(null);
        setIsToolsPopupOpen(false);
        setPickerQuery("");
    }, [activeSubView, activeConversationId]);

    // Focus vào ô filter mỗi khi mở picker (autoFocus bị nút "+" lấy lại)
    useEffect(() => {
        if (!expandedTool) return undefined;
        const timer = window.setTimeout(() => pickerInputRef.current?.focus(), 40);
        return () => window.clearTimeout(timer);
    }, [expandedTool]);

    // Click ra vùng trống ngoài menu/picker/flyout thì đóng lại
    useEffect(() => {
        if (!isConvoListOpen && !isToolsPopupOpen && !isFilesMenuOpen && !expandedTool) {
            return undefined;
        }
        const handlePointerDown = (event) => {
            const target = event.target;
            if (!(target instanceof Element)) return;

            if (
                isConvoListOpen &&
                !target.closest(".wb-convo-flyout-card") &&
                !target.closest(".btn-convo-dropdown")
            ) {
                setIsConvoListOpen(false);
            }
            if (
                isFilesMenuOpen &&
                !target.closest(".wb-files-dropdown-menu") &&
                !target.closest(".wb-pane-more-relative")
            ) {
                setIsFilesMenuOpen(false);
            }
            if (
                isToolsPopupOpen &&
                !target.closest(".prompt-tools-popup-menu") &&
                !target.closest(".btn-plus-tool-circle")
            ) {
                setIsToolsPopupOpen(false);
            }
            if (
                expandedTool &&
                !target.closest(".composer-picker-card") &&
                !target.closest(".prompt-tools-popup-menu") &&
                !target.closest(".btn-plus-tool-circle")
            ) {
                setExpandedTool(null);
                setPickerQuery("");
            }
        };
        document.addEventListener("mousedown", handlePointerDown);
        return () => document.removeEventListener("mousedown", handlePointerDown);
    }, [isConvoListOpen, isToolsPopupOpen, isFilesMenuOpen, expandedTool]);

    if (!projectId) {
        return (
            <div className="workbench-main-viewport">
                <div className="wb-state-card">Open a project first to use the workbench.</div>
            </div>
        );
    }

    // Chat panel dùng chung: cột 3 của IDE và tab Chat (isStandalone = true)
    const renderChatPanel = ({ isStandalone }) => (
        <div className={`wb-column-chat-pane${isStandalone ? " is-standalone" : ""}`}>
            <div className="wb-pane-header-row wb-chat-header-row">
                <div className="wb-chat-header-left">
                    <button
                        type="button"
                        className={`wb-convo-icon-btn ${isConvoListOpen ? "open" : ""}`}
                        onClick={() => setIsConvoListOpen((prev) => !prev)}
                        title="Conversations"
                    >
                        <MessageCircleMore size={15} />
                    </button>
                    {activeConversationId && messages.length > 0 && activeConversation?.title && (
                        <span className="wb-chat-title">{activeConversation.title}</span>
                    )}
                </div>

                <div className="wb-header-right-controls">
                    <ViewToggle view={agent.view} onChange={agent.setView} />
                    <button
                        type="button"
                        className="btn-icon-ghost"
                        title={
                            isStandalone ? "Back to IDE" : "Open this conversation in the Chat tab"
                        }
                        onClick={() => onSubViewChange?.(isStandalone ? "ide" : "chat")}
                    >
                        {isStandalone ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
                    </button>
                    <button
                        type="button"
                        className="btn-icon-ghost"
                        data-tooltip="Reload messages"
                        onClick={reloadHistory}
                    >
                        <RotateCw size={13} />
                    </button>
                </div>
            </div>

            {isConvoListOpen && (
                <div className="wb-convo-flyout-card">
                    <div className="convo-flyout-header">
                        <button
                            type="button"
                            className="btn-create-convo-link"
                            disabled={creatingConvo}
                            onClick={handleCreateConversation}
                        >
                            <Plus size={13} />
                            <span>{creatingConvo ? "Creating..." : "New Conversation"}</span>
                        </button>
                    </div>
                    <div className="convo-flyout-title-line">
                        <strong>Conversations</strong>
                        <span>{conversations.length}</span>
                    </div>
                    <div className="convo-flyout-filters">
                        {CONVO_FILTERS.map((filter) => (
                            <button
                                key={filter.value}
                                type="button"
                                className={convoFilter === filter.value ? "active-pill" : ""}
                                onClick={() => setConvoFilter(filter.value)}
                            >
                                {filter.label}
                            </button>
                        ))}
                    </div>
                    <div className="convo-flyout-list-items">
                        {conversations.length ? (
                            conversations.map((item) => (
                                <div
                                    key={item.id}
                                    className="convo-item-row"
                                    data-active={activeConversationId === item.id}
                                    onClick={() => handleSelectConversation(item)}
                                >
                                    <span
                                        className={`dot-status ${
                                            item.archived ? "amber" : "green"
                                        }`}
                                    />
                                    <div className="convo-meta-col">
                                        <strong>{item.title}</strong>
                                        <small>
                                            {formatRelative(item.updatedAt)}
                                            {item.model ? ` · ${item.model}` : ""}
                                        </small>
                                    </div>
                                </div>
                            ))
                        ) : (
                            <div className="convo-empty-text">
                                No conversations in this project yet.
                            </div>
                        )}
                    </div>
                </div>
            )}

            <div className="agent-host">
                <ChatThread
                    agent={agent}
                    modelLabel={activeModelLabel}
                    showHeader={false}
                    emptyState={
                        <ChatWelcome
                            userName={firstName}
                            disabled={sending || creatingConvo}
                            onPick={handleSuggestionPick}
                        />
                    }
                    composer={promptFooter}
                />
            </div>
        </div>
    );

    // Ô nhập dùng chung cho cả 2 view (picker, tools, model, Send/Stop)
    const promptFooter = (
        <div className="wb-chat-prompt-footer">
            <div className="prompt-input-surface-box">
                {expandedTool && pickerMeta && (
                    <div
                        className="composer-picker-card"
                        onKeyDown={(event) => {
                            if (event.key === "Escape") closePicker();
                        }}
                    >
                        <div className="composer-picker-search">
                            <Search size={13} />
                            <input
                                ref={pickerInputRef}
                                className="composer-picker-input"
                                placeholder={pickerMeta.title}
                                value={pickerQuery}
                                onChange={(event) => setPickerQuery(event.target.value)}
                                onKeyDown={(event) => {
                                    if (event.key === "Escape") {
                                        event.preventDefault();
                                        closePicker();
                                    }
                                    if (event.key === "Enter") {
                                        event.preventDefault();
                                        if (filteredPickerItems[0]) {
                                            choosePickerItem(filteredPickerItems[0]);
                                        }
                                    }
                                }}
                            />
                            <button
                                type="button"
                                className="composer-picker-close"
                                title="Close picker"
                                onClick={closePicker}
                            >
                                <X size={13} />
                            </button>
                        </div>
                        <div className="composer-picker-hint">{pickerMeta.hint}</div>
                        <div className="composer-picker-list">
                            {filteredPickerItems.length ? (
                                filteredPickerItems.map((item) => {
                                    const ItemIcon = canvasIconFor(item);
                                    const isActive =
                                        (expandedTool === "agent" &&
                                            (item.value === "__none__"
                                                ? !settings?.agentId
                                                : settings?.agentId === item.value)) ||
                                        (expandedTool === "skill" &&
                                            (item.value === "__auto__"
                                                ? pickedSkillIdList.length === 0
                                                : pickedSkillIdList.includes(item.value))) ||
                                        (expandedTool === "workflow" &&
                                            (item.value === "__none__"
                                                ? !settings?.workflowId
                                                : settings?.workflowId === item.value));
                                    return (
                                        <button
                                            key={`${expandedTool}-${item.value}`}
                                            type="button"
                                            className={`composer-picker-item ${
                                                isActive ? "active" : ""
                                            }`}
                                            onClick={() => choosePickerItem(item)}
                                        >
                                            <span
                                                className="composer-picker-icon"
                                                style={{
                                                    color: item.color || "var(--accent)",
                                                }}
                                            >
                                                <ItemIcon size={15} />
                                            </span>
                                            <span className="composer-picker-body">
                                                <span className="composer-picker-title">
                                                    <strong>{item.label}</strong>
                                                    <span className="composer-picker-badge">
                                                        {item.badge ||
                                                            (expandedTool === "skill"
                                                                ? item.value === "__auto__"
                                                                    ? "mode"
                                                                    : "local skill"
                                                                : "by VibeFlow")}
                                                    </span>
                                                </span>
                                                {item.description && (
                                                    <span className="composer-picker-desc">
                                                        {item.description}
                                                    </span>
                                                )}
                                                {item.example && (
                                                    <em className="composer-picker-eg">
                                                        {item.example}
                                                    </em>
                                                )}
                                            </span>
                                            {isActive && <Check size={14} />}
                                        </button>
                                    );
                                })
                            ) : (
                                <div className="composer-picker-empty">
                                    {expandedTool === "skill" && skillsLoading
                                        ? "Scanning skills/…"
                                        : expandedTool === "agent" && projectListsLoading
                                          ? "Loading agents…"
                                          : expandedTool === "workflow" && projectListsLoading
                                            ? "Loading workflows…"
                                            : pickerMeta.empty}
                                </div>
                            )}
                        </div>
                    </div>
                )}

                    {selectedAgent && (
                        <div className="prompt-attachment-row prompt-skill-row">
                            <span
                                className="prompt-attachment-pill prompt-agent-pill"
                                title={selectedAgent.description || selectedAgent.name}
                            >
                                <Bot
                                    size={12}
                                    style={{ color: selectedAgent.color || "#3B82F6" }}
                                />
                                <span className="prompt-attachment-name">
                                    {selectedAgent.name}
                                </span>
                                <button
                                    type="button"
                                    className="prompt-attachment-remove"
                                    title="Remove agent"
                                    onClick={clearAgent}
                                >
                                    <X size={11} />
                                </button>
                            </span>
                        </div>
                    )}
                    {selectedWorkflow && (
                        <div className="prompt-attachment-row prompt-skill-row">
                            <span
                                className="prompt-attachment-pill prompt-workflow-pill"
                                title={selectedWorkflow.description || selectedWorkflow.name}
                            >
                                <Layers
                                    size={12}
                                    style={{ color: selectedWorkflow.color || "#06B6D4" }}
                                />
                                <span className="prompt-attachment-name">
                                    {selectedWorkflow.name}
                                </span>
                                <button
                                    type="button"
                                    className="prompt-attachment-remove"
                                    title="Remove workflow"
                                    onClick={clearWorkflow}
                                >
                                    <X size={11} />
                                </button>
                            </span>
                        </div>
                    )}
                    {pickedSkillIdList.length > 0 && (
                        <div className="prompt-attachment-row prompt-skill-row">
                            {pickedSkillIdList.map((skillId) => {
                                const skill = skills.find((item) => item.id === skillId);
                                return (
                                    <span
                                        key={skillId}
                                        className="prompt-attachment-pill prompt-skill-pill"
                                        title={skill?.description || skillId}
                                    >
                                        <Sparkles size={12} />
                                        <span className="prompt-attachment-name">
                                            {skill?.name || skillId}
                                        </span>
                                        <button
                                            type="button"
                                            className="prompt-attachment-remove"
                                            title="Remove skill"
                                            onClick={() => removeSkillPill(skillId)}
                                        >
                                            <X size={11} />
                                        </button>
                                    </span>
                                );
                            })}
                        </div>
                    )}
                    {chatAttachments.length > 0 && (
                        <div className="prompt-attachment-row">
                            {chatAttachments.map((file) => (
                                <span
                                    key={file.id}
                                    className="prompt-attachment-pill"
                                    title={file.path}
                                >
                                    {renderFileGlyph(file, 12)}
                                    <span className="prompt-attachment-name">{file.name}</span>
                                    <button
                                        type="button"
                                        className="prompt-attachment-remove"
                                        title="Remove attachment"
                                        onClick={() => handleRemoveAttachment(file.id)}
                                    >
                                        <X size={11} />
                                    </button>
                                </span>
                            ))}
                        </div>
                    )}
                    <textarea
                        ref={promptTextareaRef}
                        className="wb-prompt-textarea"
                        placeholder="Type a prompt… (! agents, / skills, # workflows, @ files, ↑ history, ? help)"
                        value={prompt}
                        disabled={creatingConvo}
                        onChange={handlePromptChange}
                        onKeyDown={(event) => {
                            if (event.key === "Escape" && expandedTool) {
                                event.preventDefault();
                                closePicker();
                                return;
                            }
                            // ↑/↓ duyệt lịch sử prompt; nhường phím khi picker
                            // đang mở từ trigger "/", "!", "#".
                            if (
                                (event.key === "ArrowUp" || event.key === "ArrowDown") &&
                                !event.shiftKey &&
                                !event.ctrlKey &&
                                !event.metaKey &&
                                !event.altKey &&
                                !expandedTool &&
                                handlePromptHistoryKey(event)
                            ) {
                                event.preventDefault();
                                return;
                            }
                            if (
                                event.key === "Enter" &&
                                !event.shiftKey &&
                                (expandedTool === "skill" ||
                                    expandedTool === "agent" ||
                                    expandedTool === "workflow") &&
                                slashStart != null
                            ) {
                                event.preventDefault();
                                if (filteredPickerItems[0]) {
                                    choosePickerItem(filteredPickerItems[0]);
                                }
                                return;
                            }
                            if (event.key === "Enter" && !event.shiftKey) {
                                event.preventDefault();
                                handleSendPrompt();
                            }
                        }}
                    />
                    <div className="prompt-bottom-controls-bar">
                        <div className="prompt-left-tools-wrap">
                            <button
                                type="button"
                                className={`btn-plus-tool-circle ${
                                    isToolsPopupOpen || expandedTool ? "open" : ""
                                }`}
                                onClick={() => {
                                    setExpandedTool(null);
                                    setIsToolsPopupOpen((prev) => !prev);
                                }}
                                data-tooltip="Tools"
                            >
                                <Plus size={15} />
                            </button>

                            {isToolsPopupOpen && (
                                <div className="prompt-tools-popup-menu">
                                    <button
                                        type="button"
                                        className="tool-menu-row"
                                        onClick={() => {
                                            setIsToolsPopupOpen(false);
                                            fileInputRef.current?.click();
                                        }}
                                    >
                                        <Paperclip size={14} className="tool-ic ic-muted" />
                                        <span>Add files or photos</span>
                                        <kbd>Ctrl+Shift+A</kbd>
                                    </button>

                                    <div className="tool-menu-divider" />

                                    <button
                                        type="button"
                                        className="tool-menu-row"
                                        onClick={() => openPicker("agent")}
                                    >
                                        <Bot size={14} className="tool-ic ic-accent" />
                                        <span>Agent</span>
                                        <span className="tool-menu-val muted">
                                            {selectedAgentName}
                                        </span>
                                    </button>
                                    <button
                                        type="button"
                                        className="tool-menu-row"
                                        onClick={() => openPicker("skill")}
                                    >
                                        <Sparkles size={14} className="tool-ic ic-violet" />
                                        <span>Skill</span>
                                        <span className="tool-menu-val muted">{selectedSkill}</span>
                                    </button>
                                    <button
                                        type="button"
                                        className="tool-menu-row"
                                        onClick={() => openPicker("workflow")}
                                    >
                                        <GitBranch size={14} className="tool-ic ic-info" />
                                        <span>Workflow</span>
                                        <span className="tool-menu-val muted">
                                            {selectedWorkflowName}
                                        </span>
                                    </button>

                                    <div className="tool-menu-divider" />

                                    <button
                                        type="button"
                                        className="tool-menu-row"
                                        onClick={() => {
                                            setIsToolsPopupOpen(false);
                                            handleReloadSettings();
                                        }}
                                    >
                                        <RotateCw size={14} className="tool-ic ic-muted" />
                                        <span>Reload models, skills &amp; agents</span>
                                    </button>

                                    <div className="tool-menu-divider" />

                                    <button
                                        type="button"
                                        className="tool-menu-row"
                                        onClick={() =>
                                            patchSettings(
                                                { autoApprove: !settings?.autoApprove },
                                                settings?.autoApprove
                                                    ? "Auto approve off."
                                                    : "Auto approve on.",
                                            )
                                        }
                                    >
                                        <Zap size={14} className="tool-ic ic-muted" />
                                        <span>Auto Approve</span>
                                        <span className="tool-menu-val">
                                            {settings?.autoApprove ? "ON" : "OFF"}
                                        </span>
                                    </button>
                                    <button
                                        type="button"
                                        className="tool-menu-row"
                                        onClick={() =>
                                            patchSettings(
                                                {
                                                    hideThinking: !settings?.hideThinking,
                                                },
                                                settings?.hideThinking
                                                    ? "Thinking visible."
                                                    : "Thinking hidden.",
                                            )
                                        }
                                    >
                                        <EyeOff size={14} className="tool-ic ic-muted" />
                                        <span>Hide Thinking</span>
                                        <span className="tool-menu-val">
                                            {settings?.hideThinking ? "ON" : "OFF"}
                                        </span>
                                    </button>

                                    <div className="tool-menu-divider" />

                                    <button
                                        type="button"
                                        className="tool-menu-row"
                                        onClick={() => {
                                            setIsToolsPopupOpen(false);
                                            handleDownloadLocalTranscript();
                                        }}
                                    >
                                        <Download size={14} className="tool-ic ic-muted" />
                                        <span>Download transcript (.md)</span>
                                    </button>
                                </div>
                            )}
                        </div>

                        <div className="prompt-right-tools-wrap">
                            <CustomSelector
                                options={modelOptions}
                                value={currentModelValue}
                                onChange={(value) => {
                                    const [provider, model] = value.split("::");
                                    patchSettings({ provider, model }, `Model set to ${model}.`);
                                }}
                                placeholder="Select model"
                                className="wb-model-selector"
                                portal
                            />
                            {agentStreaming ? (
                                <button
                                    type="button"
                                    className="btn-send-message enabled stop"
                                    onClick={handleStopPrompt}
                                    data-tooltip="Stop generating"
                                >
                                    <Square size={12} />
                                </button>
                            ) : (
                                <button
                                    type="button"
                                    className={`btn-send-message ${prompt.trim() ? "enabled" : ""}`}
                                    disabled={!prompt.trim()}
                                    onClick={() => handleSendPrompt()}
                                    data-tooltip="Send"
                                    data-shortcut="Enter"
                                >
                                    <ArrowUp size={14} />
                                </button>
                            )}
                        </div>
                    </div>
                </div>
                <div className="wb-chat-status-line">
                    <span className="wb-online-dot" />
                    <span className="status-online">Online</span>
                    <span className="status-sep">·</span>
                    <span className="disclaimer">
                        {activeConversation?.model || "No model selected"} · AI can make mistakes.
                        Review the results carefully.
                    </span>
                </div>
            </div>
    );

    // Menu "ADD NEXT STEP" dùng chung cho nút "+" dưới node và khi thả dây
    // nối ra vùng trống trên canvas.
    const renderCanvasAddMenu = ({ onPick, keyPrefix, className = "", style }) => (
        <div
            className={`wb-flow-add-menu ${className}`}
            style={style}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => event.stopPropagation()}
        >
            <span className="wb-flow-add-title">ADD NEXT STEP</span>
            <button
                type="button"
                className="wb-flow-add-item is-parallel"
                onClick={() => onPick(CANVAS_PARALLEL_ITEM)}
            >
                <span
                    className="wb-flow-add-strip"
                    style={{ backgroundColor: CANVAS_PARALLEL_ITEM.color }}
                />
                <GitBranch size={12} />
                <span>Parallel</span>
                <small>Fan-out</small>
            </button>
            <div className="wb-flow-add-scroll">
                {agents.map((agent) => (
                    <button
                        key={`${keyPrefix}-${agent.id}`}
                        type="button"
                        className="wb-flow-add-item"
                        onClick={() =>
                            onPick({
                                id: agent.id,
                                kind: "agent",
                                name: agent.name,
                                color: agent.color,
                                iconKey: agent.iconKey,
                                role: agent.role,
                                type: agent.type,
                            })
                        }
                    >
                        <span
                            className="wb-flow-add-strip"
                            style={{
                                backgroundColor: agent.color || "var(--accent)",
                            }}
                        />
                        <span>{agent.name}</span>
                    </button>
                ))}
            </div>
        </div>
    );

    return (
        <div className="workbench-main-viewport">
            {/* ======================================================== */}
            {/* VIEW A: IDE (3 CỘT PILL CARD TÁCH RỜI)                   */}
            {/* ======================================================== */}
            {activeSubView === "ide" && (
                <div
                    className="workbench-three-col-layout"
                    style={{
                        gridTemplateColumns: isChatPaneOpen
                            ? `${filesWidth}px 3px minmax(280px, 1fr) 3px ${chatWidth}px`
                            : `${filesWidth}px 3px minmax(280px, 1fr)`,
                    }}
                >
                    {/* CỘT 1: FILES EXPLORER */}
                    <div className="wb-column-files-pane">
                        <div className="wb-pane-header-row">
                            <div className="wb-pane-title-group">
                                <Folder size={14} />
                                <strong>Files</strong>
                                {filesLoading && <Loader2 size={12} className="wb-spin" />}
                                <button
                                    type="button"
                                    className="btn-icon-ghost"
                                    title="Refresh"
                                    onClick={() => reloadFiles()}
                                >
                                    <RefreshCw size={12} />
                                </button>
                            </div>

                            <div className="wb-header-right-controls">
                                {filesLoading && (
                                    <span className="wb-syncing-pill">
                                        <RefreshCw size={11} className="wb-spin" />
                                        <span>Syncing</span>
                                    </span>
                                )}

                                <div className="wb-pane-more-relative">
                                    <button
                                        type="button"
                                        className="btn-icon-ghost"
                                        onClick={() => setIsFilesMenuOpen((prev) => !prev)}
                                    >
                                        <MoreVertical size={14} />
                                    </button>

                                    {isFilesMenuOpen && (
                                        <div className="wb-files-dropdown-menu">
                                            <button
                                                type="button"
                                                className="dropdown-menu-item"
                                                onClick={() => {
                                                    setIsFilesMenuOpen(false);
                                                    fileInputRef.current?.click();
                                                }}
                                            >
                                                <Upload size={14} />
                                                <span>Upload file</span>
                                            </button>
                                            <button
                                                type="button"
                                                className="dropdown-menu-item"
                                                onClick={() => {
                                                    setIsFilesMenuOpen(false);
                                                    setIsCreateFileOpen(true);
                                                }}
                                            >
                                                <Plus size={14} />
                                                <span>New file</span>
                                            </button>
                                            <button
                                                type="button"
                                                className="dropdown-menu-item with-caption"
                                                onClick={() => {
                                                    setIsFilesMenuOpen(false);
                                                    handleSyncToFolder();
                                                }}
                                            >
                                                <div className="item-title-row">
                                                    <FolderSync size={14} />
                                                    <span>Sync to local folder</span>
                                                </div>
                                                <small>
                                                    Picks a folder from your machine and uploads
                                                    every text file into this workspace.
                                                </small>
                                            </button>
                                            <button
                                                type="button"
                                                className="dropdown-menu-item"
                                                onClick={() => {
                                                    setIsFilesMenuOpen(false);
                                                    handleDownloadWorkspace();
                                                }}
                                            >
                                                <Download size={14} />
                                                <span>Download workspace</span>
                                            </button>
                                            <div className="dropdown-menu-divider" />
                                            <button
                                                type="button"
                                                className="dropdown-menu-item"
                                                onClick={() => {
                                                    setIsFilesMenuOpen(false);
                                                    reloadFiles();
                                                }}
                                            >
                                                <RefreshCw size={14} />
                                                <span>Refresh</span>
                                            </button>
                                            <button
                                                type="button"
                                                className="dropdown-menu-item"
                                                onClick={() => {
                                                    setIsFilesMenuOpen(false);
                                                    handleExpandAll();
                                                }}
                                            >
                                                {expandedFolders.size ? (
                                                    <ChevronsDownUp size={14} />
                                                ) : (
                                                    <ChevronsUpDown size={14} />
                                                )}
                                                <span>
                                                    {expandedFolders.size
                                                        ? "Collapse all"
                                                        : "Expand all"}
                                                </span>
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Bộ lọc file + mở modal tìm file theo tên/đường dẫn */}
                        <div className="wb-files-filter-row">
                            <button
                                type="button"
                                className="wb-files-search wb-files-search-trigger"
                                onClick={openFilePalette}
                                title="Search files by name or path (Ctrl+P)"
                            >
                                <Search size={12} />
                                <span>Search files...</span>
                            </button>
                            <CustomSelector
                                options={extensionOptions}
                                value={extensionFilter}
                                onChange={setExtensionFilter}
                                placeholder="Type"
                                className="wb-extension-selector"
                                portal
                            />
                        </div>

                        {isCreateFileOpen && (
                            <div className="wb-create-file-inline">
                                <input
                                    autoFocus
                                    type="text"
                                    placeholder="src/utils/helper.js"
                                    value={newFilePath}
                                    onChange={(event) => setNewFilePath(event.target.value)}
                                    onKeyDown={(event) => {
                                        if (event.key === "Enter") handleCreateFile();
                                        if (event.key === "Escape") setIsCreateFileOpen(false);
                                    }}
                                />
                                <button
                                    type="button"
                                    className="btn-wb-mini primary"
                                    disabled={creatingFile}
                                    onClick={handleCreateFile}
                                >
                                    {creatingFile ? "Creating..." : "Create"}
                                </button>
                                <button
                                    type="button"
                                    className="btn-wb-mini"
                                    onClick={() => setIsCreateFileOpen(false)}
                                >
                                    Cancel
                                </button>
                            </div>
                        )}

                        <input
                            ref={fileInputRef}
                            type="file"
                            multiple
                            hidden
                            onChange={handleUploadFiles}
                        />
                        <input
                            ref={folderInputRef}
                            type="file"
                            multiple
                            hidden
                            webkitdirectory=""
                            directory=""
                            onChange={handleUploadFiles}
                        />

                        {filteredTree.length ? (
                            <WorkbenchFileTree
                                nodes={filteredTree}
                                expanded={expandedFolders}
                                activePath={activeFile?.path}
                                {...treeHandlers}
                            />
                        ) : (
                            <div className="wb-files-empty-stage">
                                <Folder size={32} className="glyph-empty-folder" />
                                <span>
                                    {files.length
                                        ? "No files match this filter"
                                        : "No files found"}
                                </span>
                            </div>
                        )}
                    </div>

                    {/* Tay nầm kéo giãn cột Files ↔ Editor */}
                    <div
                        className="wb-col-resizer"
                        role="separator"
                        aria-orientation="vertical"
                        title="Drag to resize"
                        onPointerDown={startResize("files")}
                    />

                    {/* CỘT 2: EDITOR VIEWPORT */}
                    <div className="wb-column-editor-pane">
                        {/* Tab bar: pill các file đang mở */}
                        <div className="wb-editor-tabbar">
                            <div className="wb-editor-tabs" role="tablist" aria-label="Open files">
                                {openTabs.length === 0 && (
                                    <span className="wb-editor-tabs-empty">No file open</span>
                                )}
                                {openTabs.map((tab) => {
                                    const isActiveTab = activeFile?.id === tab.id;
                                    return (
                                        <div
                                            key={tab.id}
                                            className={`wb-editor-tab ${isActiveTab ? "is-active" : ""}`}
                                        >
                                            <button
                                                type="button"
                                                role="tab"
                                                aria-selected={isActiveTab}
                                                className="wb-editor-tab-main"
                                                title={tab.path}
                                                onClick={() => handleOpenFile(tab)}
                                            >
                                                {renderFileGlyph(tab)}
                                                <span className="wb-editor-tab-name">
                                                    {tab.name}
                                                </span>
                                                {isActiveTab && isDirty && (
                                                    <span
                                                        className="wb-dirty-dot"
                                                        title="Unsaved changes"
                                                    />
                                                )}
                                            </button>
                                            <button
                                                type="button"
                                                className="wb-editor-tab-close"
                                                title="Close tab"
                                                onClick={() => handleCloseTab(tab)}
                                            >
                                                <X size={11} />
                                            </button>
                                        </div>
                                    );
                                })}
                            </div>
                            <div className="wb-editor-tabbar-actions">
                                <button
                                    type="button"
                                    className="btn-icon-ghost"
                                    title="Search files (Ctrl+P)"
                                    onClick={openFilePalette}
                                >
                                    <Search size={14} />
                                </button>
                                <button
                                    type="button"
                                    className={`btn-icon-ghost ${
                                        isChatPaneOpen ? "is-active" : ""
                                    }`}
                                    title={
                                        isChatPaneOpen
                                            ? "Hide conversation panel"
                                            : "Show conversation panel"
                                    }
                                    onClick={() => setIsChatPaneOpen((open) => !open)}
                                >
                                    <PanelRight size={14} />
                                </button>
                            </div>
                        </div>

                        {/* File bar: tên file + hành động trên file đang mở */}
                        <div className="wb-editor-filebar">
                            <div className="wb-editor-filebar-name">
                                {renderFileGlyph(activeFile, 14)}
                                <span>{activeFile ? activeFile.name : "No file open"}</span>
                            </div>

                            {activeFile && (
                                <div className="wb-editor-filebar-actions">
                                    <button
                                        type="button"
                                        className="btn-icon-ghost"
                                        data-tooltip="Save file"
                                        data-shortcut="Mod+S"
                                        onClick={handleSaveFile}
                                        disabled={!isDirty || savingFile}
                                    >
                                        {savingFile ? (
                                            <Loader2 size={14} className="wb-spin" />
                                        ) : (
                                            <Save size={14} />
                                        )}
                                    </button>
                                    <button
                                        type="button"
                                        className="btn-icon-ghost"
                                        title="Reload from workspace"
                                        onClick={handleReloadFile}
                                    >
                                        <RotateCw size={14} />
                                    </button>

                                    {isMarkdownFile && (
                                        <>
                                            <button
                                                type="button"
                                                className={`btn-icon-ghost ${
                                                    editorMode === "preview" ? "is-active" : ""
                                                }`}
                                                title="Preview markdown"
                                                onClick={() => setEditorMode("preview")}
                                            >
                                                <Eye size={14} />
                                            </button>
                                            <button
                                                type="button"
                                                className={`btn-icon-ghost ${
                                                    editorMode === "code" ? "is-active" : ""
                                                }`}
                                                title="View code"
                                                onClick={() => setEditorMode("code")}
                                            >
                                                <CodeXml size={14} />
                                            </button>
                                        </>
                                    )}

                                    <button
                                        type="button"
                                        className="btn-icon-ghost"
                                        title="Attach this file to the chat"
                                        onClick={handleAttachToChat}
                                    >
                                        <AtSign size={14} />
                                    </button>
                                    <button
                                        type="button"
                                        className="btn-icon-ghost"
                                        title="Download file"
                                        onClick={handleDownloadFile}
                                    >
                                        <Download size={14} />
                                    </button>
                                    <button
                                        type="button"
                                        className="btn-icon-ghost danger"
                                        title="Delete file"
                                        onClick={handleDeleteFile}
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                </div>
                            )}
                        </div>

                        {activeFile ? (
                            <div className="wb-editor-surface">
                                {openingFileId && (
                                    <div className="wb-editor-opening" role="status">
                                        <Loader2 size={12} className="wb-spin" />
                                        <span>Opening file…</span>
                                    </div>
                                )}
                                {isDocumentFile ? (
                                    <WorkbenchFilePreview
                                        file={activeFile}
                                        content={draft}
                                        onReplaceFile={handleReplaceDocument}
                                    />
                                ) : isMarkdownFile && editorMode === "preview" ? (
                                    <div
                                        className="wb-md-preview md-preview"
                                        dangerouslySetInnerHTML={{
                                            __html: markdownPreviewHtml,
                                        }}
                                    />
                                ) : (
                                    <div className="wb-editor-body">
                                        <pre
                                            className="wb-code-gutter"
                                            ref={gutterRef}
                                            aria-hidden="true"
                                        >
                                            {gutterText}
                                        </pre>
                                        <div className="wb-code-layer">
                                            <pre
                                                className={`wb-code-highlight ${
                                                    highlightPending ? "is-pending" : ""
                                                }`}
                                                ref={preRef}
                                                aria-hidden="true"
                                            >
                                                <code
                                                    dangerouslySetInnerHTML={{
                                                        __html: `${highlightedCode}\n`,
                                                    }}
                                                />
                                            </pre>
                                            <textarea
                                                className={`wb-editor-textarea ${
                                                    highlightPending ? "is-plain" : ""
                                                }`}
                                                spellCheck={false}
                                                wrap="off"
                                                value={draft}
                                                onChange={(event) =>
                                                    setDraft(event.target.value)
                                                }
                                                onSelect={(event) =>
                                                    updateCursor(event.currentTarget)
                                                }
                                                onKeyUp={(event) =>
                                                    updateCursor(event.currentTarget)
                                                }
                                                onClick={(event) =>
                                                    updateCursor(event.currentTarget)
                                                }
                                                onScroll={handleEditorScroll}
                                                onKeyDown={(event) => {
                                                    if (
                                                        (event.ctrlKey || event.metaKey) &&
                                                        event.key === "s"
                                                    ) {
                                                        event.preventDefault();
                                                        handleSaveFile();
                                                        return;
                                                    }
                                                    // Tab chèn 2 space thay vì đổi focus
                                                    if (event.key === "Tab") {
                                                        event.preventDefault();
                                                        const el = event.target;
                                                        const start = el.selectionStart;
                                                        const end = el.selectionEnd;
                                                        const next = `${draft.slice(
                                                            0,
                                                            start,
                                                        )}  ${draft.slice(end)}`;
                                                        setDraft(next);
                                                        requestAnimationFrame(() => {
                                                            el.selectionStart = start + 2;
                                                            el.selectionEnd = start + 2;
                                                        });
                                                    }
                                                }}
                                            />
                                        </div>
                                    </div>
                                )}

                                {isDocumentFile ? (
                                    <div className="wb-editor-statusbar">
                                        <span className="wb-status-group">
                                            <span>{formatBytes(draftSizeBytes)}</span>
                                            <span className="wb-status-lang">
                                                {(activeDocumentKind || "binary").toUpperCase()}
                                            </span>
                                        </span>
                                    </div>
                                ) : (
                                    <div className="wb-editor-statusbar">
                                        <span className="wb-status-group">
                                            <span>
                                                Ln {cursor.line}, Col {cursor.col}
                                            </span>
                                            <span>{draftLineCount} lines</span>
                                            <span>{formatBytes(draftSizeBytes)}</span>
                                            {isDirty && (
                                                <span className="wb-status-dirty">Edited</span>
                                            )}
                                        </span>
                                        <span className="wb-status-group">
                                            <span>UTF-8</span>
                                            <span>LF</span>
                                            <span className="wb-status-lang">
                                                {languageLabel}
                                            </span>
                                        </span>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="wb-editor-empty-stage">
                                <FileText size={32} className="glyph-empty-file" />
                                <span>Select a file to view its contents</span>
                            </div>
                        )}
                    </div>

                    {isChatPaneOpen && (
                        <>
                            {/* Tay nầm kéo giãn cột Editor ↔ Chat */}
                            <div
                                className="wb-col-resizer"
                                role="separator"
                                aria-orientation="vertical"
                                title="Drag to resize"
                                onPointerDown={startResize("chat")}
                            />

                            {/* CỘT 3: CHAT CONTROLS */}
                            {renderChatPanel({ isStandalone: false })}
                        </>
                    )}
                </div>
            )}

            {/* ======================================================== */}
            {/* VIEW A2: CHAT (TÁCH RA TỪ CỘT 3 IDE)                     */}
            {/* ======================================================== */}
            {activeSubView === "chat" && (
                <div className="wb-chat-only-layout">{renderChatPanel({ isStandalone: true })}</div>
            )}

            {/* ======================================================== */}
            {/* VIEW B: CANVAS (WORKFLOW / AGENT BOARD)                  */}
            {/* ======================================================== */}
            {activeSubView === "canvas" && (
                <div className={`wb-canvas-page ${isCanvasRailVisible ? "" : "rail-hidden"}`}>
                    {isCanvasRailVisible && (
                        <aside className="wb-canvas-rail">
                            <div className="wb-canvas-tabs">
                                <button
                                    type="button"
                                    className={`wb-canvas-tab ${
                                        canvasSidebarTab === "workflows" ? "active" : ""
                                    }`}
                                    onClick={() => setCanvasSidebarTab("workflows")}
                                >
                                    WORKFLOWS
                                </button>
                                <button
                                    type="button"
                                    className={`wb-canvas-tab ${
                                        canvasSidebarTab === "agents" ? "active" : ""
                                    }`}
                                    onClick={() => setCanvasSidebarTab("agents")}
                                >
                                    AGENTS
                                </button>
                            </div>

                            <div className="wb-canvas-filter">
                                <Search size={13} />
                                <input
                                    type="text"
                                    placeholder="Filter…"
                                    value={canvasFilter}
                                    onChange={(event) => setCanvasFilter(event.target.value)}
                                />
                            </div>

                            <div className="wb-canvas-list">
                                {canvasSidebarTab === "agents" && (
                                    <>
                                        <span className="wb-canvas-group-label">FLOW</span>
                                        <div
                                            className="wb-canvas-item wb-canvas-item-flow"
                                            style={{ "--item-color": CANVAS_PARALLEL_ITEM.color }}
                                            draggable
                                            onDragStart={(event) =>
                                                handleCanvasDragStart(event, CANVAS_PARALLEL_ITEM)
                                            }
                                            title="Drag Parallel onto the grid"
                                        >
                                            <span className="wb-canvas-item-strip" />
                                            <span className="wb-canvas-item-icon">
                                                <GitBranch size={14} />
                                            </span>
                                            <span className="wb-canvas-item-body">
                                                <strong>{CANVAS_PARALLEL_ITEM.name}</strong>
                                                <small>Fan-out</small>
                                            </span>
                                        </div>
                                    </>
                                )}

                                <span className="wb-canvas-group-label">BUILT-IN</span>
                                {filteredCanvasItems.length ? (
                                    filteredCanvasItems.map((item) => {
                                        const ItemIcon = canvasIconFor({
                                            ...item,
                                            kind: canvasSidebarTab,
                                        });
                                        const stepCount = String(item.stepsSummary || "")
                                            .split("→")
                                            .filter(Boolean).length;
                                        return (
                                            <div
                                                key={item.id}
                                                className={`wb-canvas-item ${
                                                    selectedWorkflowId === item.id ? "active" : ""
                                                }`}
                                                style={{
                                                    "--item-color": item.color || "var(--accent)",
                                                }}
                                                draggable
                                                onDragStart={(event) =>
                                                    handleCanvasDragStart(event, item)
                                                }
                                                onClick={
                                                    canvasSidebarTab === "agents"
                                                        ? undefined
                                                        : () => handleCanvasAdd(item)
                                                }
                                                title={`Drag ${item.name} onto the grid`}
                                            >
                                                <span className="wb-canvas-item-strip" />
                                                <span className="wb-canvas-item-icon">
                                                    <ItemIcon size={14} />
                                                </span>
                                                <span className="wb-canvas-item-body">
                                                    <strong>{item.name}</strong>
                                                    <small>
                                                        {canvasSidebarTab === "workflows"
                                                            ? `${stepCount} nodes`
                                                            : item.type === "BUILT_IN"
                                                              ? "built-in agent"
                                                              : "project agent"}
                                                    </small>
                                                </span>
                                            </div>
                                        );
                                    })
                                ) : (
                                    <div className="wb-canvas-empty">
                                        No {canvasSidebarTab} match “{canvasFilter}”.
                                    </div>
                                )}
                            </div>

                            {canvasSidebarTab === "agents" && (
                                <div className="wb-canvas-rail-foot">
                                    <button
                                        type="button"
                                        className="wb-canvas-new-agent"
                                        onClick={() => setIsNewAgentOpen(true)}
                                    >
                                        <Plus size={13} />
                                        <span>New Agent</span>
                                    </button>
                                </div>
                            )}
                        </aside>
                    )}

                    <section className="wb-canvas-stage">
                        <div className="wb-canvas-topbar">
                            <div className="wb-canvas-topbar-left">
                                <button
                                    type="button"
                                    className="wb-canvas-icon-btn"
                                    title={isCanvasRailVisible ? "Hide sidebar" : "Show sidebar"}
                                    onClick={() => setIsCanvasRailVisible((visible) => !visible)}
                                >
                                    <PanelsTopLeft size={15} />
                                </button>
                                <span className={`wb-canvas-ready ${canvasRunStatus}`}>
                                    {canvasRunStatus === "running" ? (
                                        <Loader2 size={13} className="wb-spin" />
                                    ) : (
                                        <CheckCircle2 size={13} />
                                    )}
                                    {canvasRunStatus === "running" ? "Running" : "Ready"}
                                </span>
                                <button
                                    type="button"
                                    className="wb-canvas-run-btn"
                                    onClick={handleCanvasRun}
                                >
                                    <Play size={11} />
                                    <span>Run</span>
                                </button>
                                <span className="wb-canvas-time">
                                    <CheckCircle2 size={12} />
                                    {canvasTimestamp}
                                </span>
                            </div>
                            <div className="wb-canvas-topbar-right">
                                <button
                                    type="button"
                                    className="wb-canvas-save-btn"
                                    onClick={handleCanvasSave}
                                >
                                    <Save size={12} />
                                    <span>Save</span>
                                </button>
                                <button
                                    type="button"
                                    className="wb-canvas-template-btn"
                                    onClick={handleCanvasSaveTemplate}
                                >
                                    Save as Template
                                </button>
                                <button
                                    type="button"
                                    className="wb-canvas-icon-btn"
                                    title="Toggle configure panel"
                                    onClick={() => {
                                        if (selectedCanvasNodeKey) {
                                            setSelectedCanvasNodeKey(null);
                                            return;
                                        }
                                        const key = canvasNodes[0]?.key || null;
                                        setSelectedCanvasNodeKey(key);
                                        setSelectedCanvasNodeKeys(key ? [key] : []);
                                    }}
                                >
                                    <PanelRight size={15} />
                                </button>
                            </div>
                        </div>

                        <div
                            ref={canvasGridRef}
                            className={`wb-canvas-grid ${canvasDragOver ? "drop-active" : ""} ${
                                canvasPanning ? "is-panning" : ""
                            }`}
                            style={{
                                backgroundSize: `${CANVAS_GRID * canvasZoom}px ${
                                    CANVAS_GRID * canvasZoom
                                }px`,
                                backgroundPosition: `${canvasPan.x - (CANVAS_GRID / 2) * canvasZoom}px ${
                                    canvasPan.y - (CANVAS_GRID / 2) * canvasZoom
                                }px`,
                            }}
                            onDragOver={(event) => {
                                event.preventDefault();
                                setCanvasDragOver(true);
                            }}
                            onDragLeave={() => setCanvasDragOver(false)}
                            onDrop={handleCanvasDrop}
                            onPointerDown={handleCanvasPointerDown}
                            onPointerMove={handleCanvasPointerMove}
                            onPointerUp={handleCanvasPointerEnd}
                            onPointerCancel={handleCanvasPointerEnd}
                        >
                            <div
                                className="wb-canvas-world"
                                style={{
                                    transform: `translate(${canvasPan.x}px, ${canvasPan.y}px) scale(${canvasZoom})`,
                                }}
                            >
                                <svg
                                    className="wb-flow-edges"
                                    width="6000"
                                    height="6000"
                                    aria-hidden="true"
                                >
                                    {canvasEdges.map((edge) => {
                                        const from = canvasNodeMap.get(edge.from);
                                        const to = canvasNodeMap.get(edge.to);
                                        if (!from || !to) return null;
                                        const x1 = from.x + CANVAS_NODE_WIDTH / 2;
                                        const y1 = from.y + CANVAS_NODE_HEIGHT;
                                        const x2 = to.x + CANVAS_NODE_WIDTH / 2;
                                        const y2 = to.y;
                                        const bend = Math.max(36, Math.abs(y2 - y1) * 0.45);
                                        return (
                                            <path
                                                key={edge.id}
                                                className="wb-flow-edge"
                                                d={`M ${x1} ${y1} C ${x1} ${y1 + bend}, ${
                                                    x2
                                                } ${y2 - bend}, ${x2} ${y2}`}
                                            />
                                        );
                                    })}
                                </svg>

                                {canvasNodes.length ? (
                                    canvasNodes.map((node) => {
                                        const label =
                                            node.config?.label || node.name || "Agent";
                                        return (
                                            <div
                                                key={node.key}
                                                className={`wb-flow-node ${
                                                    selectedCanvasNodeKeys.includes(node.key)
                                                        ? "is-selected"
                                                        : ""
                                                } ${
                                                    draggingCanvasNodeKey === node.key
                                                        ? "is-dragging"
                                                        : ""
                                                } ${
                                                    canvasAddStepFor === node.key
                                                        ? "is-add-step-open"
                                                        : ""
                                                } ${
                                                    canvasConnectTargetKey === node.key
                                                        ? "is-link-target"
                                                        : ""
                                                }`}
                                                data-node-key={node.key}
                                                style={{
                                                    left: `${node.x}px`,
                                                    top: `${node.y}px`,
                                                    "--node-color":
                                                        node.color || "var(--accent)",
                                                }}
                                                onPointerDown={(event) =>
                                                    handleCanvasNodePointerDown(event, node)
                                                }
                                                onPointerMove={handleCanvasNodePointerMove}
                                                onPointerUp={handleCanvasNodePointerEnd}
                                                onPointerCancel={handleCanvasNodePointerEnd}
                                            >
                                                <span className="wb-flow-handle in" />
                                                <span
                                                    className="wb-flow-handle-label in"
                                                    aria-hidden="true"
                                                >
                                                    <ArrowDownToLine size={10} />
                                                    <span>IN</span>
                                                </span>
                                                <div className="wb-flow-node-card">
                                                    <span className="wb-flow-node-accent" />
                                                    <div className="wb-flow-node-main">
                                                        <div className="wb-flow-node-head">
                                                            <span className="wb-flow-node-icon">
                                                                <ArrowRightLeft size={14} />
                                                            </span>
                                                            <strong>{label}</strong>
                                                            <span className="wb-flow-node-badges">
                                                                <span className="wb-flow-badge sparkle">
                                                                    <Sparkles size={10} />
                                                                </span>
                                                                <span className="wb-flow-badge shield">
                                                                    <Shield size={10} />
                                                                    <b>1</b>
                                                                </span>
                                                            </span>
                                                            <button
                                                                type="button"
                                                                className="wb-flow-node-play"
                                                                title="Run this step"
                                                                onClick={(event) => {
                                                                    event.stopPropagation();
                                                                    showToast(
                                                                        `Running ${label}...`,
                                                                        "success",
                                                                    );
                                                                }}
                                                            >
                                                                <Play size={11} />
                                                            </button>
                                                        </div>
                                                    </div>
                                                    <div className="wb-flow-node-foot">
                                                        <span>
                                                            {node.config?.instructions
                                                                ? "custom instructions"
                                                                : "(default)"}
                                                        </span>
                                                        <button
                                                            type="button"
                                                            className="wb-flow-node-remove"
                                                            title="Remove from canvas"
                                                            onClick={(event) => {
                                                                event.stopPropagation();
                                                                removeCanvasNode(node.key);
                                                            }}
                                                        >
                                                            <X size={11} />
                                                        </button>
                                                    </div>
                                                </div>
                                                <span
                                                    className="wb-flow-handle out"
                                                    role="button"
                                                    tabIndex={-1}
                                                    title="Drag to connect to another agent"
                                                    onPointerDown={(event) =>
                                                        handleCanvasConnectStart(event, node)
                                                    }
                                                    onPointerMove={
                                                        handleCanvasPointerMove
                                                    }
                                                    onPointerUp={handleCanvasPointerEnd}
                                                    onPointerCancel={
                                                        handleCanvasPointerEnd
                                                    }
                                                />
                                                <div className="wb-flow-tail">
                                                    <span
                                                        className="wb-flow-handle-label out"
                                                        aria-hidden="true"
                                                    >
                                                        <ArrowDownFromLine size={10} />
                                                        <span>OUT</span>
                                                    </span>
                                                    <button
                                                        type="button"
                                                        className="wb-flow-add"
                                                        title="Add next step"
                                                        onClick={(event) => {
                                                            event.stopPropagation();
                                                            setCanvasFreeAdd(null);
                                                            setCanvasAddStepFor((prev) =>
                                                                prev === node.key
                                                                    ? null
                                                                    : node.key,
                                                            );
                                                        }}
                                                    >
                                                        <Plus size={13} />
                                                    </button>
                                                </div>

                                                {canvasAddStepFor === node.key &&
                                                    renderCanvasAddMenu({
                                                        onPick: (item) =>
                                                            handleCanvasAddNextStep(node, item),
                                                        keyPrefix: node.key,
                                                    })}
                                            </div>
                                        );
                                    })
                                ) : (
                                    <div className="wb-canvas-hint">
                                        <Layers size={26} />
                                        <span>
                                            Drag agents from the toolbox to get started
                                        </span>
                                        <small>
                                            Each agent has an input and an output handle.
                                        </small>
                                    </div>
                                )}

                                {canvasConnecting &&
                                    (() => {
                                        const from = canvasNodeMap.get(
                                            canvasConnecting.fromKey,
                                        );
                                        if (!from) return null;
                                        const x1 = from.x + CANVAS_NODE_WIDTH / 2;
                                        const y1 = from.y + CANVAS_NODE_HEIGHT;
                                        const x2 = canvasConnecting.x;
                                        const y2 = canvasConnecting.y;
                                        const bend = Math.max(
                                            36,
                                            Math.abs(y2 - y1) * 0.45,
                                        );
                                        return (
                                            <svg
                                                className="wb-flow-edges wb-flow-edges-live"
                                                width="6000"
                                                height="6000"
                                                aria-hidden="true"
                                            >
                                                <path
                                                    className="wb-flow-edge is-connecting"
                                                    d={`M ${x1} ${y1} C ${x1} ${
                                                        y1 + bend
                                                    }, ${x2} ${y2 - bend}, ${x2} ${y2}`}
                                                />
                                            </svg>
                                        );
                                    })()}

                                {canvasFreeAdd &&
                                    renderCanvasAddMenu({
                                        onPick: (item) =>
                                            handleCanvasAddAtPoint(canvasFreeAdd, item),
                                        keyPrefix: `free-${canvasFreeAdd.fromKey}`,
                                        className: "is-free",
                                        style: {
                                            left: `${canvasFreeAdd.x}px`,
                                            top: `${canvasFreeAdd.y + 14}px`,
                                        },
                                    })}
                            </div>

                            <div className="wb-canvas-tools">
                                <button
                                    type="button"
                                    title="Zoom in"
                                    onClick={() =>
                                        setCanvasZoom((zoom) =>
                                            Math.min(1.6, Number((zoom + 0.1).toFixed(2))),
                                        )
                                    }
                                >
                                    <ZoomIn size={14} />
                                </button>
                                <button
                                    type="button"
                                    title="Zoom out"
                                    onClick={() =>
                                        setCanvasZoom((zoom) =>
                                            Math.max(0.5, Number((zoom - 0.1).toFixed(2))),
                                        )
                                    }
                                >
                                    <ZoomOut size={14} />
                                </button>
                                <button
                                    type="button"
                                    title="Reset view"
                                    onClick={() => {
                                        setCanvasZoom(1);
                                        setCanvasPan({ x: 0, y: 0 });
                                    }}
                                >
                                    <RotateCcw size={13} />
                                </button>
                                <button
                                    type="button"
                                    className="danger"
                                    title="Clear canvas"
                                    onClick={() => {
                                        setCanvasNodes([]);
                                        setCanvasEdges([]);
                                        setSelectedCanvasNodeKey(null);
                                        setSelectedCanvasNodeKeys([]);
                                        setCanvasAddStepFor(null);
                                        setCanvasFreeAdd(null);
                                    }}
                                >
                                    <Trash2 size={13} />
                                </button>
                            </div>
                        </div>

                        <div
                            className={`wb-canvas-messages ${
                                isCanvasMessagesOpen ? "open" : ""
                            }`}
                        >
                            <button
                                type="button"
                                className="wb-canvas-messages-toggle"
                                onClick={() => setIsCanvasMessagesOpen((open) => !open)}
                            >
                                <MessageSquare size={13} />
                                <span>Messages</span>
                                {isCanvasMessagesOpen ? (
                                    <ChevronDown size={13} />
                                ) : (
                                    <ChevronUp size={13} />
                                )}
                            </button>
                            {isCanvasMessagesOpen && (
                                <div className="wb-canvas-messages-body">
                                    {canvasRunLog ? (
                                        <p className="wb-canvas-message-line">
                                            <CheckCircle2 size={13} />
                                            {canvasRunLog}
                                        </p>
                                    ) : (
                                        <div className="wb-canvas-messages-empty">
                                            <Layers size={28} />
                                            <strong>No workflow run yet</strong>
                                            <span>
                                                Click Run to start the workflow and see output
                                                here
                                            </span>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </section>

                    {selectedCanvasNode && (
                        <aside className="wb-flow-config">
                            <div className="wb-flow-config-head">
                                <div>
                                    <h3>Configure Agent</h3>
                                    <span className="wb-flow-config-id">
                                        {selectedCanvasSlug}
                                    </span>
                                </div>
                                <button
                                    type="button"
                                    className="wb-flow-config-close"
                                    title="Close configure panel"
                                    onClick={() => setSelectedCanvasNodeKey(null)}
                                >
                                    <X size={16} />
                                </button>
                            </div>

                            <div className="wb-flow-config-body">
                                <div className="wb-flow-field">
                                    <label htmlFor="wb-flow-label">Label</label>
                                    <input
                                        id="wb-flow-label"
                                        type="text"
                                        value={selectedCanvasNode.config?.label || ""}
                                        onChange={(event) =>
                                            updateCanvasNodeConfig(selectedCanvasNode.key, {
                                                label: event.target.value,
                                            })
                                        }
                                    />
                                </div>

                                <div className="wb-flow-field">
                                    <div className="wb-flow-field-head">
                                        <label htmlFor="wb-flow-instructions">
                                            Instructions
                                        </label>
                                        <Maximize2 size={12} />
                                    </div>
                                    <textarea
                                        id="wb-flow-instructions"
                                        rows={3}
                                        placeholder="Click to add instructions"
                                        value={selectedCanvasNode.config?.instructions || ""}
                                        onChange={(event) =>
                                            updateCanvasNodeConfig(selectedCanvasNode.key, {
                                                instructions: event.target.value,
                                            })
                                        }
                                    />
                                </div>

                                <div className="wb-flow-field">
                                    <label>Model</label>
                                    <CustomSelector
                                        className="wb-flow-selector"
                                        options={[
                                            {
                                                value: "",
                                                label: "Inherit workspace model",
                                            },
                                            ...modelOptions.filter((option) => option.value),
                                        ]}
                                        value={selectedCanvasNode.config?.model || ""}
                                        placeholder="Inherit workspace model"
                                        portal
                                        onChange={(value) =>
                                            updateCanvasNodeConfig(selectedCanvasNode.key, {
                                                model: value,
                                            })
                                        }
                                    />
                                </div>

                                <label className="wb-flow-check">
                                    <input
                                        type="checkbox"
                                        checked={
                                            selectedCanvasNode.config?.compactAfterRun !== false
                                        }
                                        onChange={(event) =>
                                            updateCanvasNodeConfig(selectedCanvasNode.key, {
                                                compactAfterRun: event.target.checked,
                                            })
                                        }
                                    />
                                    <span>
                                        <strong>Compact after run</strong>
                                        <small>
                                            Summarize context after this step to free up token
                                            space for the next node
                                        </small>
                                    </span>
                                    <Sparkles size={13} />
                                </label>

                                <label className="wb-flow-check">
                                    <input
                                        type="checkbox"
                                        checked={
                                            selectedCanvasNode.config?.selfVerify !== false
                                        }
                                        onChange={(event) =>
                                            updateCanvasNodeConfig(selectedCanvasNode.key, {
                                                selfVerify: event.target.checked,
                                            })
                                        }
                                    />
                                    <span>
                                        <strong>Self-verify before handoff</strong>
                                        <small>
                                            Review output completeness before passing to the
                                            next step
                                        </small>
                                    </span>
                                    <Shield size={13} />
                                </label>

                                <div className="wb-flow-field wb-flow-field-inline">
                                    <label htmlFor="wb-flow-rounds">Max rounds</label>
                                    <input
                                        id="wb-flow-rounds"
                                        type="number"
                                        min={1}
                                        max={9}
                                        value={selectedCanvasNode.config?.maxRounds ?? 1}
                                        onChange={(event) =>
                                            updateCanvasNodeConfig(selectedCanvasNode.key, {
                                                maxRounds: Number(event.target.value) || 1,
                                            })
                                        }
                                    />
                                </div>

                                <div className="wb-flow-section">
                                    <h4>Permissions</h4>
                                    <p>
                                        Overrides this agent's default permissions for this step.
                                    </p>
                                    <label htmlFor="wb-flow-permission">
                                        Permission preset
                                    </label>
                                    <select
                                        id="wb-flow-permission"
                                        value={
                                            selectedCanvasNode.config?.permissionPreset ||
                                            "inherit"
                                        }
                                        onChange={(event) =>
                                            updateCanvasNodeConfig(selectedCanvasNode.key, {
                                                permissionPreset: event.target.value,
                                            })
                                        }
                                    >
                                        <option value="inherit">Inherit agent default</option>
                                        <option value="full">Full access</option>
                                        <option value="scoped">Scoped edits</option>
                                        <option value="read">Read-only</option>
                                    </select>
                                    <small>Inherits this agent's default permissions.</small>
                                </div>

                                <div className="wb-flow-section">
                                    <h4>Context Files</h4>
                                    <p>Type @ to search and add files for context</p>
                                    <button
                                        type="button"
                                        className="wb-flow-outline-btn"
                                        onClick={() =>
                                            showToast(
                                                "Use @ in the composer to add background files.",
                                                "info",
                                            )
                                        }
                                    >
                                        Add File
                                    </button>
                                </div>

                                <div className="wb-flow-section">
                                    <h4>File Attachments</h4>
                                    <button
                                        type="button"
                                        className="wb-flow-outline-btn"
                                        onClick={() =>
                                            showToast(
                                                "Attach files from the composer with the paperclip.",
                                                "info",
                                            )
                                        }
                                    >
                                        <Paperclip size={12} />
                                        Attach files
                                    </button>
                                </div>
                            </div>

                            <div className="wb-flow-config-foot">
                                <button
                                    type="button"
                                    className="wb-flow-run-step"
                                    onClick={() =>
                                        showToast(
                                            `Running ${
                                                selectedCanvasNode.config?.label ||
                                                selectedCanvasNode.name
                                            }...`,
                                            "success",
                                        )
                                    }
                                >
                                    <Play size={12} />
                                    Run This Step
                                </button>
                                <button
                                    type="button"
                                    className="wb-flow-delete"
                                    onClick={() => removeCanvasNode(selectedCanvasNode.key)}
                                >
                                    <Trash2 size={13} />
                                    Delete Agent
                                </button>
                            </div>
                        </aside>
                    )}

                    <CreateAgentModal
                        isOpen={isNewAgentOpen}
                        projectId={projectId}
                        onClose={() => setIsNewAgentOpen(false)}
                        onCreated={handleCanvasAgentCreated}
                    />
                </div>
            )}

            {/* ======================================================== */}
            {/* VIEW D: CHANGES (FILES CHANGED + DIFF VIEWER)            */}
            {/* ======================================================== */}
            {activeSubView === "changes" && (
                <div className="wb-changes-page">
                    <aside className="wb-changes-files-pane">
                        <div className="wb-changes-pane-head">
                            <div className="wb-pane-title-group">
                                <GitCompare size={14} />
                                <strong>Files changed</strong>
                                <span className="wb-changes-ratio">
                                    {changedFiles.length}/{changedFiles.length}
                                </span>
                            </div>
                            <button
                                type="button"
                                className="btn-icon-ghost"
                                title="Refresh"
                                onClick={() => reloadFiles()}
                            >
                                <RefreshCw size={13} />
                            </button>
                        </div>

                        <div className="wb-changes-filter-row">
                            <span className="wb-changes-filter-pill">All</span>
                            <span className="wb-diffstat-add">+{changesAddTotal}</span>
                            <span className="wb-diffstat-del">−0</span>
                        </div>

                        <div className="wb-changes-file-list">
                            {changedFiles.length ? (
                                changedFiles.map((file) => (
                                    <button
                                        key={file.id}
                                        type="button"
                                        className={`wb-changes-file ${
                                            changeFile?.id === file.id ? "active" : ""
                                        }`}
                                        onClick={() => handleSelectChangeFile(file)}
                                        title={file.path}
                                    >
                                        <CheckCircle2
                                            size={13}
                                            className="wb-change-check"
                                            aria-hidden="true"
                                        />
                                        <span className="wb-change-badge">M</span>
                                        <span className="wb-change-path">{file.path}</span>
                                    </button>
                                ))
                            ) : (
                                <div className="wb-changes-empty">
                                    <GitCompare size={22} />
                                    <span>No local changes yet</span>
                                    <small>Files you edit in the IDE show up here.</small>
                                </div>
                            )}
                        </div>

                        <div className="wb-changes-pane-foot">
                            <button
                                type="button"
                                className="btn-wb-mini"
                                onClick={handleDownloadWorkspace}
                            >
                                <Download size={12} />
                                <span>Download workspace</span>
                            </button>
                        </div>
                    </aside>

                    <section className="wb-diff-pane">
                        <div className="wb-diff-head">
                            <div className="wb-pane-title-group">
                                <FileText size={14} />
                                <span className="wb-diff-path">
                                    {changeFile?.path || "Select a file to view its changes"}
                                </span>
                            </div>
                            <div className="wb-header-right-controls">
                                {changeFile && (
                                    <>
                                        <span className="wb-diffstat-add">
                                            +{changeFile.lineCount || changeLines.length}
                                        </span>
                                        <span className="wb-diffstat-del">−0</span>
                                        <button
                                            type="button"
                                            className="btn-wb-mini"
                                            onClick={() => handleOpenFileFromView(changeFile)}
                                        >
                                            <Pencil size={12} />
                                            <span>Edit</span>
                                        </button>
                                    </>
                                )}
                            </div>
                        </div>

                        <div className="wb-diff-body">
                            {changeLoading ? (
                                <div className="wb-view-empty-stage">
                                    <Loader2 size={22} className="wb-spin" />
                                    <span>Loading diff…</span>
                                </div>
                            ) : changeFile ? (
                                <>
                                    <div className="wb-diff-fileheader">
                                        <span className="wb-diff-hunk">
                                            @@ {changeFile.path} @@
                                        </span>
                                        <span className="wb-diff-filemeta">
                                            {changeFile.language} ·{" "}
                                            {formatBytes(changeFile.sizeBytes)} · edited{" "}
                                            {formatRelative(changeFile.updatedAt)}
                                        </span>
                                    </div>
                                    <div className="wb-diff-lines">
                                        {changeLines.map((line, index) => (
                                            <div
                                                key={`diff-${index}`}
                                                className="wb-diff-line added"
                                            >
                                                <span className="wb-diff-ln">{index + 1}</span>
                                                <span className="wb-diff-sign">+</span>
                                                <code>{line || " "}</code>
                                            </div>
                                        ))}
                                    </div>
                                </>
                            ) : (
                                <div className="wb-view-empty-stage">
                                    <GitCompare size={30} />
                                    <span>Pick a file to see its changes</span>
                                    <small>
                                        Every file you edited in the IDE is listed on the left.
                                    </small>
                                </div>
                            )}
                        </div>
                    </section>
                </div>
            )}

            {/* VIEW E: GALAXY (BẢN ĐỒ CHÒM SAO CỦA WORKSPACE)           */}
            {/* ======================================================== */}
            {activeSubView === "galaxy" && (
                <WorkbenchGalaxy
                    files={files}
                    onOpenFile={handleOpenFileFromView}
                    onRefresh={() => reloadFiles()}
                />
            )}

            {/* ======================================================== */}
            {/* VIEW F: PREVIEW (RENDER MARKDOWN / APP PREVIEW STAGE)    */}
            {/* ======================================================== */}
            {activeSubView === "preview" && (
                <div className="wb-preview-page">
                    <aside className="wb-preview-rail">
                        <div className="wb-rail-header-row">
                            <BookOpen size={14} />
                            <strong>Markdown</strong>
                            <span className="wb-rail-count">{markdownFiles.length}</span>
                        </div>
                        <div className="wb-rail-list">
                            {markdownFiles.length ? (
                                markdownFiles.map((file) => (
                                    <button
                                        key={file.id}
                                        type="button"
                                        className={`wb-preview-item ${
                                            previewFile?.id === file.id ? "active" : ""
                                        }`}
                                        onClick={() => handlePreviewFile(file)}
                                        title={file.path}
                                    >
                                        <FileText size={13} />
                                        <span>{file.name}</span>
                                    </button>
                                ))
                            ) : (
                                <div className="convo-empty-text">
                                    No markdown files in this workspace yet.
                                </div>
                            )}
                        </div>
                    </aside>

                    <section className="wb-preview-stage">
                        <div className="wb-preview-topbar">
                            <div className="wb-pane-title-group">
                                <Globe size={14} />
                                <strong>{previewFile?.name || "Preview"}</strong>
                            </div>
                            <div className="wb-header-right-controls">
                                {previewFile && (
                                    <>
                                        <button
                                            type="button"
                                            className={`wb-preview-tab ${
                                                previewRaw ? "" : "active"
                                            }`}
                                            onClick={() => setPreviewRaw(false)}
                                        >
                                            Preview
                                        </button>
                                        <button
                                            type="button"
                                            className={`wb-preview-tab ${
                                                previewRaw ? "active" : ""
                                            }`}
                                            onClick={() => setPreviewRaw(true)}
                                        >
                                            Raw
                                        </button>
                                        <button
                                            type="button"
                                            className="btn-wb-mini"
                                            onClick={() => handleOpenFileFromView(previewFile)}
                                        >
                                            <Pencil size={12} />
                                            <span>Edit</span>
                                        </button>
                                    </>
                                )}
                            </div>
                        </div>

                        <div className="wb-preview-body">
                            {previewLoading ? (
                                <div className="wb-view-empty-stage">
                                    <Loader2 size={24} className="wb-spin" />
                                    <span>Loading file…</span>
                                </div>
                            ) : previewFile && !previewRaw ? (
                                <div
                                    className="wb-md-render md-preview"
                                    dangerouslySetInnerHTML={{ __html: previewHtml }}
                                />
                            ) : previewFile && previewRaw ? (
                                <pre className="wb-md-raw">{previewFile.content}</pre>
                            ) : (
                                <div className="wb-preview-empty">
                                    <Globe size={44} className="wb-preview-globe" />
                                    <strong>No running apps detected</strong>
                                    <button
                                        type="button"
                                        className="btn-preview-run"
                                        onClick={handleRunPreview}
                                    >
                                        <Play size={13} />
                                        <span>Run App</span>
                                    </button>
                                    <p>
                                        Renders markdown from this workspace. Pick a file on the
                                        left, or run the app to preview it here.
                                    </p>
                                </div>
                            )}
                        </div>
                    </section>
                </div>
            )}

            {isFilePaletteOpen &&
                createPortal(
                    <div
                        className="wb-file-palette-overlay"
                        role="presentation"
                        onMouseDown={(event) => {
                            if (event.target === event.currentTarget) closeFilePalette();
                        }}
                    >
                        <div
                            ref={filePaletteRef}
                            className="wb-file-palette"
                            role="dialog"
                            aria-modal="true"
                            aria-label="Search files"
                        >
                            <div className="wb-file-palette-search">
                                <Search size={16} />
                                <input
                                    ref={filePaletteInputRef}
                                    type="text"
                                    value={filePaletteQuery}
                                    placeholder="Search files by name or path..."
                                    onChange={(event) => {
                                        setFilePaletteQuery(event.target.value);
                                        setFilePaletteIndex(0);
                                    }}
                                    onKeyDown={handleFilePaletteKeyDown}
                                />
                                <button
                                    type="button"
                                    className="wb-file-palette-close"
                                    onClick={closeFilePalette}
                                    aria-label="Close search"
                                >
                                    <X size={16} />
                                </button>
                            </div>

                            <div className="wb-file-palette-list">
                                {filesLoading && !files.length ? (
                                    <div className="wb-file-palette-state">
                                        <Loader2 size={16} className="wb-spin" />
                                        <span>Loading workspace files...</span>
                                    </div>
                                ) : paletteFiles.length === 0 ? (
                                    <div className="wb-file-palette-state">
                                        <span>
                                            {files.length
                                                ? `No files match “${filePaletteQuery.trim()}”`
                                                : "No files found in this workspace"}
                                        </span>
                                    </div>
                                ) : (
                                    paletteFiles.map((file, index) => (
                                        <button
                                            key={file.id}
                                            type="button"
                                            data-palette-index={index}
                                            className={`wb-file-palette-item ${
                                                index === filePaletteIndex ? "is-active" : ""
                                            }`}
                                            onMouseEnter={() => setFilePaletteIndex(index)}
                                            onClick={() => handleFilePaletteSelect(file)}
                                        >
                                            <span className="wb-file-palette-icon">
                                                {renderFileGlyph(file, 15)}
                                            </span>
                                            <span className="wb-file-palette-name">
                                                {file.name}
                                            </span>
                                            <span className="wb-file-palette-path">
                                                {file.path}
                                            </span>
                                        </button>
                                    ))
                                )}
                            </div>
                        </div>
                    </div>,
                    document.body,
                )}
            {fileActionMenu &&
                createPortal(
                    <div
                        ref={fileActionMenuRef}
                        className="wb-files-dropdown-menu wb-tree-action-menu"
                        style={{
                            left: fileActionMenu.left,
                            top: fileActionMenu.top,
                            maxHeight: fileActionMenu.maxHeight,
                        }}
                        role="menu"
                        aria-label={`Actions for ${fileActionMenu.node.name}`}
                    >
                        <div className="dropdown-menu-caption wb-tree-action-caption">
                            <strong>{fileActionMenu.node.name}</strong>
                            <span>{fileActionMenu.node.path}</span>
                        </div>
                        {fileActionMenu.node.kind === "file" ? (
                            <>
                                <TreeActionItem
                                    icon={BookOpen}
                                    label="Open file"
                                    disabled={fileActionBusy}
                                    onClick={() => {
                                        handleOpenFile(fileActionMenu.node);
                                        closeFileActions();
                                    }}
                                />
                                <TreeActionItem
                                    icon={Paperclip}
                                    label="Attach to chat"
                                    disabled={fileActionBusy}
                                    onClick={() => {
                                        attachNodeToChat(fileActionMenu.node);
                                        closeFileActions();
                                    }}
                                />
                                <TreeActionItem
                                    icon={Pencil}
                                    label="Rename / move"
                                    disabled={fileActionBusy}
                                    onClick={() => setRenamingNode((prev) => !prev)}
                                />
                                {renamingNode && (
                                    <div className="wb-tree-rename-row">
                                        <input
                                            autoFocus
                                            type="text"
                                            value={renamePath}
                                            onChange={(event) => setRenamePath(event.target.value)}
                                            onKeyDown={(event) => {
                                                if (event.key === "Enter") {
                                                    renameNode(fileActionMenu.node);
                                                }
                                                if (event.key === "Escape") {
                                                    setRenamingNode(false);
                                                }
                                            }}
                                        />
                                        <button
                                            type="button"
                                            className="btn-wb-mini primary"
                                            disabled={fileActionBusy}
                                            onClick={() => renameNode(fileActionMenu.node)}
                                        >
                                            Save
                                        </button>
                                    </div>
                                )}
                                <TreeActionItem
                                    icon={Copy}
                                    label="Duplicate"
                                    disabled={fileActionBusy}
                                    onClick={() => duplicateFileNode(fileActionMenu.node)}
                                />
                                <TreeActionItem
                                    icon={Download}
                                    label="Download"
                                    disabled={fileActionBusy}
                                    onClick={() => {
                                        downloadFileNode(fileActionMenu.node);
                                        closeFileActions();
                                    }}
                                />
                                <TreeActionItem
                                    icon={Link2}
                                    label="Copy path"
                                    disabled={fileActionBusy}
                                    onClick={() => {
                                        copyNodePath(fileActionMenu.node);
                                        closeFileActions();
                                    }}
                                />
                                <div className="dropdown-menu-divider" />
                                <TreeActionItem
                                    icon={Trash2}
                                    label="Delete file"
                                    danger
                                    disabled={fileActionBusy}
                                    onClick={() => handleDeleteNode(fileActionMenu.node)}
                                />
                            </>
                        ) : (
                            <>
                                <TreeActionItem
                                    icon={Plus}
                                    label="New file here"
                                    disabled={fileActionBusy}
                                    onClick={() => handleNewFileInFolder(fileActionMenu.node)}
                                />
                                <TreeActionItem
                                    icon={FolderPlus}
                                    label="New folder"
                                    disabled={fileActionBusy}
                                    onClick={() => handleNewFolderInFolder(fileActionMenu.node)}
                                />
                                <TreeActionItem
                                    icon={Download}
                                    label="Download as .zip"
                                    disabled={fileActionBusy}
                                    onClick={() => downloadFolderNode(fileActionMenu.node)}
                                />
                                <TreeActionItem
                                    icon={Copy}
                                    label="Duplicate folder"
                                    disabled={fileActionBusy}
                                    onClick={() => duplicateFolderNode(fileActionMenu.node)}
                                />
                                <div className="dropdown-menu-divider" />
                                <TreeActionItem
                                    icon={Trash2}
                                    label="Delete folder"
                                    danger
                                    disabled={fileActionBusy}
                                    onClick={() => handleDeleteNode(fileActionMenu.node)}
                                />
                            </>
                        )}
                    </div>,
                    document.body,
                )}
        </div>
    );
};

/** Lọc cây theo từ khoá + loại file nhưng vẫn giữ folder cha của file khớp. */
const filterTree = (nodes, search, extension) => {
    const keyword = search.trim().toLowerCase();
    const ext = extension === "all" ? "" : extension;

    const walk = (list) =>
        list.reduce((acc, node) => {
            if (node.kind === "folder") {
                const children = walk(node.children);
                if (children.length) acc.push({ ...node, children });
                return acc;
            }
            const keywordOk = !keyword || node.path.toLowerCase().includes(keyword);
            const extOk = !ext || (node.extension || "").toLowerCase() === ext;
            if (keywordOk && extOk) acc.push(node);
            return acc;
        }, []);

    return walk(nodes);
};

export default WorkbenchWorkspace;
