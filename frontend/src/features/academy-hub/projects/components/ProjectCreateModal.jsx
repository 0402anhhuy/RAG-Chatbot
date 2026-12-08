import { useEffect, useState } from "react";
import {
    BookOpen,
    Database,
    FolderKanban,
    GraduationCap,
    Layers,
    Loader2,
    NotebookPen,
    Sparkles,
} from "lucide-react";
import Modal from "@/components/ui/Modal.jsx";
import "@/features/academy-hub/projects/components/ProjectCreateModal.css";

const ICON_OPTIONS = [
    { id: "book-open", icon: BookOpen, label: "Book" },
    { id: "notebook", icon: NotebookPen, label: "Notebook" },
    { id: "layers", icon: Layers, label: "Layers" },
    { id: "database", icon: Database, label: "Database" },
    { id: "graduation", icon: GraduationCap, label: "Graduation" },
    { id: "sparkles", icon: Sparkles, label: "Sparkles" },
    { id: "folder", icon: FolderKanban, label: "Folder" },
];

const COLOR_OPTIONS = [
    "#3B82F6",
    "#6366F1",
    "#8B5CF6",
    "#EC4899",
    "#EF4444",
    "#F59E0B",
    "#10B981",
    "#06B6D4",
];

const ProjectCreateModal = ({ isOpen, onClose, onCreate }) => {
    const [name, setName] = useState("");
    const [description, setDescription] = useState("");
    const [iconKey, setIconKey] = useState("book-open");
    const [color, setColor] = useState("#3B82F6");
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        if (!isOpen) return;
        setName("");
        setDescription("");
        setIconKey("book-open");
        setColor("#3B82F6");
        setSubmitting(false);
        setError("");
    }, [isOpen]);

    const handleSubmit = async (event) => {
        event.preventDefault();
        const trimmed = name.trim();
        if (!trimmed) {
            setError("Project name is required.");
            return;
        }
        try {
            setSubmitting(true);
            setError("");
            await onCreate({
                name: trimmed,
                description: description.trim() || null,
                iconKey,
                color,
            });
            onClose();
        } catch (err) {
            setError(err.message || "Unable to create project.");
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="New Academy Project"
            subtitle="Create an isolated notebook for one course, subject, or research topic."
            size="md"
        >
            <form className="apm-form" onSubmit={handleSubmit}>
                <div className="apm-field">
                    <label className="apm-label">Name *</label>
                    <input
                        className="apm-input"
                        type="text"
                        placeholder="e.g. Data Structures, Machine Learning..."
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        autoFocus
                    />
                </div>

                <div className="apm-field">
                    <label className="apm-label">Description</label>
                    <textarea
                        className="apm-textarea"
                        rows={3}
                        placeholder="What will you study in this project?"
                        value={description}
                        onChange={(event) => setDescription(event.target.value)}
                    />
                </div>

                <div className="apm-field">
                    <label className="apm-label">Icon</label>
                    <div className="apm-icon-grid">
                        {ICON_OPTIONS.map((option) => {
                            const Icon = option.icon;
                            return (
                                <button
                                    key={option.id}
                                    type="button"
                                    className={`apm-icon-btn${iconKey === option.id ? " selected" : ""}`}
                                    title={option.label}
                                    onClick={() => setIconKey(option.id)}
                                >
                                    <Icon size={16} />
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div className="apm-field">
                    <label className="apm-label">Color</label>
                    <div className="apm-color-row">
                        {COLOR_OPTIONS.map((item) => (
                            <button
                                key={item}
                                type="button"
                                className={`apm-color-dot${color === item ? " active" : ""}`}
                                style={{ backgroundColor: item }}
                                title={item}
                                onClick={() => setColor(item)}
                            />
                        ))}
                    </div>
                </div>

                {error && (
                    <p className="apm-error" role="alert">
                        {error}
                    </p>
                )}

                <div className="apm-actions">
                    <button type="button" className="btn-aph-ghost" onClick={onClose}>
                        Cancel
                    </button>
                    <button type="submit" className="btn-aph-primary" disabled={submitting}>
                        {submitting ? <Loader2 size={14} className="spin-animate" /> : null}
                        {submitting ? "Creating..." : "Create project"}
                    </button>
                </div>
            </form>
        </Modal>
    );
};

export default ProjectCreateModal;
