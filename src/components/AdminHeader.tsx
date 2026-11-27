"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

interface PageMeta {
    label: string;
    icon: string;
    category: string;
    gradient: string;
}

const PATH_MAP: Record<string, PageMeta> = {
    "/admin": {
        label: "แดชบอร์ดภาพรวม",
        icon: "fa-chart-pie",
        category: "งานประจำวัน",
        gradient: "from-indigo-500 to-violet-600",
    },
    "/admin/queue": {
        label: "จัดการและเรียกคิวประจำวัน",
        icon: "fa-list-check",
        category: "งานประจำวัน",
        gradient: "from-blue-500 to-indigo-600",
    },
    "/admin/walkin": {
        label: "ลงทะเบียน Walk-in หน้างาน",
        icon: "fa-person-walking-arrow-right",
        category: "งานประจำวัน",
        gradient: "from-sky-500 to-indigo-600",
    },
    "/admin/training": {
        label: "จัดการหลักสูตรฝึกอบรม",
        icon: "fa-graduation-cap",
        category: "หลักสูตรและสมาชิก",
        gradient: "from-amber-500 to-orange-600",
    },
    "/admin/testing": {
        label: "จัดการสาขาทดสอบมาตรฐาน",
        icon: "fa-clipboard-check",
        category: "หลักสูตรและสมาชิก",
        gradient: "from-cyan-500 to-blue-600",
    },
    "/admin/master": {
        label: "จัดการข้อมูลหลัก (Master Data)",
        icon: "fa-database",
        category: "หลักสูตรและสมาชิก",
        gradient: "from-slate-600 to-slate-800",
    },
    "/admin/members": {
        label: "จัดการข้อมูลสมาชิก",
        icon: "fa-users",
        category: "หลักสูตรและสมาชิก",
        gradient: "from-indigo-500 to-blue-600",
    },
    "/admin/line-chat": {
        label: "แชทสด LINE OA (1-on-1)",
        icon: "fa-comments",
        category: "การสื่อสาร",
        gradient: "from-emerald-500 to-teal-600",
    },
    "/admin/line-oa": {
        label: "จัดการระบบ LINE OA",
        icon: "fa-brands fa-line",
        category: "การสื่อสาร",
        gradient: "from-green-500 to-emerald-600",
    },
    "/admin/news": {
        label: "จัดการข่าวสารและประกาศ",
        icon: "fa-newspaper",
        category: "การสื่อสาร",
        gradient: "from-rose-500 to-pink-600",
    },
    "/admin/analytics": {
        label: "สถิติและวิเคราะห์เชิงลึก",
        icon: "fa-chart-line",
        category: "รายงานและระบบ",
        gradient: "from-violet-500 to-purple-600",
    },
    "/admin/report": {
        label: "รายงานสถิติและส่งออกข้อมูล",
        icon: "fa-file-chart-column",
        category: "รายงานและระบบ",
        gradient: "from-purple-500 to-indigo-600",
    },
    "/admin/export-json": {
        label: "ส่งออกข้อมูลมาตรฐานกรมฯ (DSD JSON)",
        icon: "fa-file-code",
        category: "รายงานและระบบ",
        gradient: "from-indigo-600 to-slate-800",
    },
    "/admin/officers": {
        label: "จัดการบัญชีเจ้าหน้าที่ & สิทธิ์",
        icon: "fa-user-shield",
        category: "รายงานและระบบ",
        gradient: "from-slate-700 to-indigo-700",
    },
};

export default function AdminHeader() {
    const pathname = usePathname();
    const { user, profile } = useAuth();
    const [currentTime, setCurrentTime] = useState("");
    const [currentDateStr, setCurrentDateStr] = useState("");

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
                    weekday: "short",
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

    const currentPage: PageMeta = PATH_MAP[pathname] || {
        label: "ระบบหลังบ้าน",
        icon: "fa-shield-halved",
        category: "แอดมิน",
        gradient: "from-indigo-500 to-purple-600",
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
        <header className="sticky top-0 z-30 w-full bg-white/85 backdrop-blur-xl border-b border-slate-200/75 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
            <div className="px-4 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-3">
                {/* 🧭 Left: Category Icon + Breadcrumb + Page Title */}
                <div className="flex items-center gap-3 min-w-0">
                    <div
                        className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br ${currentPage.gradient} flex items-center justify-center text-white text-sm shadow-md shadow-indigo-500/15 ring-1 ring-black/5 shrink-0`}
                    >
                        <i className={`fa-solid ${currentPage.icon}`}></i>
                    </div>

                    <div className="min-w-0">
                        <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-semibold text-slate-400">
                            <Link href="/admin" className="hover:text-indigo-600 transition-colors flex items-center gap-1">
                                <i className="fa-solid fa-house text-[10px]"></i>
                                <span>แอดมิน</span>
                            </Link>
                            <i className="fa-solid fa-chevron-right text-[8px] text-slate-300"></i>
                            <span className="text-indigo-600 font-bold">{currentPage.category}</span>
                        </div>
                        <h1 className="text-sm sm:text-base font-black text-slate-800 tracking-tight leading-tight truncate">
                            {currentPage.label}
                        </h1>
                    </div>
                </div>

                {/* ⚡ Right: Quick Actions + Search + Clock + Profile */}
                <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
                    {pathname !== "/admin/walkin" && (
                        <Link
                            href="/admin/walkin"
                            className="hidden xl:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200/70 text-xs font-bold transition-all active:scale-95"
                        >
                            <i className="fa-solid fa-plus text-[10px]"></i>
                            <span>Walk-in</span>
                        </Link>
                    )}

                    <button
                        type="button"
                        onClick={triggerCommandPalette}
                        className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200/90 bg-slate-50/90 hover:bg-white hover:border-indigo-300 text-xs font-medium text-slate-500 hover:text-indigo-600 transition-all shadow-xs group"
                        title="เปิดเมนูค้นหาด่วน (Ctrl+K)"
                    >
                        <i className="fa-solid fa-magnifying-glass text-slate-400 group-hover:text-indigo-500 text-[11px]"></i>
                        <span className="text-xs">ค้นหา...</span>
                        <kbd className="px-1.5 py-0.5 rounded-md bg-white border border-slate-200 text-[10px] font-mono text-slate-500 font-bold group-hover:text-indigo-600 group-hover:border-indigo-200">
                            ⌘K
                        </kbd>
                    </button>

                    <div className="hidden md:flex items-center gap-2.5 px-3 py-1.5 bg-slate-50/90 border border-slate-200/75 rounded-xl">
                        <span className="relative flex h-2 w-2 shrink-0" title="ออนไลน์ • สพร.24 ยะลา">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                        </span>
                        <div className="flex flex-col items-end leading-none">
                            <span className="text-xs font-mono font-bold text-slate-700 tracking-wide">
                                {currentTime || "--:--:--"}
                            </span>
                            <span className="text-[10px] font-medium text-slate-400 mt-0.5">{currentDateStr}</span>
                        </div>
                    </div>

                    <div className="h-6 w-px bg-slate-200/80 hidden sm:block"></div>

                    <Link
                        href="/profile"
                        className="flex items-center gap-2.5 pl-1 pr-2 py-1 rounded-xl hover:bg-slate-100/80 transition-colors"
                    >
                        <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-500 text-white flex items-center justify-center font-bold text-xs shadow-sm overflow-hidden ring-2 ring-white shrink-0">
                            {avatarUrl ? (
                                <img src={avatarUrl} alt={userDisplayName} className="w-full h-full object-cover" />
                            ) : (
                                <span>{userDisplayName.charAt(0).toUpperCase()}</span>
                            )}
                        </div>
                        <div className="hidden sm:flex flex-col text-left">
                            <span className="text-xs font-bold text-slate-800 leading-tight max-w-[130px] lg:max-w-[160px] truncate">
                                {userDisplayName}
                            </span>
                            <span className="text-[10px] font-semibold text-indigo-600 leading-tight mt-0.5">
                                {userRoleLabel}
                            </span>
                        </div>
                    </Link>
                </div>
            </div>
        </header>
    );
}
