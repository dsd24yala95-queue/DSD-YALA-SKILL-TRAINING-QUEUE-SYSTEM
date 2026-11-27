"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";
import CommandPaletteModal from "@/components/CommandPaletteModal";

interface MenuItem {
    href: string;
    icon: string;
    label: string;
    badgeKey?: "pendingQueues" | "unreadChats";
    accentColor?: string;
}

interface MenuGroup {
    id: string;
    title: string;
    items: MenuItem[];
}

const MENU_GROUPS: MenuGroup[] = [
    {
        id: "operations",
        title: "งานประจำวัน",
        items: [
            { href: "/admin", icon: "fa-chart-pie", label: "แดชบอร์ด" },
            { href: "/admin/queue", icon: "fa-list-check", label: "จัดการคิว", badgeKey: "pendingQueues" },
            { href: "/admin/walkin", icon: "fa-person-walking-arrow-right", label: "ลงทะเบียน Walk-in" },
        ],
    },
    {
        id: "catalog",
        title: "หลักสูตรและสมาชิก",
        items: [
            { href: "/admin/training", icon: "fa-graduation-cap", label: "การฝึกอบรม" },
            { href: "/admin/testing", icon: "fa-clipboard-check", label: "การทดสอบมาตรฐาน" },
            { href: "/admin/members", icon: "fa-users", label: "ข้อมูลสมาชิก" },
        ],
    },
    {
        id: "engagement",
        title: "การสื่อสาร",
        items: [
            { href: "/admin/line-chat", icon: "fa-comments", label: "แชทสด LINE", badgeKey: "unreadChats", accentColor: "text-emerald-400" },
            { href: "/admin/line-oa", icon: "fa-brands fa-line", label: "จัดการ LINE OA", accentColor: "text-emerald-400" },
            { href: "/admin/news", icon: "fa-newspaper", label: "ข่าวสารและประกาศ" },
        ],
    },
    {
        id: "insights",
        title: "รายงานและระบบ",
        items: [
            { href: "/admin/analytics", icon: "fa-chart-line", label: "สถิติและวิเคราะห์" },
            { href: "/admin/report", icon: "fa-file-chart-column", label: "รายงานสรุปผล" },
            { href: "/admin/export-json", icon: "fa-file-code", label: "ส่งออก DSD JSON", accentColor: "text-indigo-400" },
            { href: "/admin/officers", icon: "fa-user-shield", label: "จัดการเจ้าหน้าที่" },
        ],
    },
];

const ALL_ITEMS = MENU_GROUPS.flatMap((g) => g.items);

export default function AdminSidebar() {
    const pathname = usePathname();
    const router = useRouter();
    const { user, profile, logout } = useAuth();
    const [mobileOpen, setMobileOpen] = useState(false);
    const [isCollapsed, setIsCollapsed] = useState(false);
    const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
    const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
    const [exportJsonOpen, setExportJsonOpen] = useState(false);
    const [courses, setCourses] = useState<{ id: string; name: string }[]>([]);
    const [branches, setBranches] = useState<{ id: string; name: string }[]>([]);
    const [badges, setBadges] = useState<{ pendingQueues: number; unreadChats: number }>({
        pendingQueues: 0,
        unreadChats: 0,
    });
    const profileRef = useRef<HTMLDivElement>(null);

    // Auto expand exportJson submenu if currently on /admin/export-json
    useEffect(() => {
        if (pathname?.startsWith("/admin/export-json")) {
            setExportJsonOpen(true);
        }
    }, [pathname]);

    // Fetch master data for Export JSON submenu + live operational badges
    useEffect(() => {
        let active = true;

        const fetchMasterData = async () => {
            try {
                const [cRes, bRes] = await Promise.all([
                    fetch("/api/master/courses"),
                    fetch("/api/master/branches"),
                ]);
                if (!active) return;
                if (cRes.ok) {
                    const cData: unknown = await cRes.json();
                    if (Array.isArray(cData)) {
                        setCourses(cData.slice(0, 6).map((c: any) => ({ id: c.id, name: c.courseName })));
                    }
                }
                if (bRes.ok) {
                    const bData: unknown = await bRes.json();
                    if (Array.isArray(bData)) {
                        setBranches(bData.slice(0, 6).map((b: any) => ({ id: b.id, name: b.branchName })));
                    }
                }
            } catch {
                // Silent error for sidebar helper
            }
        };

        const fetchBadges = async () => {
            try {
                const [statsRes, chatRes] = await Promise.all([
                    fetch("/api/admin/stats"),
                    fetch("/api/admin/line-chat"),
                ]);
                if (!active) return;
                let pendingQueues = 0;
                let unreadChats = 0;
                if (statsRes.ok) {
                    const s: any = await statsRes.json();
                    pendingQueues = Number(s?.queueStats?.pending || 0);
                }
                if (chatRes.ok) {
                    const c: any = await chatRes.json();
                    unreadChats = Number(c?.totalUnread || 0);
                }
                setBadges({ pendingQueues, unreadChats });
            } catch {
                // Silent error for live badges
            }
        };

        fetchMasterData();
        fetchBadges();
        const interval = setInterval(fetchBadges, 60000);
        return () => {
            active = false;
            clearInterval(interval);
        };
    }, []);

    // Global Ctrl+K / Cmd+K listener
    useEffect(() => {
        const handleGlobalKeyDown = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
                e.preventDefault();
                setCommandPaletteOpen((prev) => !prev);
            }
        };
        window.addEventListener("keydown", handleGlobalKeyDown);
        return () => window.removeEventListener("keydown", handleGlobalKeyDown);
    }, []);

    // Listen for custom open drawer event from AdminBottomNav
    useEffect(() => {
        const handleOpenDrawer = () => setMobileOpen(true);
        window.addEventListener("open-admin-drawer", handleOpenDrawer);
        return () => window.removeEventListener("open-admin-drawer", handleOpenDrawer);
    }, []);

    // Restore collapsed preference from localStorage
    useEffect(() => {
        const saved = localStorage.getItem("dsd_admin_sidebar_collapsed");
        if (saved !== null) {
            setIsCollapsed(saved === "true");
        }
    }, []);

    // Close profile dropdown when clicking outside
    useEffect(() => {
        const handleClickOutside = (e: MouseEvent) => {
            if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
                setProfileDropdownOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const toggleCollapse = () => {
        setIsCollapsed((prev) => {
            const next = !prev;
            localStorage.setItem("dsd_admin_sidebar_collapsed", String(next));
            return next;
        });
    };

    const handleLogout = async () => {
        const toastId = toast.loading("กำลังออกจากระบบ...");
        try {
            await logout();
            toast.success("ออกจากระบบสำเร็จ!", { id: toastId });
            router.push("/login/admin");
        } catch (error: any) {
            console.error("Admin logout error:", error);
            toast.error("เกิดข้อผิดพลาดในการออกจากระบบ", { id: toastId });
        }
    };

    const currentItem = ALL_ITEMS.find((item) => item.href === pathname);
    const displayName = profile?.fullName || user?.name || user?.fullName || "ผู้ดูแลระบบ";
    const displaySub = profile?.phoneNumber || user?.phoneNumber || "สพร.24 ยะลา";
    const roleLabel = user?.role?.includes("admin") ? "Super Admin" : "เจ้าหน้าที่ สพร.24";

    const getBadgeCount = (key?: "pendingQueues" | "unreadChats") => {
        if (!key) return 0;
        return badges[key] || 0;
    };

    return (
        <>
            {/* 📱 Mobile & Tablet Top Bar */}
            <div className="lg:hidden bg-[#0B1120]/95 backdrop-blur-xl text-white px-4 py-3 flex items-center justify-between border-b border-white/[0.08] sticky top-0 z-40 shadow-lg">
                <Link href="/admin" className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-purple-600 flex items-center justify-center shadow-md shadow-indigo-500/25 ring-1 ring-white/20">
                        <span className="text-white font-black text-xs">ส</span>
                    </div>
                    <div>
                        <div className="flex items-center gap-1.5">
                            <h2 className="text-white font-black text-xs tracking-tight leading-none">DSD YALA</h2>
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-indigo-500/20 text-indigo-300 border border-indigo-400/25">
                                ADMIN
                            </span>
                        </div>
                        <p className="text-[11px] text-slate-400 font-medium mt-0.5">{currentItem?.label || "ระบบหลังบ้าน"}</p>
                    </div>
                </Link>

                <button
                    onClick={() => setMobileOpen(!mobileOpen)}
                    className="w-9 h-9 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] active:scale-95 flex items-center justify-center text-slate-200 transition-all border border-white/10"
                    aria-label="Toggle menu"
                >
                    <i className={`fa-solid ${mobileOpen ? "fa-xmark" : "fa-bars"} text-sm`}></i>
                </button>
            </div>

            {/* 📱 Mobile Drawer */}
            <AnimatePresence>
                {mobileOpen && (
                    <div className="lg:hidden fixed inset-0 z-50 flex">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setMobileOpen(false)}
                            className="fixed inset-0 bg-slate-950/70 backdrop-blur-sm"
                        />

                        <motion.aside
                            initial={{ x: "-100%" }}
                            animate={{ x: 0 }}
                            exit={{ x: "-100%" }}
                            transition={{ type: "spring", stiffness: 320, damping: 32 }}
                            className="relative w-72 bg-[#0B1120] bg-[radial-gradient(ellipse_at_top_left,_rgba(99,102,241,0.16),_transparent_55%)] h-full flex flex-col z-10 shadow-2xl border-r border-white/[0.08]"
                        >
                            {/* Drawer Header */}
                            <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
                                <Link href="/admin" onClick={() => setMobileOpen(false)} className="flex items-center gap-3">
                                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/25 ring-1 ring-white/20">
                                        <span className="text-white font-black text-sm">ส</span>
                                    </div>
                                    <div>
                                        <h2 className="text-white font-black text-sm leading-tight tracking-tight">DSD YALA</h2>
                                        <p className="text-[11px] text-slate-400">สพร.24 ยะลา • แอดมิน</p>
                                    </div>
                                </Link>
                                <button
                                    onClick={() => setMobileOpen(false)}
                                    className="w-8 h-8 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors"
                                >
                                    <i className="fa-solid fa-xmark text-base"></i>
                                </button>
                            </div>

                            {/* Drawer Grouped Navigation */}
                            <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
                                {MENU_GROUPS.map((group) => (
                                    <div key={group.id}>
                                        <p className="px-3 text-[11px] font-bold text-slate-500 tracking-wide mb-1.5">
                                            {group.title}
                                        </p>
                                        <div className="space-y-0.5">
                                            {group.items.map((item) => {
                                                const isActive = pathname === item.href;
                                                const isExportJson = item.href === "/admin/export-json";
                                                const badgeCount = getBadgeCount(item.badgeKey);

                                                if (isExportJson) {
                                                    return (
                                                        <div key={item.href} className="space-y-1">
                                                            <div
                                                                onClick={() => setExportJsonOpen((prev) => !prev)}
                                                                className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                                                                    isActive
                                                                        ? "bg-indigo-500/15 text-white ring-1 ring-indigo-400/30"
                                                                        : "text-slate-300 hover:text-white hover:bg-white/[0.06]"
                                                                }`}
                                                            >
                                                                <div className="flex items-center gap-3 min-w-0">
                                                                    <i className={`fa-solid ${item.icon} w-4 text-center text-indigo-400`}></i>
                                                                    <span className="truncate">{item.label}</span>
                                                                </div>
                                                                <i className={`fa-solid fa-chevron-down text-[10px] text-slate-400 transition-transform ${exportJsonOpen ? "rotate-180 text-white" : ""}`}></i>
                                                            </div>

                                                            <AnimatePresence>
                                                                {exportJsonOpen && (
                                                                    <motion.div
                                                                        initial={{ opacity: 0, height: 0 }}
                                                                        animate={{ opacity: 1, height: "auto" }}
                                                                        exit={{ opacity: 0, height: 0 }}
                                                                        className="ml-4 pl-3 border-l border-white/10 py-1 space-y-1 overflow-hidden"
                                                                    >
                                                                        <Link
                                                                            href="/admin/export-json?tab=training"
                                                                            onClick={() => setMobileOpen(false)}
                                                                            className="flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-semibold text-amber-300 hover:bg-white/5"
                                                                        >
                                                                            <span className="flex items-center gap-2">
                                                                                <i className="fa-solid fa-graduation-cap text-amber-400"></i>
                                                                                งานฝึกอบรม
                                                                            </span>
                                                                            <span className="text-[10px] bg-amber-500/20 px-1.5 py-0.5 rounded-md font-mono">{courses.length}</span>
                                                                        </Link>
                                                                        <Link
                                                                            href="/admin/export-json?tab=test"
                                                                            onClick={() => setMobileOpen(false)}
                                                                            className="flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-semibold text-cyan-300 hover:bg-white/5"
                                                                        >
                                                                            <span className="flex items-center gap-2">
                                                                                <i className="fa-solid fa-clipboard-check text-cyan-400"></i>
                                                                                ทดสอบมาตรฐาน
                                                                            </span>
                                                                            <span className="text-[10px] bg-cyan-500/20 px-1.5 py-0.5 rounded-md font-mono">{branches.length}</span>
                                                                        </Link>
                                                                        <Link
                                                                            href="/admin/export-json"
                                                                            onClick={() => setMobileOpen(false)}
                                                                            className="block px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-indigo-300 hover:bg-indigo-500/10"
                                                                        >
                                                                            เปิดศูนย์ส่งออกทั้งหมด →
                                                                        </Link>
                                                                    </motion.div>
                                                                )}
                                                            </AnimatePresence>
                                                        </div>
                                                    );
                                                }

                                                return (
                                                    <Link
                                                        key={item.href}
                                                        href={item.href}
                                                        onClick={() => setMobileOpen(false)}
                                                        className={`relative flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                                                            isActive
                                                                ? "bg-indigo-500/15 text-white ring-1 ring-indigo-400/30"
                                                                : "text-slate-300 hover:text-white hover:bg-white/[0.06]"
                                                        }`}
                                                    >
                                                        {isActive && (
                                                            <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 rounded-r-full bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.8)]" />
                                                        )}
                                                        <div className="flex items-center gap-3 min-w-0">
                                                            <i className={`fa-solid ${item.icon} w-4 text-center ${isActive ? "text-indigo-300" : item.accentColor || "text-slate-400"}`}></i>
                                                            <span className="truncate">{item.label}</span>
                                                        </div>
                                                        {badgeCount > 0 && (
                                                            <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none ${
                                                                item.badgeKey === "unreadChats"
                                                                    ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/30"
                                                                    : "bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/30"
                                                            }`}>
                                                                {badgeCount > 99 ? "99+" : badgeCount}
                                                            </span>
                                                        )}
                                                    </Link>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ))}
                            </nav>

                            {/* Drawer Bottom */}
                            <div className="px-3 py-3 border-t border-white/[0.08] space-y-1">
                                <Link
                                    href="/"
                                    onClick={() => setMobileOpen(false)}
                                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium text-slate-400 hover:text-white hover:bg-white/[0.06] transition-all"
                                >
                                    <i className="fa-solid fa-arrow-left w-4 text-center"></i>
                                    กลับหน้าเว็บไซต์หลัก
                                </Link>
                                <button
                                    onClick={() => {
                                        setMobileOpen(false);
                                        handleLogout();
                                    }}
                                    className="flex items-center gap-3 w-full px-3 py-2.5 rounded-xl text-xs font-semibold text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 transition-all"
                                >
                                    <i className="fa-solid fa-right-from-bracket w-4 text-center"></i>
                                    ออกจากระบบ
                                </button>
                            </div>
                        </motion.aside>
                    </div>
                )}
            </AnimatePresence>

            {/* 💻 Desktop Sidebar */}
            <aside
                className={`hidden lg:flex bg-[#0B1120] bg-[radial-gradient(ellipse_at_top_left,_rgba(99,102,241,0.16),_transparent_50%)] min-h-screen flex-col shrink-0 border-r border-white/[0.07] sticky top-0 h-screen transition-all duration-300 ${
                    isCollapsed ? "w-[76px] px-2.5 py-4" : "w-[264px] px-3.5 py-4"
                }`}
            >
                {/* 1. Brand Header */}
                <div className={`flex items-center justify-between pb-4 mb-3 border-b border-white/[0.07] ${isCollapsed ? "flex-col gap-3" : "px-1"}`}>
                    <Link href="/admin" className="flex items-center gap-3 overflow-hidden group">
                        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 via-violet-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/25 ring-1 ring-white/20 shrink-0 group-hover:scale-105 transition-transform">
                            <span className="text-white font-black text-base">ส</span>
                        </div>
                        {!isCollapsed && (
                            <motion.div
                                initial={{ opacity: 0, x: -8 }}
                                animate={{ opacity: 1, x: 0 }}
                                className="whitespace-nowrap min-w-0"
                            >
                                <div className="flex items-center gap-1.5">
                                    <h2 className="text-white font-black text-sm tracking-tight leading-none">DSD YALA</h2>
                                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-indigo-500/20 text-indigo-300 border border-indigo-400/25">
                                        PRO
                                    </span>
                                </div>
                                <p className="text-[11px] text-slate-400 font-medium mt-1">สพร.24 ยะลา • Command Center</p>
                            </motion.div>
                        )}
                    </Link>

                    <button
                        onClick={toggleCollapse}
                        className="w-8 h-8 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] border border-white/[0.08] flex items-center justify-center text-slate-400 hover:text-white transition-all shrink-0 active:scale-95"
                        title={isCollapsed ? "ขยายแถบเมนู" : "ย่อแถบเมนู"}
                    >
                        <i className={`fa-solid ${isCollapsed ? "fa-angles-right" : "fa-angles-left"} text-[11px]`}></i>
                    </button>
                </div>

                {/* 2. Command Palette Trigger */}
                <div className="mb-4">
                    <button
                        type="button"
                        onClick={() => setCommandPaletteOpen(true)}
                        className={`w-full flex items-center justify-between gap-2.5 rounded-xl border border-white/[0.08] bg-white/[0.04] hover:bg-white/[0.08] hover:border-indigo-400/35 px-3 py-2 text-xs text-slate-300 transition-all group ${
                            isCollapsed ? "justify-center px-0 h-10" : ""
                        }`}
                        title="ค้นหาด่วน (Ctrl+K)"
                    >
                        <div className="flex items-center gap-2.5 min-w-0">
                            <i className="fa-solid fa-magnifying-glass text-indigo-400 text-xs shrink-0 group-hover:scale-110 transition-transform"></i>
                            {!isCollapsed && <span className="text-slate-400 text-xs truncate">ค้นหาเมนูหรือสมาชิก...</span>}
                        </div>
                        {!isCollapsed && (
                            <kbd className="px-1.5 py-0.5 rounded-md bg-white/[0.08] border border-white/10 text-[10px] font-mono text-indigo-300 font-semibold shrink-0">
                                ⌘K
                            </kbd>
                        )}
                    </button>
                </div>

                {/* 3. Grouped Navigation */}
                <nav className="flex-1 space-y-5 overflow-y-auto pr-0.5 [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.12)_transparent]">
                    {MENU_GROUPS.map((group) => (
                        <div key={group.id}>
                            {!isCollapsed ? (
                                <p className="px-3 text-[11px] font-bold text-slate-500 tracking-wide mb-1.5">
                                    {group.title}
                                </p>
                            ) : (
                                <div className="w-6 h-px bg-white/10 mx-auto my-2" />
                            )}

                            <div className="space-y-0.5">
                                {group.items.map((item) => {
                                    const isActive = pathname === item.href;
                                    const isExportJson = item.href === "/admin/export-json";
                                    const badgeCount = getBadgeCount(item.badgeKey);

                                    if (isExportJson) {
                                        return (
                                            <div key={item.href} className="relative group/item">
                                                <div
                                                    onClick={() => {
                                                        if (isCollapsed) {
                                                            router.push("/admin/export-json");
                                                        } else {
                                                            setExportJsonOpen((prev) => !prev);
                                                        }
                                                    }}
                                                    className={`relative flex items-center rounded-xl transition-all duration-150 cursor-pointer select-none ${
                                                        isCollapsed
                                                            ? "w-11 h-11 justify-center mx-auto"
                                                            : "px-3 py-2 text-xs font-semibold justify-between"
                                                    } ${
                                                        isActive
                                                            ? "bg-indigo-500/15 text-white ring-1 ring-indigo-400/30 shadow-sm"
                                                            : "text-slate-400 hover:text-white hover:bg-white/[0.05]"
                                                    }`}
                                                >
                                                    {isActive && !isCollapsed && (
                                                        <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 rounded-r-full bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.8)]" />
                                                    )}
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <i className={`fa-solid ${item.icon} ${isCollapsed ? "text-sm" : "text-[13px] w-4 text-center"} text-indigo-400`}></i>
                                                        {!isCollapsed && <span className="truncate">{item.label}</span>}
                                                    </div>
                                                    {!isCollapsed && (
                                                        <i className={`fa-solid fa-chevron-down text-[10px] text-slate-500 transition-transform duration-200 ${exportJsonOpen ? "rotate-180 text-indigo-300" : ""}`}></i>
                                                    )}
                                                </div>

                                                {/* Desktop Expanded Submenu */}
                                                {!isCollapsed && (
                                                    <AnimatePresence>
                                                        {exportJsonOpen && (
                                                            <motion.div
                                                                initial={{ opacity: 0, height: 0 }}
                                                                animate={{ opacity: 1, height: "auto" }}
                                                                exit={{ opacity: 0, height: 0 }}
                                                                className="ml-4 pl-3 mt-1 border-l border-white/10 space-y-1 overflow-hidden"
                                                            >
                                                                <div className="space-y-0.5">
                                                                    <Link
                                                                        href="/admin/export-json?tab=training"
                                                                        className="flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-amber-300 hover:bg-white/[0.06] transition-colors"
                                                                    >
                                                                        <span className="flex items-center gap-1.5 truncate">
                                                                            <i className="fa-solid fa-graduation-cap text-amber-400 text-[11px]"></i>
                                                                            1. ฝึกอบรม
                                                                        </span>
                                                                        <span className="text-[10px] bg-amber-500/15 px-1.5 py-0.5 rounded-md text-amber-200 font-mono">
                                                                            {courses.length}
                                                                        </span>
                                                                    </Link>
                                                                    {courses.slice(0, 3).map((c) => (
                                                                        <Link
                                                                            key={c.id}
                                                                            href={`/admin/export-json?tab=training&search=${encodeURIComponent(c.name)}`}
                                                                            className="block pl-5 pr-2 py-1 rounded-md text-[11px] text-slate-400 hover:text-white hover:bg-white/[0.05] truncate transition-colors"
                                                                            title={c.name}
                                                                        >
                                                                            • {c.name}
                                                                        </Link>
                                                                    ))}
                                                                </div>

                                                                <div className="space-y-0.5 pt-0.5">
                                                                    <Link
                                                                        href="/admin/export-json?tab=test"
                                                                        className="flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-cyan-300 hover:bg-white/[0.06] transition-colors"
                                                                    >
                                                                        <span className="flex items-center gap-1.5 truncate">
                                                                            <i className="fa-solid fa-clipboard-check text-cyan-400 text-[11px]"></i>
                                                                            2. ทดสอบมาตรฐาน
                                                                        </span>
                                                                        <span className="text-[10px] bg-cyan-500/15 px-1.5 py-0.5 rounded-md text-cyan-200 font-mono">
                                                                            {branches.length}
                                                                        </span>
                                                                    </Link>
                                                                    {branches.slice(0, 3).map((b) => (
                                                                        <Link
                                                                            key={b.id}
                                                                            href={`/admin/export-json?tab=test&search=${encodeURIComponent(b.name)}`}
                                                                            className="block pl-5 pr-2 py-1 rounded-md text-[11px] text-slate-400 hover:text-white hover:bg-white/[0.05] truncate transition-colors"
                                                                            title={b.name}
                                                                        >
                                                                            • {b.name}
                                                                        </Link>
                                                                    ))}
                                                                </div>

                                                                <Link
                                                                    href="/admin/export-json"
                                                                    className="block px-2.5 py-1.5 mt-1 rounded-lg text-[11px] font-semibold text-indigo-300 hover:text-indigo-200 hover:bg-indigo-500/15 transition-colors text-center border border-indigo-400/20"
                                                                >
                                                                    เปิดศูนย์ส่งออกทั้งหมด →
                                                                </Link>
                                                            </motion.div>
                                                        )}
                                                    </AnimatePresence>
                                                )}

                                                {/* Collapsed Hover Popover */}
                                                {isCollapsed && (
                                                    <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 px-3 py-2.5 bg-slate-900 text-white text-xs font-semibold rounded-xl shadow-2xl border border-slate-700/80 whitespace-nowrap opacity-0 pointer-events-none group-hover/item:opacity-100 group-hover/item:pointer-events-auto transition-all z-50 min-w-[190px]">
                                                        <div className="font-bold text-white mb-1.5 flex items-center gap-2 border-b border-slate-800 pb-1.5">
                                                            <i className="fa-solid fa-file-code text-indigo-400"></i>
                                                            ส่งออก DSD JSON
                                                        </div>
                                                        <div className="space-y-1">
                                                            <Link
                                                                href="/admin/export-json?tab=training"
                                                                className="flex items-center justify-between text-xs text-amber-300 hover:bg-white/5 px-2 py-1 rounded-lg"
                                                            >
                                                                <span>1. ฝึกอบรม</span>
                                                                <span className="text-[11px] text-slate-400">({courses.length})</span>
                                                            </Link>
                                                            <Link
                                                                href="/admin/export-json?tab=test"
                                                                className="flex items-center justify-between text-xs text-cyan-300 hover:bg-white/5 px-2 py-1 rounded-lg"
                                                            >
                                                                <span>2. ทดสอบมาตรฐาน</span>
                                                                <span className="text-[11px] text-slate-400">({branches.length})</span>
                                                            </Link>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    }

                                    return (
                                        <div key={item.href} className="relative group/item">
                                            <Link
                                                href={item.href}
                                                className={`relative flex items-center rounded-xl transition-all duration-150 ${
                                                    isCollapsed
                                                        ? "w-11 h-11 justify-center mx-auto"
                                                        : "px-3 py-2 text-xs font-semibold justify-between"
                                                } ${
                                                    isActive
                                                        ? "bg-indigo-500/15 text-white ring-1 ring-indigo-400/30 shadow-sm"
                                                        : "text-slate-400 hover:text-white hover:bg-white/[0.05]"
                                                }`}
                                            >
                                                {isActive && !isCollapsed && (
                                                    <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 rounded-r-full bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,0.8)]" />
                                                )}

                                                <div className="flex items-center gap-3 min-w-0">
                                                    <i
                                                        className={`fa-solid ${item.icon} ${
                                                            isCollapsed ? "text-sm" : "text-[13px] w-4 text-center"
                                                        } ${
                                                            isActive
                                                                ? "text-indigo-300"
                                                                : item.accentColor || "text-slate-400 group-hover/item:text-slate-200"
                                                        }`}
                                                    ></i>
                                                    {!isCollapsed && <span className="truncate">{item.label}</span>}
                                                </div>

                                                {!isCollapsed && badgeCount > 0 && (
                                                    <span
                                                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none shrink-0 ${
                                                            item.badgeKey === "unreadChats"
                                                                ? "bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-400/30"
                                                                : "bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/30"
                                                        }`}
                                                    >
                                                        {badgeCount > 99 ? "99+" : badgeCount}
                                                    </span>
                                                )}

                                                {isCollapsed && badgeCount > 0 && (
                                                    <span
                                                        className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full ring-2 ring-[#0B1120] ${
                                                            item.badgeKey === "unreadChats" ? "bg-emerald-400" : "bg-amber-400"
                                                        }`}
                                                    />
                                                )}
                                            </Link>

                                            {/* Collapsed Tooltip */}
                                            {isCollapsed && (
                                                <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 px-3 py-1.5 bg-slate-900 text-white text-xs font-semibold rounded-lg shadow-xl border border-slate-700/80 whitespace-nowrap opacity-0 pointer-events-none group-hover/item:opacity-100 transition-all z-50 flex items-center gap-2">
                                                    <span>{item.label}</span>
                                                    {badgeCount > 0 && (
                                                        <span className="px-1.5 py-0.5 rounded-full bg-indigo-500/30 text-indigo-200 text-[10px] font-bold">
                                                            {badgeCount}
                                                        </span>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </nav>

                {/* 4. Bottom Profile Card */}
                <div className="pt-3 mt-2 border-t border-white/[0.07] relative" ref={profileRef}>
                    <button
                        onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
                        className={`w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-white/[0.06] transition-all text-left group ${
                            isCollapsed ? "justify-center" : ""
                        }`}
                        title={displayName}
                    >
                        <div className="relative shrink-0">
                            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center font-bold text-white shadow-sm text-xs ring-1 ring-white/20">
                                {displayName.charAt(0).toUpperCase()}
                            </div>
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#0B1120] absolute -bottom-0.5 -right-0.5"></span>
                        </div>

                        {!isCollapsed && (
                            <>
                                <div className="flex-1 min-w-0">
                                    <p className="text-xs font-bold text-white truncate leading-snug">{displayName}</p>
                                    <p className="text-[11px] text-slate-400 truncate">{displaySub}</p>
                                </div>
                                <i
                                    className={`fa-solid fa-chevron-up text-[10px] text-slate-500 transition-transform duration-200 ${
                                        profileDropdownOpen ? "rotate-180 text-white" : ""
                                    }`}
                                ></i>
                            </>
                        )}
                    </button>

                    <AnimatePresence>
                        {profileDropdownOpen && (
                            <motion.div
                                initial={{ opacity: 0, y: 8, scale: 0.96 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, y: 8, scale: 0.96 }}
                                transition={{ duration: 0.14 }}
                                className={`absolute bottom-full mb-2.5 bg-slate-900/95 backdrop-blur-xl border border-white/10 rounded-2xl p-2.5 shadow-2xl z-50 text-xs w-60 ${
                                    isCollapsed ? "left-16" : "left-0"
                                }`}
                            >
                                <div className="flex items-center gap-2.5 px-2 pb-2.5 mb-2 border-b border-white/10">
                                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center font-bold text-white text-xs shrink-0">
                                        {displayName.charAt(0).toUpperCase()}
                                    </div>
                                    <div className="min-w-0">
                                        <p className="font-bold text-white truncate">{displayName}</p>
                                        <span className="inline-block text-[10px] text-indigo-300 font-semibold bg-indigo-500/15 px-1.5 py-0.5 rounded-md mt-0.5">
                                            {roleLabel}
                                        </span>
                                    </div>
                                </div>

                                <div className="space-y-0.5">
                                    <Link
                                        href="/profile"
                                        onClick={() => setProfileDropdownOpen(false)}
                                        className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/[0.08] transition-colors font-medium"
                                    >
                                        <i className="fa-solid fa-user-gear text-indigo-400 w-4 text-center"></i>
                                        โปรไฟล์ของฉัน
                                    </Link>
                                    <Link
                                        href="/"
                                        onClick={() => setProfileDropdownOpen(false)}
                                        className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/[0.08] transition-colors font-medium"
                                    >
                                        <i className="fa-solid fa-house text-sky-400 w-4 text-center"></i>
                                        กลับหน้าเว็บไซต์หลัก
                                    </Link>
                                    <button
                                        onClick={() => {
                                            setProfileDropdownOpen(false);
                                            handleLogout();
                                        }}
                                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors font-semibold"
                                    >
                                        <i className="fa-solid fa-right-from-bracket text-rose-400 w-4 text-center"></i>
                                        ออกจากระบบ
                                    </button>
                                </div>
                            </motion.div>
                        )}
                    </AnimatePresence>
                </div>
            </aside>

            <CommandPaletteModal
                isOpen={commandPaletteOpen}
                onClose={() => setCommandPaletteOpen(false)}
            />
        </>
    );
}
