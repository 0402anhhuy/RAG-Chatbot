import { useEffect, useRef, useState } from "react";
import {
    Bot,
    Loader2,
    Server,
    Code2,
    FileText,
    FilePlus,
    Search,
    Scan,
    Database,
    Cloud,
    Shield,
    TestTube,
    Columns3,
    Palette,
    Monitor,
    GitBranch,
    Terminal,
    Globe,
    BookOpen,
    BarChart3,
    Wrench,
    Zap,
    Printer,
    Network,
    Plug,
    Pencil,
    Target,
    Microscope,
    Lightbulb,
    RefreshCw,
} from "lucide-react";
import { agentApi } from "@/api";
import CustomSelector from "@/components/selector/CustomSelector.jsx";
import Modal from "@/components/ui/Modal.jsx";
import { useToast } from "@/context/ToastContext.jsx";
import DescriptionModal from "@/features/developer-hub/projects/modals/kanban-task/DescriptionModal.jsx";
import "@/features/developer-hub/projects/modals/agents/CreateAgentModal.css";

const AGENT_ICON_PALETTE = [
    { id: "bot", icon: Bot },
    { id: "server", icon: Server },
    { id: "code", icon: Code2 },
    { id: "file", icon: FileText },
    { id: "file-plus", icon: FilePlus },
    { id: "search", icon: Search },
    { id: "scan", icon: Scan },
    { id: "db", icon: Database },
    { id: "cloud", icon: Cloud },
    { id: "shield", icon: Shield },
    { id: "test-tube", icon: TestTube },
    { id: "columns", icon: Columns3 },
    { id: "palette", icon: Palette },
    { id: "monitor", icon: Monitor },
    { id: "git", icon: GitBranch },
    { id: "terminal", icon: Terminal },
    { id: "globe", icon: Globe },
    { id: "book", icon: BookOpen },
    { id: "chart", icon: BarChart3 },
    { id: "wrench", icon: Wrench },
    { id: "zap", icon: Zap },
    { id: "printer", icon: Printer },
    { id: "network", icon: Network },
    { id: "plug", icon: Plug },
    { id: "pencil", icon: Pencil },
    { id: "target", icon: Target },
    { id: "microscope", icon: Microscope },
    { id: "lightbulb", icon: Lightbulb },
    { id: "refresh", icon: RefreshCw },
];

const AGENT_COLORS = [
    "#EF4444", // Red
    "#F97316", // Orange
    "#F59E0B", // Amber
    "#10B981", // Green
    "#06B6D4", // Teal
    "#3B82F6", // Blue (Default)
    "#6366F1", // Indigo
    "#8B5CF6", // Purple
    "#EC4899", // Pink
    "#64748B", // Slate
];

const PERMISSION_OPTIONS = [
    { value: "Full access", label: "Full access" },
    { value: "Scoped edits", label: "Scoped edits" },
    { value: "Docs writer", label: "Docs writer" },
];

const PERMISSION_HINTS = {
    "Full access": "Edit any file, run commands, fetch the web (implementers).",
    "Scoped edits": "Edit only the files needed for the task, no destructive commands.",
    "Docs writer": "Write and update documentation, no source-code edits.",
};

const CreateAgentModal = ({ isOpen, projectId, onClose, onCreated }) => {
    const { showToast } = useToast();
    const [name, setName] = useState("");
    const [description, setDescription] = useState("");
    const [selectedIconId, setSelectedIconId] = useState("bot");
    const [selectedColor, setSelectedColor] = useState("#3B82F6");
    const [promptText, setPromptText] = useState("");
    const [isPromptModalOpen, setIsPromptModalOpen] = useState(false);
    const [permissionPreset, setPermissionPreset] = useState("Full access");
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [formError, setFormError] = useState("");
    const permissionFieldRef = useRef(null);

    // Reset form mỗi lần mở modal
    useEffect(() => {
        if (!isOpen) return;
        setName("");
        setDescription("");
        setSelectedIconId("bot");
        setSelectedColor("#3B82F6");
        setPromptText("");
        setIsPromptModalOpen(false);
        setPermissionPreset("Full access");
        setIsSubmitting(false);
        setFormError("");
    }, [isOpen]);

    if (!isOpen) return null;

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (isSubmitting) return;
        if (!name.trim()) {
            setFormError("Name is required.");
            return;
        }
        if (!projectId) {
            setFormError("No project selected.");
            return;
        }

        setIsSubmitting(true);
        setFormError("");
        try {
            const created = await agentApi.create(projectId, {
                name: name.trim(),
                description: description.trim() || null,
                color: selectedColor,
                iconKey: selectedIconId,
                permissions: permissionPreset,
                prompt: promptText.trim() || null,
            });
            onCreated?.(created);
            onClose();
        } catch (err) {
            const message = err.message || "Unable to create the agent.";
            setFormError(message);
            showToast(message, "error");
        } finally {
            setIsSubmitting(false);
        }
    };

    // BE chưa có endpoint generate prompt → báo lỗi rõ ràng, không bịa nội dung.
    const generatePrompt = async ({ prompt }) => {
        if (!String(prompt || "").trim()) {
            throw new Error("Describe what the agent should do first.");
        }
        throw new Error(
            "Prompt generation is not available yet: the backend has no generate endpoint.",
        );
    };

    // Mở dropdown Permissions: cuộn field vào giữa vùng body để menu không bị cắt.
    const scrollPermissionsIntoView = () => {
        const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
        permissionFieldRef.current?.scrollIntoView({
            behavior: reduceMotion ? "auto" : "smooth",
            block: "center",
        });
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Create Agent"
            subtitle="Create a new custom agent"
            size="lg"
            bodyClassName="create-agent-modal-body"
            footer={
                <>
                    <button type="button" className="btn-agent-cancel-pill" onClick={onClose}>
                        Cancel
                    </button>
                    <button
                        type="submit"
                        form="create-agent-form"
                        className="btn-agent-submit-pill"
                        disabled={isSubmitting}
                    >
                        {isSubmitting ? (
                            <>
                                <Loader2 size={14} className="agents-spin" />
                                <span>Creating...</span>
                            </>
                        ) : (
                            <span>Create</span>
                        )}
                    </button>
                </>
            }
        >
            <form
                id="create-agent-form"
                onSubmit={handleSubmit}
                className="agent-modal-form-fields"
        >
                    {/* Name * */}
                    <div className="modal-field-group">
                        <label className="field-title-label">
                            Name <span className="req-star">*</span>
                        </label>
                        <input
                            type="text"
                            className="input-agent-name-pill"
                            placeholder="e.g. data-engineer"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            autoFocus
                        />
                    </div>

                    {/* Description */}
                    <div className="modal-field-group">
                        <label className="field-title-label">Description</label>
                        <input
                            type="text"
                            className="input-agent-default-pill"
                            placeholder="What this agent does"
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                        />
                    </div>

                    {/* Icon Lưới */}
                    <div className="modal-field-group">
                        <label className="field-title-label">Icon</label>
                        <div className="agent-icons-grid">
                            {AGENT_ICON_PALETTE.map((item) => {
                                const IconComp = item.icon;
                                const isSelected = selectedIconId === item.id;

                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        className={`btn-agent-icon-box ${isSelected ? "selected" : ""}`}
                                        onClick={() => setSelectedIconId(item.id)}
                                    >
                                        <IconComp size={15} />
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Color */}
                    <div className="modal-field-group">
                        <label className="field-title-label">Color</label>
                        <div className="agent-colors-row">
                            <div className="color-dots-list">
                                {AGENT_COLORS.map((colorHex) => (
                                    <button
                                        key={colorHex}
                                        type="button"
                                        className={`btn-agent-color-dot ${selectedColor === colorHex ? "active" : ""}`}
                                        style={{ backgroundColor: colorHex }}
                                        onClick={() => setSelectedColor(colorHex)}
                                    />
                                ))}
                            </div>
                            <span className="color-code-badge">{selectedColor}</span>
                        </div>
                    </div>

                    {/* Prompt — click mở modal soạn prompt lớn */}
                    <div className="modal-field-group">
                        <label className="field-title-label" htmlFor="agent-prompt-trigger">
                            Prompt
                        </label>
                        <button
                            id="agent-prompt-trigger"
                            type="button"
                            className={`prompt-dashed-box prompt-dashed-trigger ${
                                promptText ? "has-value" : ""
                            }`}
                            onClick={() => setIsPromptModalOpen(true)}
                        >
                            {promptText ? (
                                <span className="prompt-preview-text">{promptText}</span>
                            ) : (
                                <span className="prompt-placeholder">
                                    Click to edit prompt, or ask VibeFlow to generate
                                </span>
                            )}
                        </button>
                    </div>

                    {/* Permissions */}
                    <div className="modal-field-group" ref={permissionFieldRef}>
                        <label className="field-title-label">Permissions</label>
                        <span className="field-preset-subtitle">Permission preset</span>
                        <CustomSelector
                            options={PERMISSION_OPTIONS}
                            value={permissionPreset}
                            onChange={(value) => setPermissionPreset(value)}
                            placeholder="Select permissions"
                            className="agent-permission-selector"
                            portal
                            onOpen={scrollPermissionsIntoView}
                        />
                        <small className="field-subnote-text">
                            {PERMISSION_HINTS[permissionPreset] ||
                                PERMISSION_HINTS["Full access"]}
                        </small>
                    </div>

                    {formError && (
                        <p className="agent-form-error-text" role="alert">
                            {formError}
                        </p>
                    )}
            </form>

            <DescriptionModal
                isOpen={isPromptModalOpen}
                initialValue={promptText}
                initialTab="edit"
                generate={generatePrompt}
                title="Generate Agent Prompt"
                subtitle="Describe what the agent should do, then shape a reusable system prompt."
                promptLabel="What should this agent do?"
                promptPlaceholder="Describe the agent's role, responsibilities, constraints, and expected output..."
                generatingText="Generating prompt…"
                resultLabel="Generated prompt"
                resultPlaceholder="Agent prompt will appear here..."
                emptyPreviewText="Nothing to preview yet. Generate or write a prompt first."
                readyText="Prompt generated — review before saving"
                errorFallback="Could not generate a prompt. Please try again."
                emptyResultError="The generator returned an empty prompt."
                confirmOverwriteText="Generating will replace the current prompt. Continue?"
                viewLabel="Prompt view"
                onSave={(next) => {
                    setPromptText(next);
                    setIsPromptModalOpen(false);
                }}
                onClose={() => setIsPromptModalOpen(false)}
            />
        </Modal>
    );
};

export default CreateAgentModal;
