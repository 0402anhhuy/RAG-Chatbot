import { useState } from "react";
import { ArrowLeft, Bot, FileText, Loader2, Send } from "lucide-react";
import { academyToolApi } from "@/api";
import CustomSelector from "@/components/selector/CustomSelector.jsx";
import { useToast } from "@/context/ToastContext.jsx";
import { useAsyncData } from "@/hooks/useAsyncData.js";
import "@/features/academy-hub/tools/workspaces/EduWorkspaces.css";
import { getSessionUser } from "@/lib/session";


/**
 * Gia sÆ° há»i Ä‘Ã¡p trÃªn tÃ i liá»‡u THáº¬T cá»§a ngÆ°á»i há»c: BE tÃ¬m cÃ¡c Ä‘oáº¡n trong nguá»“n Ä‘Ã£
 * chá»n rá»“i tráº£ vá» tá»«ng bÆ°á»›c kÃ¨m cÃ¢u há»i gá»£i má»Ÿ. KhÃ´ng cÃ³ ná»™i dung soáº¡n sáºµn.
 */
export const SocraticTutorWorkspace = ({ workspaceId = null, onBackToHub }) => {
    const sessionUser = getSessionUser();
    const { showToast } = useToast();

    const [sources, setSources] = useState([]);
    const [selectedDocId, setSelectedDocId] = useState("");
    const [messages, setMessages] = useState([]);
    const [input, setInput] = useState("");
    const [running, setRunning] = useState(false);

    // ---------------------------------------------------------------- context
    const { loading: loadingContext } = useAsyncData(
        () => academyToolApi.context(sessionUser.id, "tutor", workspaceId),
        [sessionUser?.id, workspaceId],
        {
            enabled: Boolean(sessionUser?.id && workspaceId),
            onSuccess: (context) => {
                setSources(context?.sources || []);
                setSelectedDocId((prev) => prev || context?.sources?.[0]?.id || "");
            },
            onError: (err) => showToast(err.message || "Unable to load your course material.", "error"),
        },
    );

    // -------------------------------------------------------------------- run
    const askTutor = async () => {
        const question = input.trim();
        if (!question || running) return;
        if (!sessionUser?.id) {
            showToast("Please sign in again to use the tutor.", "error");
            return;
        }

        setMessages((prev) => [...prev, { role: "user", text: question }]);
        setInput("");
        try {
            setRunning(true);
            const result = await academyToolApi.run(sessionUser.id, "tutor", workspaceId, {
                documentIds: selectedDocId ? [selectedDocId] : [],
                prompt: question,
            });

            const citations = result?.citations || [];
            setMessages((prev) => [
                ...prev,
                {
                    role: "assistant",
                    text: result?.summary || "No passages found.",
                    steps: citations.map((citation) => ({
                        text: citation.snippet,
                        source: citation.name,
                        terms: citation.matchedTerms,
                    })),
                },
            ]);
        } catch (err) {
            showToast(err.message || "The tutor could not answer that question.", "error");
        } finally {
            setRunning(false);
        }
    };

    const selectedSource = sources.find((source) => source.id === selectedDocId);
    const sourceOptions = sources.map((source) => ({
        value: source.id,
        label: `${source.name}${source.ready ? "" : " (indexing)"}`,
    }));

    return (
        <div className="edu-workspace-root">
            <header className="workspace-header-bar">
                <button type="button" className="btn-back-hub" onClick={onBackToHub}>
                    <ArrowLeft size={14} /> Back to Edu Tools
                </button>
                <div className="workspace-meta-tag">
                    <span className="badge-socratic">SOCRATIC AI</span>
                    <strong>Socratic Code Tutor</strong>
                    {selectedSource && (
                        <span className="module-crumb">
                            {selectedSource.courseCode || "GEN"} Â· {selectedSource.chunkCount}{" "}
                            chunks
                        </span>
                    )}
                </div>
            </header>

            <div className="workspace-double-pane">
                {/* TÃ i liá»‡u Ä‘ang dÃ¹ng lÃ m cÄƒn cá»© */}
                <div className="workspace-canvas-panel">
                    <div className="panel-tab-title">
                        <FileText size={14} color="var(--success)" />
                        <span>{loadingContext ? "Loading sources..." : "Source material"}</span>
                    </div>

                    {loadingContext ? (
                        <div className="ws-empty-state">
                            <Loader2 size={16} className="ws-spinner" />
                            <span>Loading your documents...</span>
                        </div>
                    ) : sources.length === 0 ? (
                        <div className="ws-empty-state">
                            <span>
                                No course material yet. Upload a PDF or text file in Documents, then
                                come back.
                            </span>
                        </div>
                    ) : (
                        <div className="ws-source-list">
                            <div className="ws-source-selector">
                                <CustomSelector
                                    options={sourceOptions}
                                    value={selectedDocId}
                                    onChange={(value) => setSelectedDocId(value)}
                                    placeholder="Choose a source..."
                                />
                            </div>

                            <dl className="ws-source-facts">
                                <div>
                                    <dt>File</dt>
                                    <dd>{selectedSource?.name || "â€”"}</dd>
                                </div>
                                <div>
                                    <dt>Course</dt>
                                    <dd>{selectedSource?.courseCode || "GEN"}</dd>
                                </div>
                                <div>
                                    <dt>Chunks</dt>
                                    <dd>{selectedSource?.chunkCount ?? 0}</dd>
                                </div>
                                <div>
                                    <dt>Status</dt>
                                    <dd>{selectedSource?.ready ? "Indexed" : "Indexing"}</dd>
                                </div>
                            </dl>
                        </div>
                    )}
                </div>

                {/* Há»™i thoáº¡i vá»›i gia sÆ° */}
                <div className="workspace-side-agent">
                    <div className="agent-title-bar">
                        <div className="agent-title-lead">
                            <Bot size={15} color="var(--success)" />
                            <strong>Socratic Mentoring Assistant</strong>
                        </div>
                        <span className="tutor-mode-tag">Guided Mode</span>
                    </div>

                    <div className="agent-conversation-flow">
                        {messages.length === 0 && (
                            <div className="ws-chat-hint">
                                Ask a question about the selected document. The tutor quotes the
                                passages it finds and turns them into guiding steps.
                            </div>
                        )}
                        {messages.map((message, index) => (
                            <div key={index} className={`chat-bubble-row ${message.role}`}>
                                <div className="chat-bubble-content">
                                    {message.text}
                                    {message.steps?.length > 0 && (
                                        <ol className="ws-step-list">
                                            {message.steps.map((step, stepIndex) => (
                                                <li key={stepIndex}>
                                                    <p>{step.text}</p>
                                                    <span>{step.source}</span>
                                                </li>
                                            ))}
                                        </ol>
                                    )}
                                </div>
                            </div>
                        ))}
                        {running && (
                            <div className="chat-bubble-row assistant">
                                <div className="chat-bubble-content ws-typing">
                                    <Loader2 size={13} className="ws-spinner" /> Reading your
                                    sources...
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="agent-composer-box">
                        <div className="input-with-send">
                            <input
                                type="text"
                                placeholder="Ask about the selected document..."
                                value={input}
                                onChange={(event) => setInput(event.target.value)}
                                onKeyDown={(event) => {
                                    if (event.key === "Enter") askTutor();
                                }}
                                disabled={running || sources.length === 0}
                            />
                            <button
                                type="button"
                                className="btn-send-agent"
                                onClick={askTutor}
                                disabled={running || !input.trim() || sources.length === 0}
                            >
                                <Send size={14} />
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

