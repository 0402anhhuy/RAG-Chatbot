import { create } from "zustand";

/**
 * Cache nội dung file của Workbench, sống ngoài vòng đời component.
 *
 * - Chuyển sang tab khác rồi quay lại (component unmount/remount) vẫn mở file
 *   tức thì vì nội dung đã có sẵn, không gọi lại API.
 * - Dùng selector/getState() ở nơi chỉ cần đọc/ghi cache để không kéo theo
 *   re-render của cả trang Workbench.
 *
 * Mỗi entry giữ nguyên WorkbenchFileContentResponse (có updatedAt) để biết
 * cache còn khớp với file trong cây hay không.
 */
export const useWorkbenchFileCache = create((set, get) => ({
    entries: {},

    getFile: (id) => get().entries[id],

    putFile: (file) => {
        if (!file?.id) return;
        set((state) => ({
            entries: { ...state.entries, [file.id]: file },
        }));
    },

    removeFile: (id) => {
        if (!(id in get().entries)) return;
        set((state) => {
            const entries = { ...state.entries };
            delete entries[id];
            return { entries };
        });
    },

    clear: () => set({ entries: {} }),
}));

/** Truy cập cache ngoài React (handler, prefetch) mà không subscribe. */
export const fileCache = {
    get: (id) => useWorkbenchFileCache.getState().getFile(id),
    has: (id) => Boolean(useWorkbenchFileCache.getState().getFile(id)),
    put: (file) => useWorkbenchFileCache.getState().putFile(file),
    remove: (id) => useWorkbenchFileCache.getState().removeFile(id),
};
