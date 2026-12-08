import { useEffect, useState } from "react";
import { ArrowRight, BookOpen, CheckCircle2, GraduationCap, Loader2, Sparkles } from "lucide-react";
import { academyToolApi } from "@/api";
import { useToast } from "@/context/ToastContext.jsx";
import { useAsyncData } from "@/hooks/useAsyncData.js";
import { getSessionUser } from "@/lib/session";
import { SocraticTutorWorkspace } from "@/features/academy-hub/tools/workspaces/SocraticTutorWorkspace.jsx";
import { ExamPrepWorkspace } from "@/features/academy-hub/tools/workspaces/ExamPrepWorkspace.jsx";
import { AssignmentGraderWorkspace } from "@/features/academy-hub/tools/workspaces/AssignmentGraderWorkspace.jsx";
import { CoursewareRAGWorkspace } from "@/features/academy-hub/tools/workspaces/CoursewareRAGWorkspace.jsx";
import "@/features/academy-hub/tools/EduTools.css";

const TOOL_ICONS = {
    tutor: GraduationCap,
    exam_prep: Sparkles,
    grader: CheckCircle2,
    courseware: BookOpen,
};

const EduTools = ({ workspaceId = null, initialTool = null, onToolConsumed }) => {
    const sessionUser = getSessionUser();
    const { showToast } = useToast();
    const [activeToolId, setActiveToolId] = useState(null);

    const { data, loading } = useAsyncData(
        () => academyToolApi.list(sessionUser.id, workspaceId),
        [sessionUser?.id, workspaceId],
        {
            enabled: Boolean(sessionUser?.id && workspaceId),
            initialData: null,
            onError: (err) => showToast(err.message || "Unable to load the tool suite.", "error"),
        },
    );

    useEffect(() => {
        if (!initialTool) return;
        setActiveToolId(initialTool);
        onToolConsumed?.();
    }, [initialTool, onToolConsumed]);

    const tools = data?.tools || [];

    const handleLaunch = (tool) => {
        if (!tool.runnable) {
            showToast(tool.blockedReason || "This tool needs more setup.", "warning");
        }
        setActiveToolId(tool.id);
    };

    const handleBack = () => setActiveToolId(null);

    if (activeToolId === "tutor") {
        return <SocraticTutorWorkspace workspaceId={workspaceId} onBackToHub={handleBack} />;
    }
    if (activeToolId === "exam_prep") {
        return <ExamPrepWorkspace workspaceId={workspaceId} onBackToHub={handleBack} />;
    }
    if (activeToolId === "grader") {
        return <AssignmentGraderWorkspace workspaceId={workspaceId} onBackToHub={handleBack} />;
    }
    if (activeToolId === "courseware") {
        return <CoursewareRAGWorkspace workspaceId={workspaceId} onBackToHub={handleBack} />;
    }

    return (
        <div className="edu-tools-bounds">
            <div className="edu-tools-header">
                <div>
                    <h2>Academy Tool Suite</h2>
                    <span>
                        {data
                            ? `${tools.length} integrated AI learning engines · ${data.documentCount} indexed source${
                                  data.documentCount === 1 ? "" : "s"
                              } in this project`
                            : "Loading your learning engines..."}
                    </span>
                </div>
                {data && (
                    <span className="edu-tools-active-chip">
                        {data.activeToolCount}/{tools.length} ready
                    </span>
                )}
            </div>

            {loading ? (
                <div className="edu-tools-state">
                    <Loader2 size={16} className="edu-tools-spinner" />
                    <span>Loading tools...</span>
                </div>
            ) : tools.length === 0 ? (
                <div className="edu-tools-state">
                    <span>
                        {sessionUser?.id
                            ? "No tool available yet. Upload course material to get started."
                            : "Please sign in again to use the tool suite."}
                    </span>
                </div>
            ) : (
                <div className="tools-matrix-grid">
                    {tools.map((tool) => {
                        const Icon = TOOL_ICONS[tool.id] || Sparkles;
                        return (
                            <button
                                key={tool.id}
                                type="button"
                                className={`dev-tool-surface-card ${tool.runnable ? "" : "is-blocked"}`}
                                onClick={() => handleLaunch(tool)}
                            >
                                <div className="tool-card-topbar">
                                    <div
                                        className="tool-glyph-frame"
                                        style={{
                                            color: tool.accent,
                                            backgroundColor: `${tool.accent}14`,
                                        }}
                                    >
                                        <Icon size={20} />
                                    </div>
                                    <span className="tool-category-badge">{tool.badge}</span>
                                </div>

                                <div className="tool-card-narrative">
                                    <h3>{tool.title}</h3>
                                    <p>{tool.description}</p>
                                </div>

                                <div className="tool-card-bottom-row">
                                    <span className="tool-health-meta">{tool.metrics}</span>
                                    <span className="tool-launch-btn">
                                        <span>{tool.primaryAction}</span>
                                        <ArrowRight size={13} />
                                    </span>
                                </div>
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export default EduTools;
