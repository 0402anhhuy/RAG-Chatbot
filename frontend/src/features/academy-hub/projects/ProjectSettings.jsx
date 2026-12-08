import { useEffect, useState } from "react";
import {
    Archive,
    BookOpen,
    Database,
    FolderKanban,
    GraduationCap,
    Layers,
    Loader2,
    NotebookPen,
    Pin,
    Save,
    Sparkles,
    Trash2,
} from "lucide-react";
import Modal from "@/components/ui/Modal.jsx";
import "@/features/academy-hub/projects/ProjectSettings.css";

const ICON_OPTIONS = [
    { id: "book-open", icon: BookOpen },
    { id: "notebook", icon: NotebookPen },
    { id: "layers", icon: Layers },
    { id: "database", icon: Database },
    { id: "graduation", icon: GraduationCap },
    { id: "sparkles", icon: Sparkles },
    { id: "folder", icon: FolderKanban },
];

const COLORS = [
    "#3B82F6",
    "#6366F1",
    "#8B5CF6",
    "#EC4899",
    "#EF4444",
    "#F59E0B",
    "#10B981",
    "#06B6D4",
];

const ProjectSettings = ({ project, onUpdate, onArchive, onDelete }) => {
    const [name, setName] = useState("");
    const [description, setDescription] = useState("");
    const [iconKey, setIconKey] = useState("book-open");
    const [color, setColor] = useState("#3B82F6");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [deleteOpen, setDeleteOpen] = useState(false);
    const [deleteName, setDeleteName] = useState("");

    useEffect(() => {
        if (!project) return;
        setName(project.name || "");
        setDescription(project.description || "");
        setIconKey(project.iconKey || "book-open");
        setColor(project.color || "#3B82F6");
        setError("");
        setDeleteOpen(false);
        setDeleteName("");
    }, [project]);

    if (!project) return null;

    const handleSave = async (event) => {
        event.preventDefault();
        if (!name.trim()) {
            setError("Project name is required.");
            return;
        }
        try {
            setSaving(true);
            setError("");
            await onUpdate({
                name: name.trim(),
                description: description.trim(),
                iconKey,
                color,
            });
        } catch (err) {
            setError(err.message || "Unable to save project.");
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        if (deleteName.trim() !== project.name) {
            setError("Type the project name exactly to confirm.");
            return;
        }
        try {
            setSaving(true);
            await onDelete();
            setDeleteOpen(false);
        } catch (err) {
            setError(err.message || "Unable to delete project.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="academy-project-settings">
            <header className="aps-header">
                <div>
                    <h1>Project Settings</h1>
                    <span>Rename, style, archive, or delete this learning project.</span>
                </div>
                <div className="aps-header-actions">
                    <button
                        type="button"
                        className={`btn-aph-ghost${project.pinned ? " is-active" : ""}`}
                        onClick={() => {
                            Promise.resolve(onUpdate({ pinned: !project.pinned })).catch(
                                (err) => setError(err.message || "Unable to update project."),
                            );
                        }}
                    >
                        <Pin size={13} /> {project.pinned ? "Pinned" : "Pin project"}
                    </button>
                    <button
                        type="button"
                        className="btn-aph-ghost"
                        onClick={() => {
                            Promise.resolve(onArchive()).catch(() => {});
                        }}
                    >
                        <Archive size={13} /> {project.archived ? "Restore" : "Archive"}
                    </button>
                </div>
            </header>

            <form className="aps-card" onSubmit={handleSave}>
                <div className="aps-field">
                    <label className="aps-label">Name</label>
                    <input
                        className="aps-input"
                        type="text"
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                    />
                </div>

                <div className="aps-field">
                    <label className="aps-label">Description</label>
                    <textarea
                        className="aps-textarea"
                        rows={3}
                        value={description}
                        onChange={(event) => setDescription(event.target.value)}
                        placeholder="What is this project about?"
                    />
                </div>

                <div className="aps-field">
                    <label className="aps-label">Icon</label>
                    <div className="aps-icon-grid">
                        {ICON_OPTIONS.map((option) => {
                            const Icon = option.icon;
                            return (
                                <button
                                    key={option.id}
                                    type="button"
                                    className={`aps-icon-btn${
                                        iconKey === option.id ? " selected" : ""
                                    }`}
                                    onClick={() => setIconKey(option.id)}
                                >
                                    <Icon size={16} />
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div className="aps-field">
                    <label className="aps-label">Accent color</label>
                    <div className="aps-colors">
                        {COLORS.map((item) => (
                            <button
                                key={item}
                                type="button"
                                className={`aps-color-dot${color === item ? " active" : ""}`}
                                style={{ backgroundColor: item }}
                                onClick={() => setColor(item)}
                                title={item}
                            />
                        ))}
                    </div>
                </div>

                {error && (
                    <p className="aps-error" role="alert">
                        {error}
                    </p>
                )}

                <div className="aps-actions">
                    <button type="submit" className="btn-aph-primary" disabled={saving}>
                        {saving ? (
                            <Loader2 size={14} className="spin-animate" />
                        ) : (
                            <Save size={14} />
                        )}
                        {saving ? "Saving..." : "Save changes"}
                    </button>
                </div>
            </form>

            <section className="aps-danger-card">
                <div>
                    <strong>Delete this project</strong>
                    <p>
                        Permanently removes all sources, chats, notes, courses, quizzes and
                        their search index. This cannot be undone.
                    </p>
                </div>
                <button
                    type="button"
                    className="aps-delete-btn"
                    onClick={() => {
                        setDeleteName("");
                        setDeleteOpen(true);
                    }}
                >
                    <Trash2 size={13} /> Delete project
                </button>
            </section>

            <Modal
                isOpen={deleteOpen}
                onClose={() => setDeleteOpen(false)}
                title="Delete project"
                subtitle="This removes every source and chat inside the project."
                size="sm"
            >
                <div className="aps-delete-modal">
                    <p>
                        Type <strong>{project.name}</strong> to confirm deletion.
                    </p>
                    <input
                        className="aps-input"
                        type="text"
                        value={deleteName}
                        onChange={(event) => setDeleteName(event.target.value)}
                        autoFocus
                    />
                    <div className="aps-actions">
                        <button
                            type="button"
                            className="btn-aph-ghost"
                            onClick={() => setDeleteOpen(false)}
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            className="aps-delete-btn"
                            onClick={handleDelete}
                            disabled={saving || deleteName.trim() !== project.name}
                        >
                            {saving ? <Loader2 size={13} className="spin-animate" /> : null}
                            Delete forever
                        </button>
                    </div>
                </div>
            </Modal>
        </div>
    );
};

export default ProjectSettings;
