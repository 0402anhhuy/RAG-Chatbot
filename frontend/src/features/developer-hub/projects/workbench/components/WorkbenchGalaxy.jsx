import { useEffect, useMemo, useRef, useState } from "react";
import {
    AdditiveBlending,
    BufferGeometry,
    CanvasTexture,
    Color,
    Group,
    Line,
    LineBasicMaterial,
    Mesh,
    MeshBasicMaterial,
    PerspectiveCamera,
    Raycaster,
    Scene,
    SphereGeometry,
    Sprite,
    SpriteMaterial,
    Vector2,
    Vector3,
    WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
    ChevronDown,
    Folder,
    HelpCircle,
    PanelRight,
    RefreshCw,
    Search,
} from "lucide-react";

/**
 * Galaxy — bản đồ tri thức của workspace bằng Three.js.
 *
 * Dữ liệu lấy từ danh sách file thật của tab IDE: workspace (Project) chứa các
 * folder (Module), mỗi module chứa file (File). Node sáng theo số kết nối,
 * kích thước theo loại node; camera orbit/zoom bằng chuột, click node file để
 * mở trong IDE.
 */

const COLOR_PROJECT = "#5AA9FF";
const COLOR_FILE = "#FF7A59";
const COLOR_FILE_STRONG = "#FF4D6D";
const COLOR_EDGE = 0x7c5cff;

const hash01 = (seed) => {
    const value = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
    return value - Math.floor(value);
};

const colorForDegree = (degree) => {
    if (degree >= 12) return "#4AA8FF";
    if (degree >= 5) return "#A78BFA";
    if (degree >= 2) return "#FF7A59";
    return COLOR_FILE_STRONG;
};

const makeDotTexture = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 96;
    canvas.height = 96;
    const ctx = canvas.getContext("2d");
    const gradient = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.22, "rgba(255,255,255,0.85)");
    gradient.addColorStop(0.55, "rgba(255,255,255,0.22)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 96, 96);
    const texture = new CanvasTexture(canvas);
    texture.needsUpdate = true;
    return texture;
};

const buildGalaxyGraph = (files = []) => {
    const nodes = [];
    const edges = [];
    const nodeById = new Map();
    const groups = new Map();

    files.forEach((file) => {
        const path = String(file.path || file.name || "file");
        const segments = path.split("/");
        const folder = segments.length > 1 ? segments.slice(0, -1).join("/") : "root";
        const top = segments.length > 1 ? segments[0] : "root";
        const extension = String(file.extension || path.split(".").pop() || "txt").toLowerCase();
        if (!groups.has(folder)) groups.set(folder, []);
        groups.get(folder).push({ file, path, top, extension });
    });

    const project = {
        id: "workspace",
        type: "Project",
        label: "workspace",
        path: "/workspace",
        folderTop: null,
        fileType: "",
        degree: groups.size,
        x: 0,
        y: 0,
        z: 0,
        size: 2.6,
        color: COLOR_PROJECT,
        file: null,
    };
    nodes.push(project);
    nodeById.set(project.id, project);

    const folderNames = [...groups.keys()].sort();
    const moduleNodes = new Map();
    folderNames.forEach((folder, index) => {
        const angle = (index / Math.max(1, folderNames.length)) * Math.PI * 2;
        const ring = 7.6;
        const filesInFolder = groups.get(folder);
        const top = filesInFolder[0]?.top || "root";
        const node = {
            id: `module:${folder}`,
            type: "Module",
            label: folder,
            path: folder,
            folderTop: top,
            fileType: "",
            degree: filesInFolder.length,
            x: Math.cos(angle) * ring,
            y: (hash01(index + 1) - 0.5) * 4.2,
            z: Math.sin(angle) * ring * 0.55,
            size: 0.9 + Math.min(0.9, Math.log2(filesInFolder.length + 1) * 0.12),
            color: colorForDegree(filesInFolder.length),
            file: null,
        };
        moduleNodes.set(folder, node);
        nodes.push(node);
        nodeById.set(node.id, node);
        edges.push({
            id: `edge:workspace:${node.id}`,
            source: project.id,
            target: node.id,
            type: "contains_file",
        });

        filesInFolder.forEach((entry, fileIndex) => {
            const radius = 1.35 + hash01(index * 17 + fileIndex * 3) * 1.9;
            const spin =
                (fileIndex / Math.max(1, filesInFolder.length)) * Math.PI * 2 +
                hash01(index * 31 + fileIndex * 7) * 0.9;
            const fileNode = {
                id: `file:${entry.path}`,
                type: "File",
                label: entry.path.split("/").pop() || entry.path,
                path: entry.path,
                folderTop: entry.top,
                fileType: entry.extension,
                degree: 1,
                x: node.x + Math.cos(spin) * radius,
                y: node.y + Math.sin(spin) * radius * 0.62 + (hash01(fileIndex + 5) - 0.5),
                z: node.z + (hash01(index * 13 + fileIndex * 11) - 0.5) * 2.6,
                size: 0.42 + Math.min(0.42, Math.log2((entry.file.lineCount || 1) + 2) * 0.06),
                color: COLOR_FILE,
                file: entry.file,
            };
            nodes.push(fileNode);
            nodeById.set(fileNode.id, fileNode);
            edges.push({
                id: `edge:${node.id}:${fileNode.id}`,
                source: node.id,
                target: fileNode.id,
                type: "defines",
            });
        });
    });

    const nodeTypeCounts = { Project: 0, Module: 0, File: 0 };
    const edgeTypeCounts = { contains_file: 0, defines: 0 };
    const fileTypeCounts = {};
    const folderCounts = {};
    nodes.forEach((node) => {
        nodeTypeCounts[node.type] += 1;
        if (node.type === "File") {
            fileTypeCounts[node.fileType] = (fileTypeCounts[node.fileType] || 0) + 1;
            folderCounts[node.folderTop] = (folderCounts[node.folderTop] || 0) + 1;
        }
    });
    edges.forEach((edge) => {
        edgeTypeCounts[edge.type] = (edgeTypeCounts[edge.type] || 0) + 1;
    });

    return {
        nodes,
        edges,
        nodeById,
        nodeTypeCounts,
        edgeTypeCounts,
        fileTypeCounts,
        folderCounts,
    };
};

const NODE_DOT_TYPE_LABEL = {
    Project: "Project",
    Module: "Module",
    File: "File",
};

const WorkbenchGalaxy = ({ files = [], onOpenFile, onRefresh }) => {
    const canvasRef = useRef(null);
    const labelLayerRef = useRef(null);
    const apiRef = useRef({});
    const openRef = useRef(onOpenFile);
    openRef.current = onOpenFile;

    const graph = useMemo(() => buildGalaxyGraph(files), [files]);

    const [hiddenNodeTypes, setHiddenNodeTypes] = useState(() => new Set());
    const [hiddenEdgeTypes, setHiddenEdgeTypes] = useState(() => new Set());
    const [hiddenFileTypes, setHiddenFileTypes] = useState(() => new Set());
    const [searchQuery, setSearchQuery] = useState("");
    const [showLabels, setShowLabels] = useState(false);
    const [activeFolder, setActiveFolder] = useState(null);
    const [isFiltersOpen, setIsFiltersOpen] = useState(true);

    const query = searchQuery.trim().toLowerCase();

    const fileTypeList = useMemo(
        () =>
            Object.entries(graph.fileTypeCounts)
                .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
                .map(([type, count]) => ({ type, count })),
        [graph.fileTypeCounts],
    );
    const folderList = useMemo(
        () =>
            Object.entries(graph.folderCounts)
                .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
                .map(([folder, count]) => ({ folder, count })),
        [graph.folderCounts],
    );

    const visible = useMemo(() => {
        const nodeIds = new Set();
        const edgeIds = new Set();
        const matches = (node) =>
            !query ||
            node.label.toLowerCase().includes(query) ||
            node.path.toLowerCase().includes(query);
        const folderOk = (node) => !activeFolder || node.folderTop === activeFolder;

        const fileVisible = new Set();
        graph.nodes.forEach((node) => {
            if (node.type !== "File") return;
            if (hiddenNodeTypes.has("File")) return;
            if (hiddenFileTypes.has(node.fileType)) return;
            if (!folderOk(node)) return;
            if (!matches(node)) return;
            fileVisible.add(node.id);
        });

        graph.nodes.forEach((node) => {
            if (node.type === "File") {
                if (fileVisible.has(node.id)) nodeIds.add(node.id);
                return;
            }
            if (hiddenNodeTypes.has(node.type)) return;
            if (node.type === "Module") {
                if (!folderOk(node)) return;
                const hasChild = graph.edges.some(
                    (edge) => edge.source === node.id && fileVisible.has(edge.target),
                );
                if (hasChild || (query && matches(node))) nodeIds.add(node.id);
                return;
            }
            nodeIds.add(node.id);
        });

        graph.edges.forEach((edge) => {
            if (hiddenEdgeTypes.has(edge.type)) return;
            if (nodeIds.has(edge.source) && nodeIds.has(edge.target)) {
                edgeIds.add(edge.id);
            }
        });

        return { nodeIds, edgeIds };
    }, [
        graph,
        hiddenNodeTypes,
        hiddenEdgeTypes,
        hiddenFileTypes,
        activeFolder,
        query,
    ]);

    // Build the Three.js scene once per data set; filters are applied by reference.
    useEffect(() => {
        const canvas = canvasRef.current;
        const labelLayer = labelLayerRef.current;
        const container = canvas?.parentElement;
        if (!canvas || !labelLayer || !container) return undefined;

        const scene = new Scene();
        const camera = new PerspectiveCamera(50, 1, 0.1, 300);
        camera.position.set(0, 3.4, 23);

        const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        renderer.setClearColor(0x050508, 1);

        const controls = new OrbitControls(camera, canvas);
        controls.enableDamping = true;
        controls.dampingFactor = 0.08;
        controls.minDistance = 4;
        controls.maxDistance = 70;
        controls.autoRotate = false;

        const group = new Group();
        scene.add(group);

        const dotTexture = makeDotTexture();
        const objects = new Map();
        const labelEls = [];

        graph.nodes.forEach((node) => {
            const material = new SpriteMaterial({
                map: dotTexture,
                color: new Color(node.color),
                transparent: true,
                opacity: node.type === "File" ? 0.88 : 1,
                blending: AdditiveBlending,
                depthWrite: false,
            });
            const sprite = new Sprite(material);
            sprite.position.set(node.x, node.y, node.z);
            sprite.scale.setScalar(node.size);
            sprite.userData.nodeId = node.id;
            group.add(sprite);

            let core = null;
            if (node.type !== "File") {
                core = new Mesh(
                    new SphereGeometry(node.type === "Project" ? 0.62 : 0.34, 20, 20),
                    new MeshBasicMaterial({ color: new Color(node.color) }),
                );
                core.position.copy(sprite.position);
                group.add(core);
            }

            const labelEl = document.createElement("div");
            labelEl.className = `wb-galaxy-label is-${node.type.toLowerCase()}`;
            labelEl.textContent = node.label;
            labelEl.style.display = "none";
            labelLayer.appendChild(labelEl);
            labelEls.push(labelEl);

            objects.set(node.id, { node, sprite, core, labelEl, labelVisible: false });
        });

        const edgeObjects = graph.edges.map((edge) => {
            const source = graph.nodeById.get(edge.source);
            const target = graph.nodeById.get(edge.target);
            const geometry = new BufferGeometry().setFromPoints([
                new Vector3(source.x, source.y, source.z),
                new Vector3(target.x, target.y, target.z),
            ]);
            const material = new LineBasicMaterial({
                color: COLOR_EDGE,
                transparent: true,
                opacity: 0.32,
                blending: AdditiveBlending,
                depthWrite: false,
            });
            const line = new Line(geometry, material);
            line.userData.edgeId = edge.id;
            group.add(line);
            return { edge, line, geometry, material };
        });

        const pointer = new Vector2(-10, -10);
        const raycaster = new Raycaster();
        const projected = new Vector3();
        let hoveredId = null;
        let pointerInside = false;
        let rafId = 0;

        const view = {
            visibleNodeIds: new Set(),
            visibleEdgeIds: new Set(),
            showLabels: false,
            query: "",
        };

        const applyView = (nextView) => {
            Object.assign(view, nextView);
            objects.forEach((object, id) => {
                const isVisible = view.visibleNodeIds.has(id);
                object.sprite.visible = isVisible;
                if (object.core) object.core.visible = isVisible;
                object.labelVisible =
                    isVisible &&
                    (view.showLabels ||
                        object.node.type !== "File" ||
                        Boolean(view.query && object.node.path.toLowerCase().includes(view.query)) ||
                        hoveredId === id);
            });
            edgeObjects.forEach(({ edge, line }) => {
                line.visible =
                    view.visibleEdgeIds.has(edge.id) &&
                    view.visibleNodeIds.has(edge.source) &&
                    view.visibleNodeIds.has(edge.target);
            });
        };

        const setHovered = (id) => {
            if (hoveredId === id) return;
            if (hoveredId) {
                const previous = objects.get(hoveredId);
                if (previous) {
                    previous.sprite.scale.setScalar(previous.node.size);
                    previous.sprite.material.opacity =
                        previous.node.type === "File" ? 0.88 : 1;
                    previous.labelEl.classList.remove("is-hovered");
                }
            }
            hoveredId = id;
            if (hoveredId) {
                const current = objects.get(hoveredId);
                if (current) {
                    current.sprite.scale.setScalar(current.node.size * 1.45);
                    current.sprite.material.opacity = 1;
                    current.labelEl.classList.add("is-hovered");
                }
            }
            applyView(view);
            canvas.style.cursor = hoveredId ? "pointer" : "grab";
        };

        const updateLabels = () => {
            const width = container.clientWidth;
            const height = container.clientHeight;
            objects.forEach((object) => {
                const { sprite, labelEl, labelVisible } = object;
                if (!labelVisible || !sprite.visible) {
                    labelEl.style.display = "none";
                    return;
                }
                projected.copy(sprite.position).project(camera);
                if (projected.z < -1 || projected.z > 1) {
                    labelEl.style.display = "none";
                    return;
                }
                const x = (projected.x * 0.5 + 0.5) * width;
                const y = (-projected.y * 0.5 + 0.5) * height;
                labelEl.style.display = "block";
                labelEl.style.transform = `translate(-50%, -50%) translate(${x}px, ${
                    y + 14 + object.node.size * 2
                }px)`;
            });
        };

        const render = () => {
            rafId = window.requestAnimationFrame(render);
            controls.update();
            if (pointerInside) {
                raycaster.setFromCamera(pointer, camera);
                const candidates = [];
                objects.forEach((object) => {
                    if (object.sprite.visible) candidates.push(object.sprite);
                });
                const hit = raycaster.intersectObjects(candidates, false)[0];
                setHovered(hit?.object?.userData?.nodeId || null);
            }
            renderer.render(scene, camera);
            updateLabels();
        };

        const resize = () => {
            const width = container.clientWidth;
            const height = container.clientHeight;
            if (!width || !height) return;
            renderer.setSize(width, height, false);
            camera.aspect = width / height;
            camera.updateProjectionMatrix();
        };

        const onPointerMove = (event) => {
            const rect = canvas.getBoundingClientRect();
            pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
            pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
            pointerInside = true;
        };

        const onPointerLeave = () => {
            pointerInside = false;
            setHovered(null);
        };

        const onClick = () => {
            if (!hoveredId) return;
            const object = objects.get(hoveredId);
            if (object?.node.file) {
                openRef.current?.(object.node.file);
            } else if (object) {
                controls.target.set(
                    object.node.x,
                    object.node.y,
                    object.node.z,
                );
            }
        };

        const observer = new ResizeObserver(resize);
        observer.observe(container);
        resize();
        applyView(view);
        canvas.style.cursor = "grab";
        canvas.addEventListener("pointermove", onPointerMove);
        canvas.addEventListener("pointerleave", onPointerLeave);
        canvas.addEventListener("pointerdown", onClick);
        render();

        apiRef.current = { applyView };

        return () => {
            window.cancelAnimationFrame(rafId);
            observer.disconnect();
            canvas.removeEventListener("pointermove", onPointerMove);
            canvas.removeEventListener("pointerleave", onPointerLeave);
            canvas.removeEventListener("pointerdown", onClick);
            controls.dispose();
            labelEls.forEach((labelEl) => labelEl.remove());
            objects.forEach((object) => {
                object.sprite.material.dispose();
                if (object.core) {
                    object.core.geometry.dispose();
                    object.core.material.dispose();
                }
            });
            edgeObjects.forEach(({ geometry, material }) => {
                geometry.dispose();
                material.dispose();
            });
            dotTexture.dispose();
            renderer.dispose();
            apiRef.current = {};
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [graph]);

    useEffect(() => {
        apiRef.current.applyView?.({
            visibleNodeIds: visible.nodeIds,
            visibleEdgeIds: visible.edgeIds,
            showLabels,
            query,
        });
    }, [visible, showLabels, query]);

    const toggleSet = (setter, value) => {
        setter((prev) => {
            const next = new Set(prev);
            if (next.has(value)) next.delete(value);
            else next.add(value);
            return next;
        });
    };

    const selectAll = () => {
        setHiddenNodeTypes(new Set());
        setHiddenEdgeTypes(new Set());
        setHiddenFileTypes(new Set());
        setActiveFolder(null);
    };
    const selectNone = () => {
        setHiddenNodeTypes(new Set(["Project", "Module", "File"]));
        setHiddenEdgeTypes(new Set(Object.keys(graph.edgeTypeCounts)));
        setHiddenFileTypes(new Set(Object.keys(graph.fileTypeCounts)));
    };

    return (
        <div className="wb-galaxy-page">
            {isFiltersOpen && (
                <aside className="wb-galaxy-filters">
                    <div className="wb-galaxy-filters-head">
                        <strong>FILTERS</strong>
                        <div>
                            <button type="button" onClick={selectAll}>
                                All
                            </button>
                            <span />
                            <button type="button" onClick={selectNone}>
                                None
                            </button>
                        </div>
                    </div>

                    <div className="wb-galaxy-filter-scroll">
                        <div className="wb-galaxy-filter-group">
                            <div className="wb-galaxy-group-head">
                                <button type="button">
                                    <ChevronDown size={11} /> Nodes
                                </button>
                                <span>all</span>
                            </div>
                            <div className="wb-galaxy-chip-row">
                                {Object.entries(graph.nodeTypeCounts).map(([type, count]) => (
                                    <button
                                        key={type}
                                        type="button"
                                        className={`wb-galaxy-chip ${
                                            hiddenNodeTypes.has(type) ? "is-off" : ""
                                        }`}
                                        onClick={() => toggleSet(setHiddenNodeTypes, type)}
                                    >
                                        <i className={`dot ${type.toLowerCase()}`} />
                                        {NODE_DOT_TYPE_LABEL[type]}
                                        <b>{count}</b>
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="wb-galaxy-filter-group">
                            <div className="wb-galaxy-group-head">
                                <button type="button">
                                    <ChevronDown size={11} /> Edges
                                </button>
                                <span>all</span>
                            </div>
                            <div className="wb-galaxy-chip-row">
                                {Object.entries(graph.edgeTypeCounts).map(([type, count]) => (
                                    <button
                                        key={type}
                                        type="button"
                                        className={`wb-galaxy-chip edge ${
                                            hiddenEdgeTypes.has(type) ? "is-off" : ""
                                        }`}
                                        onClick={() => toggleSet(setHiddenEdgeTypes, type)}
                                    >
                                        <i className="dot edge" />
                                        {type.replace(/_/g, " ")}
                                        <b>{count}</b>
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="wb-galaxy-filter-group">
                            <div className="wb-galaxy-group-head">
                                <button type="button">
                                    <ChevronDown size={11} /> File types
                                </button>
                                <span>all</span>
                            </div>
                            <div className="wb-galaxy-chip-row">
                                {fileTypeList.map(({ type, count }) => (
                                    <button
                                        key={type}
                                        type="button"
                                        className={`wb-galaxy-chip filetype ${
                                            hiddenFileTypes.has(type) ? "is-off" : ""
                                        }`}
                                        onClick={() => toggleSet(setHiddenFileTypes, type)}
                                    >
                                        {type}
                                        <b>{count}</b>
                                    </button>
                                ))}
                            </div>
                        </div>

                        <label className="wb-galaxy-show-labels">
                            <input
                                type="checkbox"
                                checked={showLabels}
                                onChange={(event) => setShowLabels(event.target.checked)}
                            />
                            Show labels
                        </label>

                        <div className="wb-galaxy-search">
                            <Search size={13} />
                            <input
                                type="text"
                                placeholder="Search nodes..."
                                value={searchQuery}
                                onChange={(event) => setSearchQuery(event.target.value)}
                            />
                        </div>

                        <div className="wb-galaxy-folder-list">
                            {folderList.map(({ folder, count }) => (
                                <button
                                    key={folder}
                                    type="button"
                                    className={`wb-galaxy-folder ${
                                        activeFolder === folder ? "is-active" : ""
                                    }`}
                                    onClick={() =>
                                        setActiveFolder((prev) =>
                                            prev === folder ? null : folder,
                                        )
                                    }
                                    title={folder}
                                >
                                    <Folder size={12} />
                                    <span>{folder}</span>
                                    <b>{count}</b>
                                </button>
                            ))}
                        </div>
                    </div>
                </aside>
            )}

            <section className="wb-galaxy-main">
                <header className="wb-galaxy-topbar">
                    <div className="wb-galaxy-topbar-left">
                        <button
                            type="button"
                            className="wb-galaxy-icon-btn"
                            title={isFiltersOpen ? "Hide filters" : "Show filters"}
                            onClick={() => setIsFiltersOpen((open) => !open)}
                        >
                            <PanelRight size={15} />
                        </button>
                        <span className="wb-galaxy-crumb">
                            <span>Galaxy</span>
                            <b>/workspace</b>
                        </span>
                    </div>
                    <button
                        type="button"
                        className="wb-galaxy-icon-btn"
                        title="Refresh workspace graph"
                        onClick={() => onRefresh?.()}
                    >
                        <RefreshCw size={15} />
                    </button>
                </header>

                <div className="wb-galaxy-canvas-wrap">
                    <canvas ref={canvasRef} className="wb-galaxy-canvas" />
                    <div ref={labelLayerRef} className="wb-galaxy-label-layer" />

                    <div className="wb-galaxy-node-count">
                        {visible.nodeIds.size} nodes / {visible.edgeIds.size} edges
                    </div>

                    <button
                        type="button"
                        className="wb-galaxy-help"
                        title="Drag to orbit · scroll to zoom · click a node to open it"
                    >
                        <HelpCircle size={20} />
                    </button>

                    <div className="wb-galaxy-footer-legend">
                        <div>
                            <span>connections</span>
                            <i style={{ background: "#FF4D6D" }} />
                            <i style={{ background: "#FF7A59" }} />
                            <i style={{ background: "#A78BFA" }} />
                            <i style={{ background: "#4AA8FF" }} />
                            <span>few → many</span>
                        </div>
                        <small>color &amp; glow = connections · size = node type</small>
                    </div>
                </div>
            </section>
        </div>
    );
};

export default WorkbenchGalaxy;
