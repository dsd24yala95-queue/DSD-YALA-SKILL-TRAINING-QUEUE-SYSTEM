"use client";

import React from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import Link from "next/link";

interface AnalyticsData {
    totalMembers: number;
    provinceCounts: Record<string, number>;
    workStateCounts: Record<string, number>;
    workSectionCounts: Record<string, number>;
    industryCounts: Record<string, number>;
    jobSeeking: {
        wantJob: number;
        wantOverseas: number;
    };
    queueStats: {
        total: number;
        pending: number;
        confirmed: number;
        completed: number;
        cancelled: number;
        testCount: number;
        trainingCount: number;
    };
}

interface RecentQueueItem {
    id: string;
    userId: string;
    type: string;
    itemName: string;
    status: string;
    createdAt: string;
    name: string;
}

function getThaiInitial(fullName: string): string {
    const cleaned = (fullName || "")
        .trim()
        .replace(/^(นางสาว|นาง|นาย|ว่าที่ร้อยตรี|ดร\.|001|002|003)\s*/u, "")
        .trim();
    const match = cleaned.match(/[ก-ฮA-Za-z]/u);
    return match ? match[0].toUpperCase() : "ส";
}

export default function AdminDashboard() {
    const [statsData, setStatsData] = React.useState<AnalyticsData | null>(null);
    const [recentQueues, setRecentQueues] = React.useState<RecentQueueItem[]>([]);
    const [loading, setLoading] = React.useState(true);

    React.useEffect(() => {
        async function loadAdminData() {
            try {
                const [statsRes, queuesRes] = await Promise.all([
                    fetch("/api/admin/stats"),
                    fetch("/api/admin/queues"),
                ]);

                if (statsRes.ok) {
                    const data: any = await statsRes.json();
                    setStatsData(data);
                }

                if (queuesRes.ok) {
                    const queues: any = await queuesRes.json();
                    const allQueues: RecentQueueItem[] = (Array.isArray(queues) ? queues : []).map((data: any) => ({
                        id: data.id,
                        userId: data.userId,
                        type: data.type === "test" ? "ทดสอบมาตรฐาน" : "ฝึกอบรม",
                        itemName: data.itemName || "-",
                        status: data.status || "pending",
                        createdAt: data.createdAt,
                        name: data.memberName || "สมาชิกไม่ระบุชื่อ",
                    }));

                    allQueues.sort((a, b) => {
                        const dateA = new Date(a.createdAt).getTime();
                        const dateB = new Date(b.createdAt).getTime();
                        return (dateB || 0) - (dateA || 0);
                    });

                    setRecentQueues(allQueues.slice(0, 5));
                }
            } catch (error) {
                console.error("Error loading admin dashboard data:", error);
                toast.error("ไม่สามารถโหลดข้อมูลสถิติของแอดมินได้");
            } finally {
                setLoading(false);
            }
        }

        loadAdminData();
    }, []);

    const totalMembers = statsData?.totalMembers || 0;
    const qStats = statsData?.queueStats || {
        total: 0,
        pending: 0,
        confirmed: 0,
        completed: 0,
        cancelled: 0,
        testCount: 0,
        trainingCount: 0,
    };

    const pctOfTotalQueues = (val: number) =>
        qStats.total > 0 ? Math.round((val / qStats.total) * 100) : 0;

    const statCards = [
        {
            icon: "fa-users",
            label: "จำนวนสมาชิกทั้งหมด",
            value: totalMembers.toLocaleString("th-TH"),
            subText: "ข้อมูลทะเบียนมาตรฐาน 50 ฟิลด์",
            href: "/admin/members",
            accentBar: "bg-gradient-to-r from-[#123B70] to-[#1769D2]",
            cardBg: "bg-gradient-to-br from-[#EFF6FF] via-[#F8FBFF] to-white border-blue-200/80 hover:border-[#1769D2]/60",
            glowBg: "bg-[#1769D2]/10",
            iconBg: "bg-gradient-to-br from-[#1769D2] to-[#123B70] text-white shadow-md shadow-[#1769D2]/25",
            badgeText: "ทะเบียน DSD",
            badgeCls: "bg-blue-100/80 text-[#123B70]",
        },
        {
            icon: "fa-clock",
            label: "คิวรอดำเนินการ",
            value: qStats.pending.toLocaleString("th-TH"),
            subText: `คิดเป็น ${pctOfTotalQueues(qStats.pending)}% จากทั้งหมด ${qStats.total} คิว`,
            href: "/admin/queue",
            accentBar: "bg-gradient-to-r from-[#D9A62E] to-[#F5C451]",
            cardBg: "bg-gradient-to-br from-[#FFFBEB] via-[#FFFDF4] to-white border-amber-200/85 hover:border-[#D9A62E]/70",
            glowBg: "bg-[#F5C451]/15",
            iconBg: "bg-gradient-to-br from-[#F59E0B] to-[#D97706] text-white shadow-md shadow-amber-500/25",
            badgeText: "รอนัดหมาย",
            badgeCls: "bg-amber-100/85 text-amber-800",
        },
        {
            icon: "fa-circle-check",
            label: "คิวยืนยันแล้ว",
            value: qStats.confirmed.toLocaleString("th-TH"),
            subText: `คิดเป็น ${pctOfTotalQueues(qStats.confirmed)}% จากทั้งหมด ${qStats.total} คิว`,
            href: "/admin/queue",
            accentBar: "bg-gradient-to-r from-[#059669] to-[#10B981]",
            cardBg: "bg-gradient-to-br from-[#ECFDF5] via-[#F4FDF9] to-white border-emerald-200/85 hover:border-emerald-500/60",
            glowBg: "bg-emerald-500/10",
            iconBg: "bg-gradient-to-br from-[#10B981] to-[#059669] text-white shadow-md shadow-emerald-500/25",
            badgeText: "พร้อมรับบริการ",
            badgeCls: "bg-emerald-100/85 text-emerald-800",
        },
        {
            icon: "fa-award",
            label: "เสร็จสิ้นการประเมิน",
            value: qStats.completed.toLocaleString("th-TH"),
            subText: `อัตราสำเร็จ ${pctOfTotalQueues(qStats.completed)}% ของรายการทั้งหมด`,
            href: "/admin/analytics",
            accentBar: "bg-gradient-to-r from-[#6D28D9] to-[#8B5CF6]",
            cardBg: "bg-gradient-to-br from-[#F5F3FF] via-[#FAF8FF] to-white border-violet-200/85 hover:border-violet-500/60",
            glowBg: "bg-violet-500/10",
            iconBg: "bg-gradient-to-br from-[#7C3AED] to-[#6D28D9] text-white shadow-md shadow-violet-500/25",
            badgeText: "ผ่านการประเมิน",
            badgeCls: "bg-violet-100/85 text-violet-800",
        },
    ];

    const provs = statsData?.provinceCounts || {};
    const maxProvCount = Math.max(...Object.values(provs), 1);
    const workSectionLabels = statsData?.workSectionCounts || {};

    return (
        <div className="p-4 sm:p-6 bg-[#F4F7FC] min-h-full flex flex-col justify-between gap-6">
            <div className="space-y-6">
                {/* 🏛️ Institutional Hero Banner – Royal Navy, Royal Blue & DSD Gold Centerpiece */}
                <motion.section
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3 }}
                    className="relative rounded-[22px] overflow-hidden bg-[#071B3A] shadow-[0_12px_32px_rgba(7,27,58,0.20)] border border-[#123B70] min-h-[220px] sm:min-h-[240px] flex flex-col justify-between"
                >
                    {/* Actual Yala Institute 24 Building Photo on Right */}
                    <img
                        src="/brand/dsd24-building-hero.jpg"
                        alt="อาคารสถาบันพัฒนาฝีมือแรงงาน 24 ยะลา"
                        className="absolute inset-0 w-full h-full object-cover object-right pointer-events-none select-none"
                    />
                    {/* Rich Royal Navy → Royal Blue Gradient Overlay */}
                    <div
                        className="absolute inset-0 pointer-events-none"
                        style={{
                            background:
                                "linear-gradient(95deg, rgba(7,27,58,0.96) 0%, rgba(18,59,112,0.88) 42%, rgba(23,105,210,0.52) 65%, rgba(23,105,210,0.08) 100%)",
                        }}
                    />
                    {/* Subtle Architectural Geometric Detail */}
                    <div className="absolute inset-0 bg-grid-pattern opacity-[0.06] pointer-events-none" />
                    <div className="absolute -top-20 -left-20 w-72 h-72 rounded-full bg-[#1769D2]/25 blur-3xl pointer-events-none" />

                    <div className="relative z-10 px-5 sm:px-8 py-6 sm:py-7 flex flex-col lg:flex-row lg:items-end justify-between gap-5 flex-1">
                        <div className="space-y-3 max-w-2xl">
                            {/* Official Emblem + Department Pill */}
                            <div className="flex items-center gap-3">
                                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-white p-1.5 shadow-md ring-2 ring-[#F5C451] shrink-0">
                                    <img
                                        src="/brand/dsd-emblem-gold.png"
                                        alt="ตรากรมพัฒนาฝีมือแรงงาน"
                                        className="w-full h-full object-contain"
                                    />
                                </div>
                                <div>
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#F5C451]/15 border border-[#F5C451]/45 text-[#F5C451] text-xs font-semibold">
                                        กรมพัฒนาฝีมือแรงงาน • กระทรวงแรงงาน
                                    </span>
                                    <p className="text-xs sm:text-[13px] text-blue-100/90 font-medium mt-1">
                                        สถาบันพัฒนาฝีมือแรงงาน 24 ยะลา • Skills for a Better Future
                                    </p>
                                </div>
                            </div>

                            {/* Main Slogan */}
                            <h2 className="text-2xl sm:text-[28px] lg:text-[30px] font-bold text-white tracking-tight leading-snug">
                                พัฒนาทักษะ สร้างอาชีพ{" "}
                                <span className="text-[#F5C451]">สร้างอนาคต</span>
                            </h2>

                            {/* Mission Storytelling Tags */}
                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 backdrop-blur-sm border border-white/15 text-blue-50 text-xs font-medium">
                                    <i className="fa-solid fa-graduation-cap text-[#F5C451]"></i>
                                    ฝึกอบรมฝีมือแรงงาน
                                </span>
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 backdrop-blur-sm border border-white/15 text-blue-50 text-xs font-medium">
                                    <i className="fa-solid fa-clipboard-check text-[#F5C451]"></i>
                                    ทดสอบมาตรฐานฝีมือแรงงาน
                                </span>
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 backdrop-blur-sm border border-white/15 text-blue-50 text-xs font-medium">
                                    <i className="fa-solid fa-bolt text-[#F5C451]"></i>
                                    ยกระดับแรงงานยุคดิจิทัล
                                </span>
                            </div>
                        </div>

                        {/* Action Buttons */}
                        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                            <Link
                                href="/admin/queue"
                                className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#F5C451] to-[#D9A62E] hover:brightness-105 text-[#071B3A] text-[13.5px] font-bold shadow-lg shadow-[#071B3A]/35 transition-all flex items-center gap-2 active:scale-95"
                            >
                                <i className="fa-solid fa-list-check"></i>
                                <span>จัดการคิวประจำวัน</span>
                            </Link>
                            <Link
                                href="/admin/walkin"
                                className="px-4 py-2.5 rounded-xl bg-[#071B3A]/70 hover:bg-[#071B3A]/90 backdrop-blur-md border border-[#F5C451]/45 text-white text-[13.5px] font-semibold transition-all flex items-center gap-2 active:scale-95"
                            >
                                <i className="fa-solid fa-user-plus text-[#F5C451]"></i>
                                <span>ลงทะเบียน Walk-in</span>
                            </Link>
                        </div>
                    </div>

                    {/* Official Gold-Royal Blue Bottom Trim */}
                    <div className="relative z-10 h-1.5 w-full bg-gradient-to-r from-[#D9A62E] via-[#F5C451] to-[#1769D2]" />
                </motion.section>

                {/* 📊 KPI Cards or Skeleton Loader */}
                {loading ? (
                    <div className="space-y-6">
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                            {[0, 1, 2, 3].map((idx) => (
                                <div key={idx} className="bg-white rounded-[20px] border border-slate-200/70 p-5 animate-pulse space-y-3">
                                    <div className="flex justify-between items-center">
                                        <div className="w-10 h-10 rounded-xl bg-slate-200" />
                                        <div className="w-16 h-5 rounded-full bg-slate-100" />
                                    </div>
                                    <div className="w-20 h-9 rounded-lg bg-slate-200" />
                                    <div className="w-32 h-4 rounded bg-slate-100" />
                                </div>
                            ))}
                        </div>
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                            {[0, 1, 2].map((idx) => (
                                <div key={idx} className="bg-white rounded-[20px] border border-slate-200/70 p-6 h-64 animate-pulse space-y-4">
                                    <div className="w-40 h-5 rounded bg-slate-200" />
                                    <div className="space-y-3">
                                        <div className="w-full h-3 rounded bg-slate-100" />
                                        <div className="w-5/6 h-3 rounded bg-slate-100" />
                                        <div className="w-4/6 h-3 rounded bg-slate-100" />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                ) : (
                    <>
                        {/* 4 Refined Executive KPI Cards */}
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
                            {statCards.map((stat, i) => (
                                <motion.div
                                    key={stat.label}
                                    initial={{ opacity: 0, y: 12 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ delay: i * 0.05 }}
                                >
                                    <Link
                                        href={stat.href}
                                        className={`block h-full ${stat.cardBg} rounded-[20px] border p-5 shadow-[0_4px_16px_rgba(7,27,58,0.05)] hover:shadow-[0_12px_28px_rgba(7,27,58,0.10)] hover:-translate-y-1 transition-all duration-200 relative overflow-hidden group`}
                                    >
                                        <div className={`absolute top-0 left-0 right-0 h-1.5 ${stat.accentBar}`} />
                                        <div className={`absolute -right-6 -bottom-6 w-24 h-24 rounded-full ${stat.glowBg} blur-2xl pointer-events-none`} />

                                        <div className="relative z-10 flex items-center justify-between mb-3.5">
                                            <div className={`w-11 h-11 rounded-xl ${stat.iconBg} flex items-center justify-center text-base group-hover:scale-105 transition-transform`}>
                                                <i className={`fa-solid ${stat.icon}`}></i>
                                            </div>
                                            <span className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${stat.badgeCls}`}>
                                                {stat.badgeText}
                                            </span>
                                        </div>

                                        <div className="relative z-10 text-[34px] sm:text-[38px] text-[#071B3A] kpi-number mb-1.5">
                                            {stat.value}
                                        </div>

                                        <div className="relative z-10 flex items-center justify-between text-[14px] font-semibold text-[#172B4D]">
                                            <span className="truncate">{stat.label}</span>
                                            <i className="fa-solid fa-arrow-right text-[11px] text-slate-400 group-hover:text-[#1769D2] group-hover:translate-x-0.5 transition-all shrink-0 ml-1"></i>
                                        </div>

                                        <p className="relative z-10 text-xs text-[#64748B] mt-1.5 truncate">
                                            {stat.subText}
                                        </p>
                                    </Link>
                                </motion.div>
                            ))}
                        </div>

                        {/* 📈 3-Column Executive Analytics */}
                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                            {/* Column 1: Geographic Breakdown */}
                            <motion.div
                                initial={{ opacity: 0, y: 12 }}
                                animate={{ opacity: 1, y: 0 }}
                                className="bg-white rounded-[20px] border border-slate-200/80 p-5 sm:p-6 shadow-[0_2px_10px_rgba(7,27,58,0.04)] flex flex-col justify-between"
                            >
                                <div>
                                    <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
                                        <h3 className="text-[15px] font-bold text-[#172B4D] flex items-center gap-2.5">
                                            <span className="w-8 h-8 rounded-lg bg-[#155EEF]/10 text-[#155EEF] flex items-center justify-center text-xs">
                                                <i className="fa-solid fa-map-location-dot"></i>
                                            </span>
                                            การกระจายตัวตามภูมิลำเนา
                                        </h3>
                                        <span className="text-xs font-semibold text-[#64748B] bg-[#F4F7FC] px-2.5 py-0.5 rounded-full">
                                            จังหวัด
                                        </span>
                                    </div>

                                    <div className="space-y-4 mt-2">
                                        {Object.entries(provs).map(([provName, count]) => {
                                            const pct = totalMembers > 0 ? Math.round((count / totalMembers) * 100) : 0;
                                            const barWidth = count > 0 ? Math.max(Math.round((count / maxProvCount) * 100), 6) : 0;
                                            return (
                                                <div key={provName} className="space-y-1.5">
                                                    <div className="flex justify-between text-[13px] font-medium text-[#172B4D]">
                                                        <span className="font-semibold">{provName}</span>
                                                        <span className="text-[#64748B] tabular-nums">
                                                            {count} คน{" "}
                                                            <span className="text-[#155EEF] font-bold">({pct}%)</span>
                                                        </span>
                                                    </div>
                                                    <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden shadow-inner">
                                                        <div
                                                            className="h-full bg-gradient-to-r from-[#123B70] via-[#1769D2] to-[#38BDF8] rounded-full transition-all duration-700 shadow-xs"
                                                            style={{ width: `${barWidth}%` }}
                                                        />
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>

                                <div className="mt-5 pt-3 border-t border-slate-100 text-xs text-[#64748B] text-center">
                                    อ้างอิงจากรหัสจังหวัดในทะเบียนสมาชิกมาตรฐาน DSD
                                </div>
                            </motion.div>

                            {/* Column 2: Employment & Occupation Sector */}
                            <motion.div
                                initial={{ opacity: 0, y: 12 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: 0.08 }}
                                className="bg-white rounded-[20px] border border-slate-200/80 p-5 sm:p-6 shadow-[0_2px_10px_rgba(7,27,58,0.04)] flex flex-col justify-between"
                            >
                                <div>
                                    <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
                                        <h3 className="text-[15px] font-bold text-[#172B4D] flex items-center gap-2.5">
                                            <span className="w-8 h-8 rounded-lg bg-emerald-500/12 text-[#10B981] flex items-center justify-center text-xs">
                                                <i className="fa-solid fa-briefcase"></i>
                                            </span>
                                            ประเภทการทำงานของผู้สมัคร
                                        </h3>
                                        <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                                            การจ้างงาน
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3 my-3">
                                        <div className="p-3.5 rounded-2xl bg-[#F4F7FC] border border-blue-100 text-center">
                                            <div className="text-2xl font-bold text-[#155EEF] tabular-nums">
                                                {statsData?.workStateCounts["ทำงานแล้ว"] || 0}
                                            </div>
                                            <div className="text-xs font-semibold text-[#64748B] mt-0.5">ทำงานแล้ว</div>
                                        </div>
                                        <div className="p-3.5 rounded-2xl bg-amber-50/75 border border-amber-100 text-center">
                                            <div className="text-2xl font-bold text-[#D97706] tabular-nums">
                                                {statsData?.workStateCounts["ว่างงาน"] || 0}
                                            </div>
                                            <div className="text-xs font-semibold text-[#64748B] mt-0.5">กำลังว่างงาน</div>
                                        </div>
                                    </div>

                                    <div className="space-y-2 mt-3">
                                        <div className="text-[13px] font-bold text-[#172B4D]">จำแนกตามสังกัดธุรกิจ</div>
                                        {Object.entries(workSectionLabels).map(([secName, count]) => {
                                            const pct = totalMembers > 0 ? Math.round((count / totalMembers) * 100) : 0;
                                            return (
                                                <div key={secName} className="flex items-center justify-between text-[13px] px-3 py-2 rounded-xl bg-[#F4F7FC]/85 border border-slate-100">
                                                    <span className="font-medium text-[#172B4D]">{secName}</span>
                                                    <span className="font-bold text-[#172B4D] tabular-nums">
                                                        {count}{" "}
                                                        <span className="text-xs font-medium text-[#64748B]">({pct}%)</span>
                                                    </span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>

                                <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-[#64748B] text-center">
                                    จำแนกสถานะตามแบบฟอร์มประวัติ 50 ฟิลด์
                                </div>
                            </motion.div>

                            {/* Column 3: Job Seeking & Booking Breakdown */}
                            <motion.div
                                initial={{ opacity: 0, y: 12 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: 0.14 }}
                                className="bg-white rounded-[20px] border border-slate-200/80 p-5 sm:p-6 shadow-[0_2px_10px_rgba(7,27,58,0.04)] flex flex-col justify-between"
                            >
                                <div>
                                    <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
                                        <h3 className="text-[15px] font-bold text-[#172B4D] flex items-center gap-2.5">
                                            <span className="w-8 h-8 rounded-lg bg-[#D9A62E]/15 text-[#D9A62E] flex items-center justify-center text-xs">
                                                <i className="fa-solid fa-compass"></i>
                                            </span>
                                            ความต้องการหางาน & การจอง
                                        </h3>
                                        <span className="text-xs font-semibold text-[#0B2854] bg-[#F4F7FC] px-2.5 py-0.5 rounded-full">
                                            เป้าหมาย
                                        </span>
                                    </div>

                                    <div className="space-y-4 mt-2">
                                        <div className="p-4 rounded-2xl bg-gradient-to-br from-[#071B3A] via-[#123B70] to-[#1769D2] text-white shadow-md shadow-[#071B3A]/15 border border-[#D9A62E]/40">
                                            <div className="flex justify-between items-center mb-2.5">
                                                <span className="text-[13px] font-medium text-blue-100">ต้องการหางานทำหลังจบ</span>
                                                <span className="text-2xl font-bold text-white tabular-nums">
                                                    {statsData?.jobSeeking.wantJob || 0} <span className="text-xs font-medium text-blue-200">คน</span>
                                                </span>
                                            </div>
                                            <div className="flex justify-between items-center pt-2.5 border-t border-white/15 text-[13px]">
                                                <span className="text-blue-100">สนใจทำงานต่างประเทศ</span>
                                                <span className="font-bold text-[#F5C451] tabular-nums">
                                                    {statsData?.jobSeeking.wantOverseas || 0} คน
                                                </span>
                                            </div>
                                        </div>

                                        <div className="p-4 rounded-2xl bg-[#F4F7FC] border border-slate-200/70">
                                            <div className="text-[13px] font-bold text-[#172B4D] mb-2.5">สัดส่วนประเภทการจองคิว</div>
                                            <div className="grid grid-cols-2 gap-3">
                                                <div className="p-3.5 rounded-xl bg-white border border-blue-100 text-center shadow-2xs">
                                                    <div className="text-2xl font-bold text-[#155EEF] tabular-nums">{qStats.testCount}</div>
                                                    <div className="text-xs font-semibold text-[#64748B] mt-0.5">ทดสอบมาตรฐาน</div>
                                                </div>
                                                <div className="p-3.5 rounded-xl bg-white border border-emerald-100 text-center shadow-2xs">
                                                    <div className="text-2xl font-bold text-[#10B981] tabular-nums">{qStats.trainingCount}</div>
                                                    <div className="text-xs font-semibold text-[#64748B] mt-0.5">ฝึกอบรมทักษะ</div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-[#64748B] text-center">
                                    บูรณาการสถิติตามหมวดความยินยอมและเป้าหมาย
                                </div>
                            </motion.div>
                        </div>

                        {/* 📋 Bottom 2-Column Section: Recent Queues + Quick Actions */}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                            {/* Recent Queues */}
                            <motion.div
                                initial={{ opacity: 0, y: 12 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: 0.18 }}
                                className="bg-white rounded-[20px] border border-slate-200/80 p-5 sm:p-6 shadow-[0_2px_10px_rgba(7,27,58,0.04)]"
                            >
                                <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
                                    <h2 className="text-[15px] font-bold text-[#172B4D] flex items-center gap-2.5">
                                        <span className="w-8 h-8 rounded-lg bg-[#155EEF]/10 text-[#155EEF] flex items-center justify-center text-xs">
                                            <i className="fa-solid fa-clock-rotate-left"></i>
                                        </span>
                                        คิวลงทะเบียนล่าสุด
                                    </h2>
                                    <Link
                                        href="/admin/queue"
                                        className="text-xs font-semibold text-[#155EEF] hover:text-[#071B3A] bg-[#F4F7FC] hover:bg-blue-50 px-3 py-1 rounded-full transition-colors"
                                    >
                                        ดูทั้งหมด →
                                    </Link>
                                </div>

                                <div className="space-y-2.5">
                                    {recentQueues.length > 0 ? (
                                        recentQueues.map((item) => (
                                            <div
                                                key={item.id}
                                                className="flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-100 bg-[#F4F7FC]/65 hover:bg-white hover:border-[#155EEF]/25 hover:shadow-xs transition-all"
                                            >
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#071B3A] to-[#1769D2] flex items-center justify-center text-[#F5C451] text-sm font-bold shrink-0 shadow-xs">
                                                        {getThaiInitial(item.name)}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="text-[14px] font-semibold text-[#172B4D] truncate">{item.name}</p>
                                                        <p className="text-xs font-medium text-[#64748B] truncate mt-0.5">
                                                            {item.type} — {item.itemName}
                                                        </p>
                                                    </div>
                                                </div>
                                                <span
                                                    className={`text-xs font-semibold px-3 py-1 rounded-full border shrink-0 ${
                                                        item.status === "pending"
                                                            ? "bg-amber-50 text-amber-700 border-amber-200"
                                                            : item.status === "approved" || item.status === "confirmed" || item.status === "appointed"
                                                            ? "bg-blue-50 text-[#155EEF] border-blue-200"
                                                            : item.status === "cancelled"
                                                            ? "bg-rose-50 text-rose-700 border-rose-200"
                                                            : "bg-emerald-50 text-emerald-700 border-emerald-200"
                                                    }`}
                                                >
                                                    {item.status === "pending"
                                                        ? "รอดำเนินการ"
                                                        : item.status === "approved" || item.status === "confirmed" || item.status === "appointed"
                                                        ? "นัดหมายแล้ว"
                                                        : item.status === "cancelled"
                                                        ? "ยกเลิกแล้ว"
                                                        : "เสร็จสิ้น"}
                                                </span>
                                            </div>
                                        ))
                                    ) : (
                                        <div className="text-center py-10 text-[#64748B]">
                                            <i className="fa-solid fa-folder-open text-2xl mb-2 text-slate-300"></i>
                                            <p className="text-xs">ยังไม่มีรายการคิวจองในระบบ</p>
                                        </div>
                                    )}
                                </div>
                            </motion.div>

                            {/* Quick Actions */}
                            <motion.div
                                initial={{ opacity: 0, y: 12 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: 0.22 }}
                                className="bg-white rounded-[20px] border border-slate-200/80 p-5 sm:p-6 shadow-[0_2px_10px_rgba(7,27,58,0.04)]"
                            >
                                <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-100">
                                    <h2 className="text-[15px] font-bold text-[#172B4D] flex items-center gap-2.5">
                                        <span className="w-8 h-8 rounded-lg bg-[#D9A62E]/15 text-[#D9A62E] flex items-center justify-center text-xs">
                                            <i className="fa-solid fa-bolt"></i>
                                        </span>
                                        การดำเนินการด่วน
                                    </h2>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    {[
                                        { icon: "fa-list-check", label: "จัดการคิว / นัดหมาย", cls: "bg-gradient-to-br from-[#1769D2] to-[#123B70] text-white shadow-sm shadow-[#1769D2]/25", href: "/admin/queue" },
                                        { icon: "fa-graduation-cap", label: "จัดการการฝึกอบรม", cls: "bg-gradient-to-br from-[#F59E0B] to-[#D97706] text-white shadow-sm shadow-amber-500/25", href: "/admin/training" },
                                        { icon: "fa-clipboard-check", label: "จัดการการทดสอบมาตรฐาน", cls: "bg-gradient-to-br from-[#0EA5E9] to-[#0284C7] text-white shadow-sm shadow-sky-500/25", href: "/admin/testing" },
                                        { icon: "fa-users-gear", label: "จัดการทะเบียนสมาชิก", cls: "bg-gradient-to-br from-[#10B981] to-[#059669] text-white shadow-sm shadow-emerald-500/25", href: "/admin/members" },
                                        { icon: "fa-file-code", label: "ส่งออก DSD JSON", cls: "bg-gradient-to-br from-[#071B3A] to-[#123B70] text-[#F5C451] shadow-sm shadow-[#071B3A]/25", href: "/admin/export-json" },
                                        { icon: "fa-file-lines", label: "ออกรายงาน Excel 5 Sheets", cls: "bg-gradient-to-br from-[#7C3AED] to-[#6D28D9] text-white shadow-sm shadow-violet-500/25", href: "/admin/report" },
                                    ].map((action) => (
                                        <Link
                                            key={action.href}
                                            href={action.href}
                                            className="flex items-center gap-3 px-4 py-3.5 rounded-xl border border-slate-200/80 bg-[#F8FAFC] hover:bg-gradient-to-r hover:from-[#F0F7FF] hover:to-[#FFFDF4] hover:border-[#D9A62E]/60 hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 group"
                                        >
                                            <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-sm shrink-0 group-hover:scale-105 transition-transform ${action.cls}`}>
                                                <i className={`fa-solid ${action.icon}`}></i>
                                            </div>
                                            <span className="text-[13.5px] font-semibold text-[#172B4D] group-hover:text-[#071B3A] truncate">{action.label}</span>
                                            <i className="fa-solid fa-chevron-right text-[11px] text-slate-300 group-hover:text-[#D9A62E] group-hover:translate-x-0.5 transition-all ml-auto"></i>
                                        </Link>
                                    ))}
                                </div>
                            </motion.div>
                        </div>
                    </>
                )}
            </div>

            {/* 🏛️ Official DSD24 YALA Institutional Footer Bar */}
            <footer className="rounded-2xl bg-gradient-to-r from-[#071B3A] via-[#123B70] to-[#071B3A] text-blue-100/90 px-5 py-4 border-t-2 border-[#D9A62E] flex flex-col md:flex-row items-center justify-between gap-3 text-xs shadow-md shadow-[#071B3A]/15">
                <div className="flex flex-wrap items-center justify-center md:justify-start gap-x-4 gap-y-1.5">
                    <span className="flex items-center gap-1.5">
                        <i className="fa-solid fa-location-dot text-[#F5C451]"></i>
                        111 ม.5 ตำบลวังพญา อำเภอรามัน จังหวัดยะลา 95140
                    </span>
                    <span className="flex items-center gap-1.5">
                        <i className="fa-solid fa-phone text-[#F5C451]"></i>
                        073-203222
                    </span>
                </div>
                <div className="text-[#F5C451] font-semibold tracking-wide text-xs">
                    สถาบันพัฒนาฝีมือแรงงาน 24 ยะลา • Skills for a Better Future
                </div>
            </footer>
        </div>
    );
}
