import { useMemo, useState } from "react";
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
    Plus,
    Sparkles,
    Trash2,
} from "lucide-react";
import "@/features/academy-hub/projects/AcademyProjects.css";

const ICONS = {
    "book-open": BookOpen,
    notebook: NotebookPen,
    layers: Layers,
    database: Database,
    graduation: GraduationCap,
    sparkles: Sparkles,
    folder: FolderKanban,
};

const relative = (value) => {
    if (!value) return "No activity yet";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "No activity yet";
    const diff = Date.now() - date.getTime();
    const minutes = Math.round(diff / 60000);
    if (minutes < 1) return "Just now";
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.round(hours / 24);
    if (days < 30) return `${days}d ago`;
    return date.toLocaleDateString();
};

const ProjectCard = ({ project, onOpen, onPin, onArchive, onDelete }) => {
    const Icon = ICONS[project.iconKey] || ICONS["book-open"];
    return (
        <article
            className={`academy-project-card${project.archived ? " is-archived" : ""}`}
            style={{ "--project-color": project.color || "#3B82F6" }}
            onClick={() => onOpen(project)}
        >
            <div className="apc-topline">
                <span className="apc-icon">
                    <Icon size={18} />
                </span>
                <div className="apc-actions" onClick={(event) => event.stopPropagation()}>
                    <button
                        type="button"
                        className={`apc-icon-btn${project.pinned ? " is-active" : ""}`}
                        title={project.pinned ? "Unpin project" : "Pin project"}
                        onClick={() => onPin(project)}
                    >
                        <Pin size={13} />
                    </button>
                    <button
                        type="button"
                        className="apc-icon-btn"
                        title={project.archived ? "Restore project" : "Archive project"}
                        onClick={() => onArchive(project)}
                    >
                        <Archive size={13} />
                    </button>
                    <button
                        type="button"
                        className="apc-icon-btn danger"
                        title="Delete project"
                        onClick={async () => {
                            const confirmed = window.confirm(
                                `Delete "${project.name}" and all of its sources, chats and quizzes? This cannot be undone.`,
                            );
                            if (!confirmed) return;
                            try {
                                await onDelete(project);
                            } catch {
                                /* parent already surfaced the error */
                            }
                        }}
                    >
                        <Trash2 size={13} />
                    </button>
                </div>
            </div>

            <div className="apc-body">
                <h3>{project.name}</h3>
                <p>{project.description || "No description yet."}</p>
            </div>

            <div className="apc-stats">
                <span title="Sources">
                    <Database size={12} /> {project.sourceCount} sources
                </span>
                <span title="Courses">
                    <BookOpen size={12} /> {project.courseCount} courses
                </span>
                <span title="Quizzes">
                    <Sparkles size={12} /> {project.quizCount} quizzes
                </span>
            </div>

            <div className="apc-foot">
                <span>{relative(project.lastActivity)}</span>
                {project.indexedSourceCount > 0 && (
                    <span className="apc-indexed">{project.indexedSourceCount} indexed</span>
                )}
            </div>
        </article>
    );
};

const AcademyProjects = ({
    projects = [],
    loading = false,
    mode = "projects",
    showArchived = false,
    onToggleArchived,
    onCreate,
    onOpen,
    onPin,
    onArchive,
    onDelete,
}) => {
    const [query, setQuery] = useState("");

    const visible = useMemo(() => {
        const keyword = query.trim().toLowerCase();
        return projects
            .filter((project) => {
                if (!keyword) return true;
                return (
                    project.name.toLowerCase().includes(keyword) ||
                    (project.description || "").toLowerCase().includes(keyword)
                );
            })
            .sort((first, second) => {
                if (first.pinned !== second.pinned) return first.pinned ? -1 : 1;
                return (
                    new Date(second.lastActivity || second.updatedAt || 0) -
                    new Date(first.lastActivity || first.updatedAt || 0)
                );
            });
    }, [projects, query]);

    const totals = useMemo(
        () =>
            projects.reduce(
                (acc, project) => ({
                    sources: acc.sources + (project.sourceCount || 0),
                    courses: acc.courses + (project.courseCount || 0),
                    quizzes: acc.quizzes + (project.quizCount || 0),
                }),
                { sources: 0, courses: 0, quizzes: 0 },
            ),
        [projects],
    );

    if (mode === "home") {
        return (
            <div className="academy-projects-home">
                <section className="aph-hero">
                    <div>
                        <span className="aph-eyebrow">ACADEMY HUB</span>
                        <h1>Your learning projects</h1>
                        <p>
                            Every project is its own notebook: separate sources, chats,
                            courses, quizzes and analytics.
                        </p>
                        <div className="aph-hero-actions">
                            <button type="button" className="btn-aph-primary" onClick={onCreate}>
                                <Plus size={14} /> New project
                            </button>
                            <span className="aph-totals">
                                {projects.length} projects · {totals.sources} sources ·{" "}
                                {totals.quizzes} quizzes
                            </span>
                        </div>
                    </div>
                    <div className="aph-hero-mark" aria-hidden="true">
                        <FolderKanban size={44} />
                    </div>
                </section>

                <div className="aph-section-head">
                    <h2>Recent projects</h2>
                </div>

                {loading ? (
                    <div className="academy-projects-state">
                        <Loader2 size={18} className="spin-animate" /> Loading projects...
                    </div>
                ) : visible.length === 0 ? (
                    <div className="academy-projects-state">
                        <FolderKanban size={22} />
                        <strong>No project yet</strong>
                        <span>Create your first project to start adding sources.</span>
                        <button type="button" className="btn-aph-primary" onClick={onCreate}>
                            <Plus size={14} /> New project
                        </button>
                    </div>
                ) : (
                    <div className="academy-projects-grid">
                        {visible.slice(0, 4).map((project) => (
                            <ProjectCard
                                key={project.id}
                                project={project}
                                onOpen={onOpen}
                                onPin={onPin}
                                onArchive={onArchive}
                                onDelete={onDelete}
                            />
                        ))}
                    </div>
                )}
            </div>
        );
    }

    return (
        <div className="academy-projects-page">
            <header className="academy-projects-header">
                <div>
                    <h1>Learning Projects</h1>
                    <span>
                        NotebookLM-style workspaces. Sources and chats never cross project
                        boundaries.
                    </span>
                </div>
                <div className="academy-projects-header-actions">
                    <button type="button" className="btn-aph-ghost" onClick={onToggleArchived}>
                        <Archive size={13} />
                        {showArchived ? "Hide archived" : "Show archived"}
                    </button>
                    <button type="button" className="btn-aph-primary" onClick={onCreate}>
                        <Plus size={14} /> New project
                    </button>
                </div>
            </header>

            <div className="academy-projects-toolbar">
                <input
                    type="text"
                    className="aph-search"
                    placeholder="Search projects..."
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                />
                <span className="aph-count">
                    {visible.length} {visible.length === 1 ? "project" : "projects"}
                </span>
            </div>

            {loading ? (
                <div className="academy-projects-state">
                    <Loader2 size={18} className="spin-animate" /> Loading projects...
                </div>
            ) : visible.length === 0 ? (
                <div className="academy-projects-state">
                    <FolderKanban size={22} />
                    <strong>No project found</strong>
                    <span>
                        {query
                            ? "Try another search."
                            : "Create a project to start a new notebook."}
                    </span>
                    {!query && (
                        <button type="button" className="btn-aph-primary" onClick={onCreate}>
                            <Plus size={14} /> New project
                        </button>
                    )}
                </div>
            ) : (
                <div className="academy-projects-grid">
                    {visible.map((project) => (
                        <ProjectCard
                            key={project.id}
                            project={project}
                            onOpen={onOpen}
                            onPin={onPin}
                            onArchive={onArchive}
                            onDelete={onDelete}
                        />
                    ))}
                </div>
            )}
        </div>
    );
};

export default AcademyProjects;
