"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

interface PageMeta {
    label: string;
    icon: string;
    category: string;
}

const PATH_MAP: Record<string, PageMeta> = {
    "/admin": { label: "แดชบอร์ดภาพรวม", icon: "fa-chart-pie", category: "งานประจำวัน" },
    "/admin/queue": { label: "จัดการและเรียกคิวประจำวัน", icon: "fa-list-check", category: "งานประจำวัน" },
    "/admin/walkin": { label: "ลงทะเบียน Walk-in หน้างาน", icon: "fa-person-walking-arrow-right", category: "งานประจำวัน" },
    "/admin/training": { label: "จัดการหลักสูตรฝึกอบรม", icon: "fa-graduation-cap", category: "หลักสูตรและสมาชิก" },
    "/admin/testing": { label: "จัดการสาขาทดสอบมาตรฐาน", icon: "fa-clipboard-check", category: "หลักสูตรและสมาชิก" },
    "/admin/master": { label: "จัดการข้อมูลหลัก (Master Data)", icon: "fa-database", category: "หลักสูตรและสมาชิก" },
    "/admin/members": { label: "จัดการข้อมูลสมาชิก", icon: "fa-users", category: "หลักสูตรและสมาชิก" },
    "/admin/line-chat": { label: "แชทสด LINE OA (1-on-1)", icon: "fa-comments", category: "การสื่อสาร" },
    "/admin/line-oa": { label: "จัดการระบบ LINE OA", icon: "fa-brands fa-line", category: "การสื่อสาร" },
    "/admin/news": { label: "จัดการข่าวสารและประกาศ", icon: "fa-newspaper", category: "การสื่อสาร" },
    "/admin/analytics": { label: "สถิติและวิเคราะห์เชิงลึก", icon: "fa-chart-line", category: "รายงานและระบบ" },
    "/admin/report": { label: "รายงานสถิติและส่งออกข้อมูล", icon: "fa-file-lines", category: "รายงานและระบบ" },
    "/admin/import-json": { label: "นำเข้าข้อมูลมาตรฐานกรมฯ (DSD JSON)", icon: "fa-file-import", category: "รายงานและระบบ" },
    "/admin/export-json": { label: "ส่งออกข้อมูลมาตรฐานกรมฯ (DSD JSON)", icon: "fa-file-code", category: "รายงานและระบบ" },
    "/admin/officers": { label: "จัดการบัญชีเจ้าหน้าที่ & สิทธิ์", icon: "fa-user-shield", category: "รายงานและระบบ" },
};

export default function AdminHeader() {
    const pathname = usePathname();
    const { user, profile } = useAuth();
    const [currentTime, setCurrentTime] = useState("");
    const [currentDateStr, setCurrentDateStr] = useState("");
    const [bellOpen, setBellOpen] = useState(false);
    const [alerts, setAlerts] = useState<{ pendingQueues: number; unreadChats: number }>({
        pendingQueues: 0,
        unreadChats: 0,
    });
    const bellRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const updateClock = () => {
            const now = new Date();
            setCurrentTime(
                now.toLocaleTimeString("th-TH", {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                })
            );
            setCurrentDateStr(
                now.toLocaleDateString("th-TH", {
                    day: "numeric",
                    month: "short",
                    year: "2-digit",
                })
            );
        };

        updateClock();
        const timer = setInterval(updateClock, 1000);
        return () => clearInterval(timer);
    }, []);

    useEffect(() => {
        let active = true;
        const fetchAlerts = async () => {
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
                setAlerts({ pendingQueues, unreadChats });
            } catch {
                // Silent
            }
        };
        fetchAlerts();
        const interval = setInterval(fetchAlerts, 60000);
        return () => {
            active = false;
            clearInterval(interval);
        };
    }, []);

    useEffect(() => {
        const onOutside = (e: MouseEvent) => {
            if (bellRef.current && !bellRef.current.contains(e.target as Node)) {
                setBellOpen(false);
            }
        };
        document.addEventListener("mousedown", onOutside);
        return () => document.removeEventListener("mousedown", onOutside);
    }, []);

    const currentPage: PageMeta = PATH_MAP[pathname] || {
        label: "ระบบหลังบ้าน",
        icon: "fa-shield-halved",
        category: "แอดมิน",
    };

    const triggerCommandPalette = () => {
        window.dispatchEvent(
            new KeyboardEvent("keydown", {
                key: "k",
                ctrlKey: true,
                bubbles: true,
            })
        );
    };

    const totalAlerts = alerts.pendingQueues + alerts.unreadChats;
    const userDisplayName = profile?.fullName || user?.name || user?.phoneNumber || "ผู้ดูแลระบบ";
    const userRoleLabel = user?.role?.includes("admin") ? "Super Admin" : "เจ้าหน้าที่ สพร.24";
    const avatarUrl = (() => {
        const directImg = (profile as { profileImage?: string } | null)?.profileImage;
        if (directImg) return directImg;
        if (!profile?.profileJson) return null;
        try {
            const p = JSON.parse(profile.profileJson);
            return p.profileImage || p.profileImageUrl || null;
        } catch {
            return null;
        }
    })();

    return (
        <header className="sticky top-0 z-30 w-full bg-white/95 backdrop-blur-xl border-b border-slate-200/80 shadow-[0_1px_4px_rgba(7,27,58,0.05)]">
            {/* Subtle Official Gold Top Accent */}
            <div className="h-[2px] w-full bg-gradient-to-r from-[#071B3A] via-[#D9A62E] to-[#155EEF]" />

            <div className="px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3">
                {/* 🏛️ Left: Official DSD Institutional Identity + Current Page */}
                <div className="flex items-center gap-3 min-w-0">
                    <Link href="/admin" className="hidden sm:flex items-center gap-3 shrink-0">
                        <div className="w-10 h-10 rounded-full bg-white p-1 border border-[#D9A62E]/60 shadow-xs flex items-center justify-center shrink-0">
                            <img src="/brand/dsd-emblem-gold.png" alt="DSD Yala Seal" className="w-full h-full object-contain" />
                        </div>
                        <div className="leading-tight">
                            <div className="text-[13px] font-bold text-[#071B3A] tracking-wide">
                                DSD YALA SKILL QUEUE SYSTEM
                            </div>
                            <div className="text-xs font-medium text-[#64748B]">
                                สถาบันพัฒนาฝีมือแรงงาน 24 ยะลา
                            </div>
                        </div>
                    </Link>

                    <div className="hidden xl:block h-7 w-px bg-gradient-to-b from-transparent via-[#D9A62E]/50 to-transparent mx-1" />

                    <div className="min-w-0 flex items-center gap-2">
                        <span className="sm:hidden w-8 h-8 rounded-lg bg-[#071B3A] text-[#F5C451] flex items-center justify-center text-xs shrink-0">
                            <i className={`fa-solid ${currentPage.icon}`}></i>
                        </span>
                        <div className="min-w-0">
                            <div className="hidden xl:flex items-center gap-1.5 text-[11px] font-medium text-[#64748B]">
                                <span>{currentPage.category}</span>
                                <i className="fa-solid fa-chevron-right text-[8px] text-slate-300"></i>
                                <span className="font-bold text-[#155EEF] truncate">{currentPage.label}</span>
                            </div>
                            <h1 className="sm:hidden text-sm font-bold text-[#172B4D] truncate">
                                {currentPage.label}
                            </h1>
                        </div>
                    </div>
                </div>

                {/* ⚡ Right: Walk-in, Search, Notification Bell, Clock, Profile */}
                <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
                    {pathname !== "/admin/walkin" && (
                        <Link
                            href="/admin/walkin"
                            className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#123B70] to-[#1769D2] hover:from-[#071B3A] hover:to-[#123B70] text-white text-xs font-semibold transition-all shadow-xs shadow-[#123B70]/25 active:scale-95"
                        >
                            <i className="fa-solid fa-plus text-[10px]"></i>
                            <span>Walk-in</span>
                        </Link>
                    )}

                    <button
                        type="button"
                        onClick={triggerCommandPalette}
                        className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 bg-[#F4F7FC] hover:bg-white hover:border-[#155EEF]/50 text-xs font-medium text-[#64748B] hover:text-[#155EEF] transition-all group"
                        title="ค้นหาด่วน (Ctrl+K)"
                    >
                        <i className="fa-solid fa-magnifying-glass text-slate-400 group-hover:text-[#155EEF] text-[11px]"></i>
                        <span className="hidden md:inline text-xs">ค้นหา...</span>
                        <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-sans text-slate-500 font-semibold">
                            ⌘K
                        </kbd>
                    </button>

                    {/* 🔔 Real-time Notification Bell */}
                    <div className="relative" ref={bellRef}>
                        <button
                            type="button"
                            onClick={() => setBellOpen((prev) => !prev)}
                            className="relative w-9 h-9 rounded-xl border border-slate-200 bg-[#F4F7FC] hover:bg-white hover:border-[#D9A62E]/60 flex items-center justify-center text-[#172B4D] transition-all"
                            title="การแจ้งเตือนงานค้าง"
                        >
                            <i className="fa-regular fa-bell text-sm"></i>
                            {totalAlerts > 0 && (
                                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#EF4444] text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white">
                                    {totalAlerts > 99 ? "99+" : totalAlerts}
                                </span>
                            )}
                        </button>

                        {bellOpen && (
                            <div className="absolute right-0 mt-2 w-72 bg-white rounded-2xl shadow-xl border border-slate-200 p-3 z-50">
                                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-100">
                                    <span className="text-xs font-bold text-[#172B4D]">รายการรอดำเนินการ</span>
                                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#F4F7FC] text-[#155EEF]">
                                        เรียลไทม์
                                    </span>
                                </div>
                                <div className="space-y-1.5">
                                    <Link
                                        href="/admin/queue"
                                        onClick={() => setBellOpen(false)}
                                        className="flex items-center justify-between p-2.5 rounded-xl bg-amber-50/70 hover:bg-amber-50 border border-amber-100 transition-colors"
                                    >
                                        <div className="flex items-center gap-2.5">
                                            <span className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-600 flex items-center justify-center text-xs">
                                                <i className="fa-solid fa-clock"></i>
                                            </span>
                                            <div>
                                                <p className="text-xs font-bold text-[#172B4D]">คิวรอดำเนินการ</p>
                                                <p className="text-[11px] text-[#64748B]">คลิกเพื่อจัดการนัดหมาย</p>
                                            </div>
                                        </div>
                                        <span className="text-sm font-bold tabular-nums text-amber-600">{alerts.pendingQueues}</span>
                                    </Link>

                                    <Link
                                        href="/admin/line-chat"
                                        onClick={() => setBellOpen(false)}
                                        className="flex items-center justify-between p-2.5 rounded-xl bg-emerald-50/70 hover:bg-emerald-50 border border-emerald-100 transition-colors"
                                    >
                                        <div className="flex items-center gap-2.5">
                                            <span className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-600 flex items-center justify-center text-xs">
                                                <i className="fa-solid fa-comments"></i>
                                            </span>
                                            <div>
                                                <p className="text-xs font-bold text-[#172B4D]">แชท LINE ยังไม่อ่าน</p>
                                                <p className="text-[11px] text-[#64748B]">คลิกเพื่อตอบกลับประชาชน</p>
                                            </div>
                                        </div>
                                        <span className="text-sm font-bold tabular-nums text-emerald-600">{alerts.unreadChats}</span>
                                    </Link>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* 🕒 Live Digital Clock */}
                    <div className="hidden md:flex flex-col items-end px-3 py-1 bg-[#F4F7FC] border border-slate-200/80 rounded-xl leading-none">
                        <span className="text-xs font-sans font-semibold tabular-nums text-[#172B4D] tracking-wide">
                            {currentTime || "--:--:--"}
                        </span>
                        <span className="text-[10px] font-medium text-[#64748B] mt-0.5">{currentDateStr}</span>
                    </div>

                    <div className="h-6 w-px bg-slate-200 hidden sm:block"></div>

                    {/* 👤 Profile Pill */}
                    <Link
                        href="/profile"
                        className="flex items-center gap-2 pl-1 pr-2 py-1 rounded-xl hover:bg-[#F4F7FC] transition-colors"
                    >
                        <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-[#071B3A] to-[#1769D2] text-white flex items-center justify-center font-bold text-xs shadow-xs overflow-hidden ring-2 ring-[#D9A62E]/70 shrink-0">
                            {avatarUrl ? (
                                <img src={avatarUrl} alt={userDisplayName} className="w-full h-full object-cover" />
                            ) : (
                                <span>{userDisplayName.charAt(0).toUpperCase()}</span>
                            )}
                        </div>
                        <div className="hidden sm:flex flex-col text-left">
                            <span className="text-xs font-bold text-[#172B4D] leading-tight max-w-[130px] truncate">
                                {userDisplayName}
                            </span>
                            <span className="text-[10px] font-semibold text-[#155EEF] leading-tight mt-0.5">
                                {userRoleLabel}
                            </span>
                        </div>
                    </Link>
                </div>
            </div>
        </header>
    );
}
