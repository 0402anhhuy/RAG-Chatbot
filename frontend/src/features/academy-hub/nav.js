import {
    Award,
    BookOpen,
    CheckCircle2,
    FileText,
    FolderKanban,
    GraduationCap,
    Home,
    Library,
    MessageSquare,
    Settings,
    Sparkles,
    UserCheck,
    Wrench,
} from "lucide-react";

/** Menu cấp Hub khi chưa mở project nào. */
export const EDU_HUB_NAV = [
    { id: "home", label: "Home", icon: Home },
    { id: "projects", label: "Projects", icon: FolderKanban },
    { id: "settings", label: "Settings", icon: Settings },
];

/** Menu cấp Project — mọi tab đều scoped theo project đang mở. */
export const EDU_PROJECT_NAV = [
    { id: "overview", label: "Overview", icon: Home },
    { id: "documents", label: "Sources", icon: FileText },
    { id: "conversations", label: "Chat", icon: MessageSquare },
    { id: "courses", label: "Courses", icon: BookOpen },
    { id: "tools", label: "Tools", icon: Wrench },
    { id: "quizzes", label: "Quizzes", icon: Award },
    { id: "analytics", label: "Analytics", icon: UserCheck },
    { id: "settings", label: "Project Settings", icon: Settings },
];

/** Giữ export cũ để không vỡ import ở nơi khác (nếu có). */
export const EDU_NAV = EDU_PROJECT_NAV;

/** Submenu dưới mục "Edu Tools" — mở workspace tool trong project. */
export const EDU_SUB_TOOLS = [
    { id: "tutor", label: "Socratic Code Tutor", icon: GraduationCap },
    { id: "exam_prep", label: "Exam & Quiz Prep", icon: Sparkles },
    { id: "grader", label: "Assignment Grader", icon: CheckCircle2 },
    { id: "courseware", label: "Courseware RAG Index", icon: Library },
];
