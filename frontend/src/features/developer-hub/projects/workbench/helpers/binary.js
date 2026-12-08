/**
 * Nhận diện file nhị phân / tài liệu trong workspace IDE.
 *
 * Upload nhị phân được lưu dưới dạng data URL base64 (Postgres TEXT không giới
 * hạn 64KB), để tab IDE có thể render PDF/DOCX/XLSX/ảnh bằng các thư viện
 * viewer sẵn có thay vì đọc thành text làm hỏng file.
 */
export const DOCUMENT_EXTENSIONS = new Set([
    "pdf",
    "doc",
    "docx",
    "xls",
    "xlsx",
    "ppt",
    "pptx",
    "png",
    "jpg",
    "jpeg",
    "gif",
    "webp",
    "bmp",
    "zip",
    "rar",
    "7z",
]);

export const extensionOfPath = (path = "") => {
    const name = String(path || "");
    const clean = name.split("?")[0].split("#")[0];
    const dot = clean.lastIndexOf(".");
    return dot >= 0 ? clean.slice(dot + 1).toLowerCase() : "";
};

export const isBinaryExtension = (path) => DOCUMENT_EXTENSIONS.has(extensionOfPath(path));

/** Loại viewer phù hợp với phần mở rộng, null nếu chỉ tải về được. */
export const documentKindOfPath = (path) => {
    const ext = extensionOfPath(path);
    if (ext === "pdf") return "pdf";
    if (ext === "docx") return "word";
    if (ext === "xls" || ext === "xlsx") return "excel";
    if (["png", "jpg", "jpeg", "gif", "webp", "bmp"].includes(ext)) return "image";
    if (ext === "ppt" || ext === "pptx") return "slides";
    return null;
};

export const isBase64DataUrl = (value) =>
    typeof value === "string" && value.startsWith("data:") && value.includes(";base64,");

export const mimeTypeOfDataUrl = (dataUrl) => {
    const match = /^data:([^;,]+)/.exec(String(dataUrl || ""));
    return match ? match[1] : "application/octet-stream";
};

/** Data URL -> Blob (dùng fetch, xử lý sẵn base64 và tiết kiệm code decode). */
export const dataUrlToBlob = async (dataUrl) => {
    const response = await fetch(dataUrl);
    return response.blob();
};
