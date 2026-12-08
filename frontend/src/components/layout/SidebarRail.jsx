import { useEffect, useRef, useState } from "react";
import { ChevronDown, LogOut, Menu, Search } from "lucide-react";
import ThemePicker from "@/components/theme/ThemePicker.jsx";
import { userSettingsApi } from "@/api/settings.js";
import { getSessionUserId } from "@/lib/session";
import "./SidebarRail.css";

const formatMoney = (value) => {
    const number = Number(value);
    return Number.isFinite(number) ? `$${number.toFixed(2)}` : "$0.00";
};

/**
 * Rail điều hướng dùng chung cho mọi hub (Developer Hub, Academy Hub, Project,
 * Workbench). Trước đây mỗi khu vực có một bản sidebar riêng (~1.300 dòng CSS
 * trùng nhau) — giờ chỉ còn cấu hình `items` khác nhau.
 *
 * @param {Array}  items        [{ id, label, icon }]
 * @param {string} activeId
 * @param {Function} onSelect
 * @param {boolean} collapsed
 * @param {Function} onToggleCollapse
 * @param {Function} onSearch
 * @param {string} searchLabel
 * @param {object} submenu      { parentId, items, activeId, onSelect }
 * @param {object} accountMenu  { items, onSelect, onLogout, version } — bật popup tài khoản
 */
const SidebarRail = ({
    items = [],
    activeId,
    onSelect,
    collapsed = false,
    onToggleCollapse,
    onSearch,
    searchLabel = "Search",
    profileName = "",
    profileSubtitle = "v1.0.0-rc-50-min",
    onProfileClick,
    accent = "default",
    submenu = null,
    accountMenu = null,
}) => {
    const [isSubmenuOpen, setIsSubmenuOpen] = useState(true);
    const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
    const [accountUsage, setAccountUsage] = useState(null);

    const profileButtonRef = useRef(null);
    const accountPopoverRef = useRef(null);
    const hasAccountMenu = Boolean(accountMenu);

    const handleItemClick = (item) => {
        if (!submenu || item.id !== submenu.parentId) {
            onSelect?.(item.id);
            return;
        }

        if (collapsed) {
            onToggleCollapse?.();
            setIsSubmenuOpen(true);
            onSelect?.(item.id);
            return;
        }

        if (activeId === submenu.parentId) {
            setIsSubmenuOpen((prev) => !prev);
        } else {
            onSelect?.(item.id);
            setIsSubmenuOpen(true);
        }
    };

    // Đóng popup tài khoản khi bấm ra ngoài hoặc nhấn Escape.
    useEffect(() => {
        if (!isAccountMenuOpen) return undefined;
        const handlePointerDown = (event) => {
            if (
                accountPopoverRef.current?.contains(event.target) ||
                profileButtonRef.current?.contains(event.target)
            ) {
                return;
            }
            setIsAccountMenuOpen(false);
        };
        const handleKeyDown = (event) => {
            if (event.key === "Escape") setIsAccountMenuOpen(false);
        };
        document.addEventListener("pointerdown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("pointerdown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [isAccountMenuOpen]);

    // Khi rail không còn cấu hình accountMenu thì đóng popup.
    useEffect(() => {
        if (!hasAccountMenu) setIsAccountMenuOpen(false);
    }, [hasAccountMenu]);

    // Lấy hạn mức Starter Kit để hiển thị thanh usage trong popup.
    useEffect(() => {
        if (!isAccountMenuOpen || !hasAccountMenu) return undefined;
        const userId = getSessionUserId();
        if (!userId) return undefined;
        let cancelled = false;
        userSettingsApi
            .get(userId)
            .then((data) => {
                if (!cancelled) setAccountUsage(data?.starterKitUsage || null);
            })
            .catch(() => {
                if (!cancelled) setAccountUsage(null);
            });
        return () => {
            cancelled = true;
        };
    }, [isAccountMenuOpen, hasAccountMenu]);

    const initials = (profileName || "HT").trim().slice(0, 2).toUpperCase();
    const usagePercent = Math.min(
        Math.max(Number(accountUsage?.percentUsed) || 0, 0),
        100,
    );

    return (
        <aside className={`ui-rail accent-${accent} ${collapsed ? "is-collapsed" : ""}`}>
            <div className="ui-rail-brand">
                <button
                    type="button"
                    className="ui-rail-toggle"
                    onClick={onToggleCollapse}
                    title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                >
                    <Menu size={16} />
                    {!collapsed && <span>MENU</span>}
                </button>
            </div>

            {onSearch && (
                <button
                    type="button"
                    className={collapsed ? "ui-rail-search-mini" : "ui-rail-search"}
                    onClick={onSearch}
                    title={collapsed ? "Search (Ctrl+K)" : undefined}
                >
                    <Search size={collapsed ? 15 : 14} />
                    {!collapsed && (
                        <>
                            <span>{searchLabel}</span>
                            <kbd>Ctrl+K</kbd>
                        </>
                    )}
                </button>
            )}

            <nav className="ui-rail-nav">
                {items.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeId === item.id;
                    const hasSubmenu = Boolean(submenu) && item.id === submenu.parentId;
                    const showSubmenu = hasSubmenu && !collapsed && isSubmenuOpen;

                    return (
                        <div key={item.id} className="ui-rail-item-wrap">
                            <button
                                type="button"
                                className={`ui-rail-item ${isActive ? "active" : ""}`}
                                onClick={() => handleItemClick(item)}
                                title={collapsed ? item.label : undefined}
                            >
                                <Icon size={16} className="ui-rail-glyph" />
                                {!collapsed && <span>{item.label}</span>}
                                {hasSubmenu && !collapsed && (
                                    <ChevronDown
                                        size={13}
                                        className={`ui-rail-caret ${showSubmenu ? "open" : ""}`}
                                    />
                                )}
                            </button>

                            {showSubmenu && (
                                <div className="ui-rail-submenu">
                                    {submenu.items.map((sub) => {
                                        const SubIcon = sub.icon;
                                        const isSubActive = submenu.activeId === sub.id;
                                        return (
                                            <button
                                                key={sub.id}
                                                type="button"
                                                className={`ui-rail-subitem ${isSubActive ? "active" : ""}`}
                                                onClick={() => submenu.onSelect?.(sub.id)}
                                            >
                                                <SubIcon size={13} />
                                                <span>{sub.label}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    );
                })}
            </nav>

            <div className="ui-rail-footer">
                <ThemePicker
                    direction="up"
                    showLabel={!collapsed}
                    iconSize={14}
                    triggerClassName="ui-rail-footer-row"
                />

                <button
                    ref={profileButtonRef}
                    type="button"
                    className={`ui-rail-profile ${isAccountMenuOpen ? "open" : ""}`}
                    onClick={() => {
                        if (accountMenu) {
                            setIsAccountMenuOpen((prev) => !prev);
                            return;
                        }
                        onProfileClick?.();
                    }}
                    title={
                        accountMenu
                            ? "Account menu"
                            : onProfileClick
                              ? "Return to hub"
                              : undefined
                    }
                    aria-haspopup={accountMenu ? "menu" : undefined}
                    aria-expanded={accountMenu ? isAccountMenuOpen : undefined}
                >
                    <span className="ui-rail-avatar">{initials}</span>
                    {!collapsed && (
                        <span className="ui-rail-user">
                            <strong>{profileName || "Guest"}</strong>
                            <small>{profileSubtitle}</small>
                        </span>
                    )}
                </button>

                {isAccountMenuOpen && accountMenu && (
                    <div
                        ref={accountPopoverRef}
                        className="ui-account-popover"
                        role="menu"
                        aria-label="Account menu"
                    >
                        <div className="ui-account-head">
                            <span className="ui-account-avatar">{initials}</span>
                            <div className="ui-account-identity">
                                <strong>{profileName || "Guest"}</strong>
                                <small>{profileSubtitle}</small>
                            </div>
                        </div>

                        {accountUsage && (
                            <div className="ui-account-usage">
                                <div className="ui-account-usage-row">
                                    <span>Starter Kit usage</span>
                                    <strong>
                                        {formatMoney(accountUsage.spent)} /{" "}
                                        {formatMoney(accountUsage.limit)}
                                    </strong>
                                </div>
                                <div className="ui-account-usage-bar">
                                    <span style={{ width: `${usagePercent}%` }} />
                                </div>
                            </div>
                        )}

                        <div className="ui-account-menu">
                            {(accountMenu.items || []).map((item) => {
                                const Icon = item.icon;
                                return (
                                    <button
                                        key={item.id}
                                        type="button"
                                        className={`ui-account-item ${
                                            activeId === item.id ? "is-active" : ""
                                        }`}
                                        role="menuitem"
                                        onClick={() => {
                                            setIsAccountMenuOpen(false);
                                            accountMenu.onSelect?.(item.id);
                                        }}
                                    >
                                        {Icon && <Icon size={15} />}
                                        <span>{item.label}</span>
                                    </button>
                                );
                            })}
                        </div>

                        {accountMenu.onLogout && (
                            <div className="ui-account-footer">
                                <button
                                    type="button"
                                    className="ui-account-logout"
                                    role="menuitem"
                                    onClick={() => {
                                        setIsAccountMenuOpen(false);
                                        accountMenu.onLogout();
                                    }}
                                >
                                    <LogOut size={15} />
                                    <span>Logout</span>
                                </button>
                            </div>
                        )}

                        <div className="ui-account-version">
                            {accountMenu.version || "v1.0.0-rc-50-min"}
                        </div>
                    </div>
                )}
            </div>
        </aside>
    );
};

export default SidebarRail;
