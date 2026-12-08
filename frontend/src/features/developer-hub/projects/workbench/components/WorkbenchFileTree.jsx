import { memo } from "react";
import {
    ChevronDown,
    ChevronRight,
    FileCode,
    FileText,
    Folder,
    FolderOpen,
    MoreVertical,
} from "lucide-react";
import GitMarkIcon from "@/features/developer-hub/projects/workbench/components/GitMarkIcon.jsx";

const FILE_ICON_BY_LANGUAGE = {
    java: FileCode,
    javascript: FileCode,
    typescript: FileCode,
    python: FileCode,
    json: FileCode,
    sql: FileCode,
    html: FileCode,
    css: FileCode,
};

const iconFor = (node) => {
    if (node.kind === "folder") return null;
    if (node.name === ".gitignore") return GitMarkIcon;
    return FILE_ICON_BY_LANGUAGE[node.language] || FileText;
};

const TreeNode = ({
    node,
    depth,
    expanded,
    activePath,
    onToggleFolder,
    onOpenFile,
    onMore,
    onPrefetchFile,
}) => {
    const indent = { paddingLeft: `${8 + depth * 12}px` };

    if (node.kind === "folder") {
        const isOpen = expanded.has(node.path);
        return (
            <div className="wb-tree-branch">
                <div className="wb-tree-row-wrap">
                    <button
                        type="button"
                        className="wb-tree-row folder"
                        style={indent}
                        onClick={() => onToggleFolder(node.path)}
                    >
                        {isOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                        {isOpen ? (
                            <FolderOpen size={13} className="wb-tree-folder-icon" />
                        ) : (
                            <Folder size={13} className="wb-tree-folder-icon" />
                        )}
                        <span className="wb-tree-label">{node.name}</span>
                    </button>
                    {onMore && (
                        <button
                            type="button"
                            className="wb-tree-more"
                            title="Folder actions"
                            aria-label={`Actions for folder ${node.name}`}
                            onClick={(event) => {
                                event.stopPropagation();
                                onMore(node, event);
                            }}
                        >
                            <MoreVertical size={13} />
                        </button>
                    )}
                </div>
                {isOpen &&
                    node.children.map((child) => (
                        <TreeNode
                            key={`${child.kind}:${child.path}`}
                            node={child}
                            depth={depth + 1}
                            expanded={expanded}
                            activePath={activePath}
                            onToggleFolder={onToggleFolder}
                            onOpenFile={onOpenFile}
                            onMore={onMore}
                            onPrefetchFile={onPrefetchFile}
                        />
                    ))}
            </div>
        );
    }

    const Icon = iconFor(node);
    const isActive = activePath === node.path;

    return (
        <div className="wb-tree-row-wrap">
            <button
                type="button"
                className={`wb-tree-row file ${isActive ? "active" : ""}`}
                style={indent}
                onClick={() => onOpenFile(node)}
                onMouseEnter={() => onPrefetchFile?.(node)}
                title={node.path}
            >
                <Icon size={13} className="wb-tree-file-icon" />
                <span className="wb-tree-label">{node.name}</span>
                {node.editedByUser && (
                    <span className="wb-git-badge modified" title="Edited by you">
                        M
                    </span>
                )}
            </button>
            {onMore && (
                <button
                    type="button"
                    className="wb-tree-more"
                    title="File actions"
                    aria-label={`Actions for file ${node.name}`}
                    onClick={(event) => {
                        event.stopPropagation();
                        onMore(node, event);
                    }}
                >
                    <MoreVertical size={13} />
                </button>
            )}
        </div>
    );
};

const WorkbenchFileTree = ({
    nodes = [],
    expanded,
    activePath,
    onToggleFolder,
    onOpenFile,
    onMore,
    onPrefetchFile,
}) => {
    if (!nodes.length) {
        return null;
    }
    return (
        <div className="wb-tree-scroll">
            {nodes.map((node) => (
                <TreeNode
                    key={`${node.kind}:${node.path}`}
                    node={node}
                    depth={0}
                    expanded={expanded}
                    activePath={activePath}
                    onToggleFolder={onToggleFolder}
                    onOpenFile={onOpenFile}
                    onMore={onMore}
                    onPrefetchFile={onPrefetchFile}
                />
            ))}
        </div>
    );
};

export default memo(WorkbenchFileTree);
