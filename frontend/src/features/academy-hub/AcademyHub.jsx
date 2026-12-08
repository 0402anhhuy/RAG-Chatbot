import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import SidebarRail from "@/components/layout/SidebarRail.jsx";
import { getSessionUser } from "@/lib/session";
import { academyProjectApi } from "@/api";
import { EDU_HUB_NAV, EDU_PROJECT_NAV, EDU_SUB_TOOLS } from "@/features/academy-hub/nav.js";
import EduNavbar from "@/features/academy-hub/layout/EduNavbar.jsx";
import EduHome from "@/features/academy-hub/home/EduHome.jsx";
import Courses from "@/features/academy-hub/courses/Courses.jsx";
import EduTools from "@/features/academy-hub/tools/EduTools.jsx";
import Quizzes from "@/features/academy-hub/quizzes/Quizzes.jsx";
import Analytics from "@/features/academy-hub/analytics/Analytics.jsx";
import Setting from "@/features/academy-hub/settings/Setting.jsx";
import Documents from "@/features/academy-hub/documents/Documents.jsx";
import Conversation from "@/features/academy-hub/conversations/Conversation.jsx";
import AcademyProjects from "@/features/academy-hub/projects/AcademyProjects.jsx";
import ProjectCreateModal from "@/features/academy-hub/projects/components/ProjectCreateModal.jsx";
import ProjectSettings from "@/features/academy-hub/projects/ProjectSettings.jsx";
import { useToast } from "@/context/ToastContext.jsx";

import "@/features/academy-hub/AcademyHub.css";

const LAST_PROJECT_KEY = "academy_hub_current_project";

const AcademyHub = () => {
    const { showToast } = useToast();
    const navigate = useNavigate();
    const session = getSessionUser();

    const [projects, setProjects] = useState([]);
    const [projectsLoading, setProjectsLoading] = useState(true);
    const [showArchived, setShowArchived] = useState(false);
    const [currentProject, setCurrentProject] = useState(null);

    const [activeHubTab, setActiveHubTab] = useState("home");
    const [activeProjectTab, setActiveProjectTab] = useState("overview");
    const [conversationRequest, setConversationRequest] = useState(null);
    const [pendingTool, setPendingTool] = useState(null);

    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
    const [isCreateProjectOpen, setIsCreateProjectOpen] = useState(false);

    const activeHubProjects = useMemo(
        () => projects.filter((project) => !project.archived),
        [projects],
    );

    const loadProjects = useCallback(async ({ preferredId = null } = {}) => {
        const list = await academyProjectApi.list({ includeArchived: true });
        const safeList = Array.isArray(list) ? list : [];
        setProjects(safeList);

        const storedId =
            preferredId ||
            (typeof window !== "undefined"
                ? window.localStorage.getItem(LAST_PROJECT_KEY)
                : null);
        const stored = storedId
            ? safeList.find((project) => project.id === storedId && !project.archived)
            : null;
        if (stored) {
            setCurrentProject(stored);
            setActiveProjectTab("overview");
            setActiveHubTab("home");
        }
        return safeList;
    }, []);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                setProjectsLoading(true);
                await loadProjects();
            } catch (err) {
                if (!cancelled) {
                    showToast(err.message || "Unable to load projects.", "error");
                }
            } finally {
                if (!cancelled) setProjectsLoading(false);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [loadProjects, showToast]);

    const openProject = (project) => {
        if (!project) return;
        setCurrentProject(project);
        setActiveProjectTab("overview");
        setConversationRequest(null);
        setPendingTool(null);
        if (typeof window !== "undefined") {
            window.localStorage.setItem(LAST_PROJECT_KEY, project.id);
        }
    };

    const handleBackToProjects = () => {
        setCurrentProject(null);
        setActiveHubTab("projects");
        setConversationRequest(null);
        setPendingTool(null);
        if (typeof window !== "undefined") {
            window.localStorage.removeItem(LAST_PROJECT_KEY);
        }
        loadProjects().catch(() => {
            /* list will refresh on next mount */
        });
    };

    const refreshProject = async (projectId) => {
        const updated = await academyProjectApi.get(projectId);
        setProjects((prev) =>
            prev.map((project) => (project.id === projectId ? updated : project)),
        );
        setCurrentProject((prev) => (prev?.id === projectId ? updated : prev));
        return updated;
    };

    const handleCreateProject = async (payload) => {
        const created = await academyProjectApi.create(payload);
        setProjects((prev) => [created, ...prev]);
        openProject(created);
        showToast(`Project "${created.name}" created.`, "success");
        return created;
    };

    const handleUpdateProject = async (changes) => {
        if (!currentProject) return;
        const updated = await academyProjectApi.update(currentProject.id, changes);
        setProjects((prev) =>
            prev.map((project) => (project.id === updated.id ? { ...project, ...updated } : project)),
        );
        setCurrentProject((prev) => (prev?.id === updated.id ? { ...prev, ...updated } : prev));
        try {
            await refreshProject(updated.id);
        } catch {
            /* keep the optimistic update when the follow-up read fails */
        }
        return updated;
    };

    const handlePinProject = async (project) => {
        try {
            const updated = await academyProjectApi.update(project.id, {
                pinned: !project.pinned,
            });
            setProjects((prev) =>
                prev.map((item) =>
                    item.id === updated.id ? { ...item, ...updated } : item,
                ),
            );
            if (currentProject?.id === updated.id) {
                setCurrentProject((prev) => ({ ...prev, ...updated }));
            }
            try {
                await refreshProject(updated.id);
            } catch {
                /* keep the optimistic update */
            }
        } catch (err) {
            showToast(err.message || "Unable to update project.", "error");
        }
    };

    const handleArchiveProject = async (project) => {
        const nextArchived = !project.archived;
        try {
            await academyProjectApi.archive(project.id, nextArchived);
            setProjects((prev) =>
                prev.map((item) =>
                    item.id === project.id ? { ...item, archived: nextArchived } : item,
                ),
            );
            setCurrentProject((prev) =>
                prev?.id === project.id ? { ...prev, archived: nextArchived } : prev,
            );
            if (nextArchived && currentProject?.id === project.id) {
                handleBackToProjects();
            }
            showToast(nextArchived ? "Project archived." : "Project restored.", "success");
        } catch (err) {
            showToast(err.message || "Unable to archive project.", "error");
        }
    };

    const handleDeleteProject = async (project) => {
        try {
            await academyProjectApi.remove(project.id);
            setProjects((prev) => prev.filter((item) => item.id !== project.id));
            if (currentProject?.id === project.id) {
                handleBackToProjects();
            }
            showToast("Project deleted.", "success");
        } catch (err) {
            showToast(err.message || "Unable to delete project.", "error");
            throw err;
        }
    };

    const handleLaunchTool = (toolId) => {
        setPendingTool(toolId || null);
        setActiveProjectTab("tools");
    };

    const handleAskTutor = (document, prompt = "") => {
        setConversationRequest({ document, prompt, id: Date.now() });
        setActiveProjectTab("conversations");
    };

    const handleUploadCourseware = () => {
        if (!currentProject) {
            setActiveHubTab("projects");
            showToast("Create or open a project before uploading sources.", "info");
            return;
        }
        setConversationRequest(null);
        setActiveProjectTab("documents");
        showToast("Choose a file in Sources to upload it to this project.", "info");
    };

    const activeTabId = currentProject ? activeProjectTab : activeHubTab;
    const navItems = currentProject ? EDU_PROJECT_NAV : EDU_HUB_NAV;
    const activeTabLabel =
        navItems.find((item) => item.id === activeTabId)?.label || "Home";

    const handleNavSelect = (tabId) => {
        if (currentProject) {
            if (tabId === "tools") setPendingTool(null);
            if (tabId !== "conversations") setConversationRequest(null);
            setActiveProjectTab(tabId);
        } else {
            setActiveHubTab(tabId);
        }
        setIsSidebarCollapsed(false);
    };

    const conversationKey = currentProject
        ? `chat-${currentProject.id}-${conversationRequest?.id || "default"}`
        : "chat";

    return (
        <div className="vibe-edu-layout">
            <EduNavbar
                activeTabName={activeTabLabel}
                workspaceId={currentProject?.id}
                projectName={currentProject?.name || null}
                onBackToProjects={currentProject ? handleBackToProjects : undefined}
                onUploadClick={handleUploadCourseware}
                hideControls={false}
                onHubClick={() => {
                    handleBackToProjects();
                    setActiveHubTab("home");
                }}
            />

            <div className="edu-app-body">
                <SidebarRail
                    accent="edu"
                    items={navItems}
                    activeId={activeTabId}
                    onSelect={handleNavSelect}
                    collapsed={isSidebarCollapsed}
                    onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
                    searchLabel={
                        currentProject ? "Search this project..." : "Search projects..."
                    }
                    onSearch={() =>
                        currentProject
                            ? setActiveProjectTab("documents")
                            : setActiveHubTab("projects")
                    }
                    profileName={session?.name}
                    profileSubtitle={session?.email}
                    onProfileClick={() => navigate("/overview")}
                    submenu={
                        currentProject
                            ? {
                                  parentId: "tools",
                                  items: EDU_SUB_TOOLS,
                                  activeId: pendingTool,
                                  onSelect: handleLaunchTool,
                              }
                            : null
                    }
                />

                <div className="edu-main-viewport">
                    <main className="edu-canvas-body">
                        {!currentProject && activeHubTab === "home" && (
                            <AcademyProjects
                                mode="home"
                                projects={activeHubProjects}
                                loading={projectsLoading}
                                onCreate={() => setIsCreateProjectOpen(true)}
                                onOpen={openProject}
                                onPin={handlePinProject}
                                onArchive={handleArchiveProject}
                                onDelete={handleDeleteProject}
                            />
                        )}

                        {!currentProject && activeHubTab === "projects" && (
                            <AcademyProjects
                                mode="projects"
                                projects={
                                    showArchived
                                        ? projects
                                        : projects.filter((project) => !project.archived)
                                }
                                loading={projectsLoading}
                                showArchived={showArchived}
                                onToggleArchived={() => setShowArchived((prev) => !prev)}
                                onCreate={() => setIsCreateProjectOpen(true)}
                                onOpen={openProject}
                                onPin={handlePinProject}
                                onArchive={handleArchiveProject}
                                onDelete={handleDeleteProject}
                            />
                        )}

                        {!currentProject && activeHubTab === "settings" && <Setting />}

                        {currentProject && activeProjectTab === "overview" && (
                            <EduHome
                                key={`overview-${currentProject.id}`}
                                workspaceId={currentProject.id}
                                onNavigateTab={setActiveProjectTab}
                                onLaunchTool={handleLaunchTool}
                            />
                        )}

                        {currentProject && activeProjectTab === "documents" && (
                            <Documents
                                key={`sources-${currentProject.id}`}
                                workspaceId={currentProject.id}
                                onLaunchTool={handleLaunchTool}
                                onAskTutor={handleAskTutor}
                            />
                        )}

                        {currentProject && activeProjectTab === "conversations" && (
                            <Conversation
                                key={conversationKey}
                                workspaceId={currentProject.id}
                                onLaunchTool={handleLaunchTool}
                                initialDocument={conversationRequest?.document || null}
                                initialPrompt={conversationRequest?.prompt || ""}
                            />
                        )}

                        {currentProject && activeProjectTab === "courses" && (
                            <Courses
                                key={`courses-${currentProject.id}`}
                                workspaceId={currentProject.id}
                                onLaunchTool={handleLaunchTool}
                            />
                        )}

                        {currentProject && activeProjectTab === "tools" && (
                            <EduTools
                                key={`tools-${currentProject.id}`}
                                workspaceId={currentProject.id}
                                initialTool={pendingTool}
                                onToolConsumed={() => setPendingTool(null)}
                            />
                        )}

                        {currentProject && activeProjectTab === "quizzes" && (
                            <Quizzes
                                key={`quizzes-${currentProject.id}`}
                                workspaceId={currentProject.id}
                                onLaunchTool={handleLaunchTool}
                            />
                        )}

                        {currentProject && activeProjectTab === "analytics" && (
                            <Analytics
                                key={`analytics-${currentProject.id}`}
                                workspaceId={currentProject.id}
                                onLaunchTool={handleLaunchTool}
                            />
                        )}

                        {currentProject && activeProjectTab === "settings" && (
                            <ProjectSettings
                                project={currentProject}
                                onUpdate={handleUpdateProject}
                                onArchive={() => handleArchiveProject(currentProject)}
                                onDelete={() => handleDeleteProject(currentProject)}
                            />
                        )}
                    </main>
                </div>
            </div>

            <ProjectCreateModal
                isOpen={isCreateProjectOpen}
                onClose={() => setIsCreateProjectOpen(false)}
                onCreate={handleCreateProject}
            />
        </div>
    );
};

export default AcademyHub;
