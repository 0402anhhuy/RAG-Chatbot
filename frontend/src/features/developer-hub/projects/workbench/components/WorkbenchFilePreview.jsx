import { useRef } from "react";
import { FileWarning, Upload } from "lucide-react";
import DocumentPreviewStage from "@/features/academy-hub/documents/components/DocumentPreviewStage.jsx";
import {
    documentKindOfPath,
    extensionOfPath,
    isBase64DataUrl,
} from "@/features/developer-hub/projects/workbench/helpers/binary.js";

/**
 * Viewer cho file nhị phân trong tab IDE: PDF / Word / Excel / PowerPoint / ảnh.
 * Dùng chung khung xem và luồng render của tab Documents (Academy Hub) để hai
 * nơi hiển thị tài liệu giống nhau. Nội dung file là data URL base64 do backend
 * trả về.
 */
const WorkbenchFilePreview = ({ file, content, onReplaceFile }) => {
    const fileInputRef = useRef(null);
    const path = file?.path || file?.name || "";
    const kind = documentKindOfPath(path);
    const ext = extensionOfPath(path);
    const dataUrl = isBase64DataUrl(content) ? content : "";

    const handlePickReplacement = (event) => {
        const picked = event.target.files?.[0];
        event.target.value = "";
        if (!picked || !onReplaceFile) return;
        const reader = new FileReader();
        reader.onload = () => onReplaceFile(picked, String(reader.result ?? ""));
        reader.readAsDataURL(picked);
    };

    if (!dataUrl) {
        return (
            <div className="wb-doc-preview-fallback">
                <FileWarning size={26} />
                <strong>This file has no binary content</strong>
                <p>
                    It was uploaded before binary preview existed (stored as plain text), so
                    it cannot be rendered. Upload the original file again to replace it.
                </p>
                {onReplaceFile && (
                    <>
                        <button
                            type="button"
                            className="btn-wb-mini primary"
                            onClick={() => fileInputRef.current?.click()}
                        >
                            <Upload size={13} />
                            <span>Upload original file</span>
                        </button>
                        <input
                            ref={fileInputRef}
                            type="file"
                            hidden
                            onChange={handlePickReplacement}
                        />
                    </>
                )}
            </div>
        );
    }

    if (!kind) {
        return (
            <div className="wb-doc-preview-fallback">
                <FileWarning size={26} />
                <strong>Preview not supported for this file type</strong>
                <p>Use the download button in the editor toolbar to open it locally.</p>
            </div>
        );
    }

    if (kind === "image") {
        return (
            <div className="wb-doc-preview wb-doc-preview-image">
                <img src={dataUrl} alt={file?.name || "Image"} />
            </div>
        );
    }

    if (kind === "slides" && ext === "ppt") {
        return (
            <div className="wb-doc-preview-fallback">
                <FileWarning size={26} />
                <strong>Slides preview is not available for legacy .ppt</strong>
                <p>
                    .ppt is a legacy binary format. Convert it to .pptx or use the download
                    button to open the presentation locally.
                </p>
            </div>
        );
    }

    return <DocumentPreviewStage kind={kind} source={dataUrl} />;
};

export default WorkbenchFilePreview;
