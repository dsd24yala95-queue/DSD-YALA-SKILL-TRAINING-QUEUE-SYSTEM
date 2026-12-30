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
    badgeKey?: "pendingQueues" | "unreadChats" | "newDeployments";
    accentColor?: string;
    superAdminOnly?: boolean;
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
            { href: "/admin/report", icon: "fa-file-lines", label: "รายงานสรุปผล" },
            { href: "/admin/import-json", icon: "fa-file-import", label: "นำเข้า DSD JSON", accentColor: "text-emerald-300" },
            { href: "/admin/export-json", icon: "fa-file-code", label: "ส่งออก DSD JSON", accentColor: "text-[#F5C451]" },
            { href: "/admin/deployments", icon: "fa-map-location-dot", label: "เครือข่ายทั่วประเทศ", badgeKey: "newDeployments", accentColor: "text-amber-300", superAdminOnly: true },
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
    const [badges, setBadges] = useState<{ pendingQueues: number; unreadChats: number; newDeployments: number }>({
        pendingQueues: 0,
        unreadChats: 0,
        newDeployments: 0,
    });
    const isSuperAdmin = Boolean(user?.role?.split(",").map((r: string) => r.trim()).includes("admin"));
    const profileRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (pathname?.startsWith("/admin/export-json")) {
            setExportJsonOpen(true);
        }
    }, [pathname]);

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
                // Silent error
            }
        };

        const fetchBadges = async () => {
            try {
                const requests: Promise<Response>[] = [
                    fetch("/api/admin/stats"),
                    fetch("/api/admin/line-chat"),
                ];
                if (isSuperAdmin) {
                    requests.push(fetch("/api/admin/deployments"));
                }
                const [statsRes, chatRes, depRes] = await Promise.all(requests);
                if (!active) return;
                let pendingQueues = 0;
                let unreadChats = 0;
                let newDeployments = 0;
                if (statsRes?.ok) {
                    const s: any = await statsRes.json();
                    pendingQueues = Number(s?.queueStats?.pending || 0);
                }
                if (chatRes?.ok) {
                    const c: any = await chatRes.json();
                    unreadChats = Number(c?.totalUnread || 0);
                }
                if (depRes?.ok) {
                    const d: any = await depRes.json();
                    newDeployments = Number(d?.summary?.newLast7DaysCount || 0);
                }
                setBadges({ pendingQueues, unreadChats, newDeployments });
            } catch {
                // Silent error
            }
        };

        fetchMasterData();
        fetchBadges();
        const interval = setInterval(fetchBadges, 60000);
        return () => {
            active = false;
            clearInterval(interval);
        };
    }, [isSuperAdmin]);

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

    useEffect(() => {
        const handleOpenDrawer = () => setMobileOpen(true);
        window.addEventListener("open-admin-drawer", handleOpenDrawer);
        return () => window.removeEventListener("open-admin-drawer", handleOpenDrawer);
    }, []);

    useEffect(() => {
        const saved = localStorage.getItem("dsd_admin_sidebar_collapsed");
        if (saved !== null) {
            setIsCollapsed(saved === "true");
        }
    }, []);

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

    const getBadgeCount = (key?: "pendingQueues" | "unreadChats" | "newDeployments") => {
        if (!key) return 0;
        return badges[key] || 0;
    };

    return (
        <>
            {/* 📱 Mobile & Tablet Top Bar */}
            <div className="lg:hidden print:hidden bg-gradient-to-r from-[#071B3A] via-[#123B70] to-[#071B3A] text-white px-4 py-3 flex items-center justify-between border-b border-[#D9A62E]/35 sticky top-0 z-40 shadow-md">
                <Link href="/admin" className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-white p-1 flex items-center justify-center shadow-sm ring-2 ring-[#F5C451]/85 shrink-0">
                        <img src="/brand/dsd-emblem-gold.png" alt="DSD Yala Seal" className="w-full h-full object-contain" />
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                            <h2 className="text-[#F5C451] font-bold text-[13.5px] tracking-wide leading-none">DSD24 YALA</h2>
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/10 text-blue-100">สพร.24</span>
                        </div>
                        <p className="text-xs text-blue-100/85 font-medium mt-0.5 truncate">{currentItem?.label || "ระบบหลังบ้าน"}</p>
                    </div>
                </Link>

                <button
                    onClick={() => setMobileOpen(!mobileOpen)}
                    className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 active:scale-95 flex items-center justify-center text-white transition-all border border-[#D9A62E]/30 shrink-0"
                    aria-label="Toggle menu"
                >
                    <i className={`fa-solid ${mobileOpen ? "fa-xmark" : "fa-bars"} text-sm`}></i>
                </button>
            </div>

            {/* 📱 Mobile Drawer */}
            <AnimatePresence>
                {mobileOpen && (
                    <div className="lg:hidden fixed inset-0 z-[70] flex">
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => setMobileOpen(false)}
                            className="fixed inset-0 bg-[#071B3A]/75 backdrop-blur-sm"
                        />

                        <motion.aside
                            initial={{ x: "-100%" }}
                            animate={{ x: 0 }}
                            exit={{ x: "-100%" }}
                            transition={{ type: "spring", stiffness: 320, damping: 32 }}
                            className="relative w-76 bg-gradient-to-b from-[#071B3A] via-[#123B70] to-[#071B3A] h-full flex flex-col z-10 shadow-2xl border-r border-[#D9A62E]/30"
                        >
                            {/* Drawer Header */}
                            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
                                <Link href="/admin" onClick={() => setMobileOpen(false)} className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-full bg-white p-1 flex items-center justify-center shadow-md ring-2 ring-[#F5C451]/85 shrink-0">
                                        <img src="/brand/dsd-emblem-gold.png" alt="DSD Yala Seal" className="w-full h-full object-contain" />
                                    </div>
                                    <div>
                                        <h2 className="text-[#F5C451] font-bold text-[16px] leading-tight tracking-wide">DSD24 YALA</h2>
                                        <p className="text-[12.5px] text-blue-100/85 font-medium">สถาบันพัฒนาฝีมือแรงงาน 24 ยะลา</p>
                                    </div>
                                </Link>
                                <button
                                    onClick={() => setMobileOpen(false)}
                                    className="w-8 h-8 rounded-lg text-blue-200 hover:text-white hover:bg-white/10 flex items-center justify-center transition-colors"
                                >
                                    <i className="fa-solid fa-xmark text-base"></i>
                                </button>
                            </div>

                            {/* Drawer Grouped Navigation */}
                            <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
                                {MENU_GROUPS.map((group) => (
                                    <div key={group.id}>
                                        <p className="px-3 text-[12.5px] font-bold text-[#F5C451]/80 tracking-wide mb-1.5">
                                            {group.title}
                                        </p>
                                        <div className="space-y-1">
                                            {group.items.filter((i) => !i.superAdminOnly || isSuperAdmin).map((item) => {
                                                const isActive = pathname === item.href;
                                                const isExportJson = item.href === "/admin/export-json";
                                                const badgeCount = getBadgeCount(item.badgeKey);

                                                if (isExportJson) {
                                                    return (
                                                        <div key={item.href} className="space-y-1">
                                                            <div
                                                                onClick={() => setExportJsonOpen((prev) => !prev)}
                                                                className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-[14.5px] font-semibold transition-all cursor-pointer ${
                                                                    isActive
                                                                        ? "bg-gradient-to-r from-[#F5C451] to-[#D9A62E] text-[#071B3A] font-bold shadow-md shadow-[#D9A62E]/30"
                                                                        : "text-blue-50/90 hover:text-white hover:bg-white/10"
                                                                }`}
                                                            >
                                                                <div className="flex items-center gap-3 min-w-0">
                                                                    <i className={`fa-solid ${item.icon} w-4 text-center ${isActive ? "text-[#071B3A]" : "text-[#F5C451]"}`}></i>
                                                                    <span className="truncate">{item.label}</span>
                                                                </div>
                                                                <i className={`fa-solid fa-chevron-down text-[11px] transition-transform ${exportJsonOpen ? "rotate-180" : ""}`}></i>
                                                            </div>

                                                            <AnimatePresence>
                                                                {exportJsonOpen && (
                                                                    <motion.div
                                                                        initial={{ opacity: 0, height: 0 }}
                                                                        animate={{ opacity: 1, height: "auto" }}
                                                                        exit={{ opacity: 0, height: 0 }}
                                                                        className="ml-4 pl-3 border-l border-[#D9A62E]/35 py-1 space-y-1 overflow-hidden"
                                                                    >
                                                                        <Link
                                                                            href="/admin/export-json?tab=training"
                                                                            onClick={() => setMobileOpen(false)}
                                                                            className="flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[13px] font-semibold text-[#F5C451] hover:bg-white/10"
                                                                        >
                                                                            <span className="flex items-center gap-2">
                                                                                <i className="fa-solid fa-graduation-cap"></i>
                                                                                งานฝึกอบรม
                                                                            </span>
                                                                            <span className="text-[11px] bg-white/10 px-1.5 py-0.5 rounded font-semibold tabular-nums text-white">{courses.length}</span>
                                                                        </Link>
                                                                        <Link
                                                                            href="/admin/export-json?tab=test"
                                                                            onClick={() => setMobileOpen(false)}
                                                                            className="flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[13px] font-semibold text-sky-300 hover:bg-white/10"
                                                                        >
                                                                            <span className="flex items-center gap-2">
                                                                                <i className="fa-solid fa-clipboard-check"></i>
                                                                                ทดสอบมาตรฐาน
                                                                            </span>
                                                                            <span className="text-[11px] bg-white/10 px-1.5 py-0.5 rounded font-semibold tabular-nums text-white">{branches.length}</span>
                                                                        </Link>
                                                                        <Link
                                                                            href="/admin/export-json"
                                                                            onClick={() => setMobileOpen(false)}
                                                                            className="block px-2.5 py-1.5 rounded-lg text-[12.5px] font-medium text-blue-200 hover:bg-white/10"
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
                                                        className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-[14.5px] transition-all ${
                                                            isActive
                                                                ? "bg-gradient-to-r from-[#F5C451] to-[#D9A62E] text-[#071B3A] font-bold shadow-md shadow-[#D9A62E]/30"
                                                                : "text-blue-50/90 hover:text-white hover:bg-white/10 font-medium"
                                                        }`}
                                                    >
                                                        <div className="flex items-center gap-3 min-w-0">
                                                            <i className={`fa-solid ${item.icon} w-4 text-center ${isActive ? "text-[#071B3A]" : item.accentColor || "text-sky-300"}`}></i>
                                                            <span className="truncate">{item.label}</span>
                                                        </div>
                                                        {badgeCount > 0 && (
                                                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold leading-none tabular-nums ${
                                                                isActive
                                                                    ? "bg-[#071B3A] text-[#F5C451]"
                                                                    : item.badgeKey === "unreadChats"
                                                                    ? "bg-emerald-500/25 text-emerald-300 ring-1 ring-emerald-400/40"
                                                                    : "bg-[#F5C451]/20 text-[#F5C451] ring-1 ring-[#F5C451]/45"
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
                            <div className="px-3 py-3 pb-6 border-t border-white/10 space-y-1">
                                <Link
                                    href="/"
                                    onClick={() => setMobileOpen(false)}
                                    className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13.5px] font-medium text-blue-100 hover:text-white hover:bg-white/10 transition-all"
                                >
                                    <i className="fa-solid fa-arrow-left w-4 text-center text-[#F5C451]"></i>
                                    กลับหน้าเว็บไซต์หลัก
                                </Link>
                                <button
                                    onClick={() => {
                                        setMobileOpen(false);
                                        handleLogout();
                                    }}
                                    className="flex items-center gap-3 w-full px-3 py-2.5 rounded-xl text-[13.5px] font-semibold text-rose-300 hover:text-rose-200 hover:bg-rose-500/15 transition-all"
                                >
                                    <i className="fa-solid fa-right-from-bracket w-4 text-center"></i>
                                    ออกจากระบบ
                                </button>
                            </div>
                        </motion.aside>
                    </div>
                )}
            </AnimatePresence>

            {/* 💻 Desktop Royal Navy & Gold Sidebar (+10% Anuphan Typography) */}
            <aside
                className={`hidden lg:flex print:hidden bg-gradient-to-b from-[#071B3A] via-[#123B70] to-[#071B3A] min-h-screen flex-col shrink-0 border-r border-[#D9A62E]/25 sticky top-0 h-screen transition-all duration-300 shadow-[4px_0_24px_rgba(7,27,58,0.18)] ${
                    isCollapsed ? "w-[78px] px-2.5 py-4" : "w-[266px] px-3.5 py-4"
                }`}
            >
                {/* 1. Institutional Brand Header */}
                <div className={`flex items-center justify-between pb-4 mb-3 border-b border-white/10 ${isCollapsed ? "flex-col gap-3" : "px-1"}`}>
                    <Link href="/admin" className="flex items-center gap-3 overflow-hidden group min-w-0">
                        <div className="w-11 h-11 rounded-full bg-white p-1 flex items-center justify-center shadow-md ring-2 ring-[#F5C451]/90 shrink-0 group-hover:scale-105 transition-transform">
                            <img src="/brand/dsd-emblem-gold.png" alt="DSD Yala Emblem" className="w-full h-full object-contain" />
                        </div>
                        {!isCollapsed && (
                            <div className="min-w-0">
                                <h2 className="text-[#F5C451] font-bold text-[16.5px] tracking-wide leading-none">DSD24 YALA</h2>
                                <p className="text-[13.5px] text-blue-100/90 font-medium mt-1 truncate">สพร.24 ยะลา</p>
                            </div>
                        )}
                    </Link>

                    <button
                        onClick={toggleCollapse}
                        className="w-7 h-7 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-blue-100 hover:text-[#F5C451] transition-all shrink-0 active:scale-95"
                        title={isCollapsed ? "ขยายแถบเมนู" : "ย่อแถบเมนู"}
                    >
                        <i className={`fa-solid ${isCollapsed ? "fa-angles-right" : "fa-angles-left"} text-[11px]`}></i>
                    </button>
                </div>

                {/* 2. Quick Command Palette Trigger */}
                <div className="mb-3.5">
                    <button
                        type="button"
                        onClick={() => setCommandPaletteOpen(true)}
                        className={`w-full flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/[0.08] hover:bg-white/[0.14] hover:border-[#F5C451]/50 px-3 py-2 text-[13.5px] text-blue-50 transition-all group ${
                            isCollapsed ? "justify-center px-0 h-10" : ""
                        }`}
                        title="ค้นหาด่วน (Ctrl+K)"
                    >
                        <div className="flex items-center gap-2.5 min-w-0">
                            <i className="fa-solid fa-magnifying-glass text-[#F5C451] text-[13px] shrink-0"></i>
                            {!isCollapsed && <span className="text-blue-100/80 text-[13.5px] truncate">ค้นหาด่วน...</span>}
                        </div>
                        {!isCollapsed && (
                            <kbd className="px-1.5 py-0.5 rounded bg-white/10 border border-white/15 text-[11px] font-sans text-[#F5C451] font-semibold shrink-0">
                                ⌘K
                            </kbd>
                        )}
                    </button>
                </div>

                {/* 3. Grouped Navigation */}
                <nav className="flex-1 space-y-4 overflow-y-auto pr-0.5 [scrollbar-width:thin] [scrollbar-color:rgba(245,196,81,0.3)_transparent]">
                    {MENU_GROUPS.map((group) => (
                        <div key={group.id}>
                            {!isCollapsed ? (
                                <p className="px-3 text-[12.5px] font-bold text-[#F5C451]/85 tracking-wide mb-1.5">
                                    {group.title}
                                </p>
                            ) : (
                                <div className="w-6 h-px bg-white/15 mx-auto my-2" />
                            )}

                            <div className="space-y-1">
                                {group.items.filter((i) => !i.superAdminOnly || isSuperAdmin).map((item) => {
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
                                                            : "px-3 py-2.5 text-[14.5px] justify-between"
                                                    } ${
                                                        isActive
                                                            ? "bg-gradient-to-r from-[#F5C451] to-[#D9A62E] text-[#071B3A] font-bold shadow-md shadow-[#D9A62E]/30"
                                                            : "text-blue-50/90 hover:text-white hover:bg-white/10 font-medium"
                                                    }`}
                                                >
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <i className={`fa-solid ${item.icon} ${isCollapsed ? "text-[15px]" : "text-[14.5px] w-4 text-center"} ${isActive ? "text-[#071B3A]" : "text-[#F5C451]"}`}></i>
                                                        {!isCollapsed && <span className="truncate">{item.label}</span>}
                                                    </div>
                                                    {!isCollapsed && (
                                                        <i className={`fa-solid fa-chevron-down text-[11px] transition-transform duration-200 ${exportJsonOpen ? "rotate-180" : ""} ${isActive ? "text-[#071B3A]" : "text-blue-200/80"}`}></i>
                                                    )}
                                                </div>

                                                {!isCollapsed && (
                                                    <AnimatePresence>
                                                        {exportJsonOpen && (
                                                            <motion.div
                                                                initial={{ opacity: 0, height: 0 }}
                                                                animate={{ opacity: 1, height: "auto" }}
                                                                exit={{ opacity: 0, height: 0 }}
                                                                className="ml-4 pl-3 mt-1 border-l border-[#D9A62E]/35 space-y-1 overflow-hidden"
                                                            >
                                                                <div className="space-y-0.5">
                                                                    <Link
                                                                        href="/admin/export-json?tab=training"
                                                                        className="flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[12.5px] font-semibold text-[#F5C451] hover:bg-white/10 transition-colors"
                                                                    >
                                                                        <span className="flex items-center gap-1.5 truncate">
                                                                            <i className="fa-solid fa-graduation-cap text-[12px]"></i>
                                                                            1. ฝึกอบรม
                                                                        </span>
                                                                        <span className="text-[11px] bg-white/10 px-1.5 py-0.5 rounded text-white tabular-nums font-semibold">
                                                                            {courses.length}
                                                                        </span>
                                                                    </Link>
                                                                    {courses.slice(0, 3).map((c) => (
                                                                        <Link
                                                                            key={c.id}
                                                                            href={`/admin/export-json?tab=training&search=${encodeURIComponent(c.name)}`}
                                                                            className="block pl-5 pr-2 py-1 rounded-md text-[12.5px] text-blue-100/80 hover:text-white hover:bg-white/10 truncate transition-colors"
                                                                            title={c.name}
                                                                        >
                                                                            • {c.name}
                                                                        </Link>
                                                                    ))}
                                                                </div>

                                                                <div className="space-y-0.5 pt-0.5">
                                                                    <Link
                                                                        href="/admin/export-json?tab=test"
                                                                        className="flex items-center justify-between px-2.5 py-1.5 rounded-lg text-[12.5px] font-semibold text-sky-300 hover:bg-white/10 transition-colors"
                                                                    >
                                                                        <span className="flex items-center gap-1.5 truncate">
                                                                            <i className="fa-solid fa-clipboard-check text-[12px]"></i>
                                                                            2. ทดสอบมาตรฐาน
                                                                        </span>
                                                                        <span className="text-[11px] bg-white/10 px-1.5 py-0.5 rounded text-white tabular-nums font-semibold">
                                                                            {branches.length}
                                                                        </span>
                                                                    </Link>
                                                                    {branches.slice(0, 3).map((b) => (
                                                                        <Link
                                                                            key={b.id}
                                                                            href={`/admin/export-json?tab=test&search=${encodeURIComponent(b.name)}`}
                                                                            className="block pl-5 pr-2 py-1 rounded-md text-[12.5px] text-blue-100/80 hover:text-white hover:bg-white/10 truncate transition-colors"
                                                                            title={b.name}
                                                                        >
                                                                            • {b.name}
                                                                        </Link>
                                                                    ))}
                                                                </div>

                                                                <Link
                                                                    href="/admin/export-json"
                                                                    className="block px-2.5 py-1.5 mt-1 rounded-lg text-[12.5px] font-semibold text-[#F5C451] hover:bg-white/10 transition-colors text-center border border-[#D9A62E]/35"
                                                                >
                                                                    เปิดศูนย์ส่งออกทั้งหมด →
                                                                </Link>
                                                            </motion.div>
                                                        )}
                                                    </AnimatePresence>
                                                )}

                                                {isCollapsed && (
                                                    <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 px-3 py-2.5 bg-[#071B3A] text-white text-[13.5px] font-semibold rounded-xl shadow-2xl border border-[#D9A62E]/35 whitespace-nowrap opacity-0 pointer-events-none group-hover/item:opacity-100 group-hover/item:pointer-events-auto transition-all z-50 min-w-[200px]">
                                                        <div className="font-bold text-[#F5C451] mb-1.5 flex items-center gap-2 border-b border-white/10 pb-1.5">
                                                            <i className="fa-solid fa-file-code"></i>
                                                            ส่งออก DSD JSON
                                                        </div>
                                                        <div className="space-y-1">
                                                            <Link
                                                                href="/admin/export-json?tab=training"
                                                                className="flex items-center justify-between text-[13px] text-blue-100 hover:bg-white/10 px-2 py-1 rounded-lg"
                                                            >
                                                                <span>1. ฝึกอบรม</span>
                                                                <span className="text-xs text-[#F5C451] font-semibold">({courses.length})</span>
                                                            </Link>
                                                            <Link
                                                                href="/admin/export-json?tab=test"
                                                                className="flex items-center justify-between text-[13px] text-blue-100 hover:bg-white/10 px-2 py-1 rounded-lg"
                                                            >
                                                                <span>2. ทดสอบมาตรฐาน</span>
                                                                <span className="text-xs text-sky-300 font-semibold">({branches.length})</span>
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
                                                        : "px-3 py-2.5 text-[14.5px] justify-between"
                                                } ${
                                                    isActive
                                                        ? "bg-gradient-to-r from-[#F5C451] to-[#D9A62E] text-[#071B3A] font-bold shadow-md shadow-[#D9A62E]/30"
                                                        : "text-blue-50/90 hover:text-white hover:bg-white/10 font-medium"
                                                }`}
                                            >
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <i
                                                        className={`fa-solid ${item.icon} ${
                                                            isCollapsed ? "text-[15px]" : "text-[14.5px] w-4 text-center"
                                                        } ${
                                                            isActive
                                                                ? "text-[#071B3A]"
                                                                : item.accentColor || "text-sky-300 group-hover/item:text-[#F5C451]"
                                                        }`}
                                                    ></i>
                                                    {!isCollapsed && <span className="truncate">{item.label}</span>}
                                                </div>

                                                {!isCollapsed && badgeCount > 0 && (
                                                    <span
                                                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold leading-none shrink-0 tabular-nums ${
                                                            isActive
                                                                ? "bg-[#071B3A] text-[#F5C451]"
                                                                : item.badgeKey === "unreadChats"
                                                                ? "bg-emerald-500/25 text-emerald-300 ring-1 ring-emerald-400/40"
                                                                : "bg-[#F5C451]/20 text-[#F5C451] ring-1 ring-[#F5C451]/45"
                                                        }`}
                                                    >
                                                        {badgeCount > 99 ? "99+" : badgeCount}
                                                    </span>
                                                )}

                                                {isCollapsed && badgeCount > 0 && (
                                                    <span
                                                        className={`absolute top-1.5 right-1.5 w-2 h-2 rounded-full ring-2 ring-[#071B3A] ${
                                                            item.badgeKey === "unreadChats" ? "bg-emerald-400" : "bg-[#F5C451]"
                                                        }`}
                                                    />
                                                )}
                                            </Link>

                                            {isCollapsed && (
                                                <div className="absolute left-full top-1/2 -translate-y-1/2 ml-3 px-3 py-1.5 bg-[#071B3A] text-white text-[13.5px] font-semibold rounded-lg shadow-xl border border-[#D9A62E]/35 whitespace-nowrap opacity-0 pointer-events-none group-hover/item:opacity-100 transition-all z-50 flex items-center gap-2">
                                                    <span>{item.label}</span>
                                                    {badgeCount > 0 && (
                                                        <span className="px-1.5 py-0.5 rounded-full bg-[#F5C451] text-[#071B3A] text-[11px] font-bold">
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
                <div className="pt-3 mt-2 border-t border-white/10 relative" ref={profileRef}>
                    <button
                        onClick={() => setProfileDropdownOpen(!profileDropdownOpen)}
                        className={`w-full flex items-center gap-2.5 p-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 transition-all text-left group ${
                            isCollapsed ? "justify-center" : ""
                        }`}
                        title={displayName}
                    >
                        <div className="relative shrink-0">
                            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#1769D2] to-[#071B3A] flex items-center justify-center font-bold text-white shadow-xs text-[13px] ring-1 ring-[#F5C451]/60">
                                {displayName.charAt(0).toUpperCase()}
                            </div>
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-[#071B3A] absolute -bottom-0.5 -right-0.5"></span>
                        </div>

                        {!isCollapsed && (
                            <>
                                <div className="flex-1 min-w-0">
                                    <p className="text-[13.5px] font-bold text-white truncate leading-snug">{displayName}</p>
                                    <p className="text-[12px] text-blue-200/80 font-medium truncate">{displaySub}</p>
                                </div>
                                <i
                                    className={`fa-solid fa-chevron-up text-[11px] text-blue-200/75 transition-transform duration-200 ${
                                        profileDropdownOpen ? "rotate-180 text-[#F5C451]" : ""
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
                                className={`absolute bottom-full mb-2.5 bg-[#071B3A] border border-[#D9A62E]/35 rounded-2xl p-2.5 shadow-2xl z-50 text-[13.5px] w-64 ${
                                    isCollapsed ? "left-16" : "left-0"
                                }`}
                            >
                                <div className="flex items-center gap-2.5 px-2 pb-2.5 mb-2 border-b border-white/10">
                                    <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#1769D2] to-[#123B70] flex items-center justify-center font-bold text-white text-[13px] ring-1 ring-[#F5C451]/50 shrink-0">
                                        {displayName.charAt(0).toUpperCase()}
                                    </div>
                                    <div className="min-w-0">
                                        <p className="font-bold text-white truncate">{displayName}</p>
                                        <span className="inline-block text-[11px] text-[#071B3A] font-bold bg-[#F5C451] px-2 py-0.5 rounded mt-0.5">
                                            {roleLabel}
                                        </span>
                                    </div>
                                </div>

                                <div className="space-y-0.5">
                                    <Link
                                        href="/profile"
                                        onClick={() => setProfileDropdownOpen(false)}
                                        className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-blue-100 hover:text-white hover:bg-white/10 transition-colors font-medium"
                                    >
                                        <i className="fa-solid fa-user-gear text-[#F5C451] w-4 text-center"></i>
                                        โปรไฟล์ของฉัน
                                    </Link>
                                    <Link
                                        href="/"
                                        onClick={() => setProfileDropdownOpen(false)}
                                        className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-blue-100 hover:text-white hover:bg-white/10 transition-colors font-medium"
                                    >
                                        <i className="fa-solid fa-house text-sky-300 w-4 text-center"></i>
                                        กลับหน้าเว็บไซต์หลัก
                                    </Link>
                                    <button
                                        onClick={() => {
                                            setProfileDropdownOpen(false);
                                            handleLogout();
                                        }}
                                        className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-rose-300 hover:text-rose-200 hover:bg-rose-500/15 transition-colors font-semibold"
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
