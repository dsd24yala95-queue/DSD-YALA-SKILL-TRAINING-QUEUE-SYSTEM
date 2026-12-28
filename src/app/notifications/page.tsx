"use client";

import React, { useState, useEffect, useMemo } from "react";
import { useAuth } from "@/context/AuthContext";
import { useNotifications, AppNotification } from "@/context/NotificationContext";
import { getNotificationTypeStyle, formatNotificationDate } from "@/lib/notification-ui";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";

type FilterTab = "all" | "unread" | "appointment" | "queue" | "result";

function buildGoogleCalendarUrl(opts: {
    title: string;
    startDate: string;
    location?: string;
    description?: string;
}): string {
    const start = new Date(opts.startDate);
    const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
    const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
    const params = new URLSearchParams({
        action: "TEMPLATE",
        text: opts.title,
        dates: `${fmt(start)}/${fmt(end)}`,
        location: opts.location || "",
        details: opts.description || "",
    });
    return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

const FILTER_TABS: { id: FilterTab; label: string }[] = [
    { id: "all", label: "ทั้งหมด" },
    { id: "unread", label: "ยังไม่อ่าน" },
    { id: "appointment", label: "นัดหมาย" },
    { id: "queue", label: "เรียกคิว" },
    { id: "result", label: "ผลประเมิน" },
];

export default function NotificationsPage() {
    const { user, profile, loading: authLoading } = useAuth();
    const {
        notifications,
        unreadCount,
        loading,
        markAsRead,
        markAllAsRead,
        deleteNotification,
        clearReadNotifications,
    } = useNotifications();
    const router = useRouter();
    const [activeFilter, setActiveFilter] = useState<FilterTab>("all");

    useEffect(() => {
        if (!authLoading && !user && !profile) {
            router.push("/login?callbackUrl=/notifications");
        }
    }, [user, profile, authLoading, router]);

    const filteredNotifications = useMemo(() => {
        return notifications.filter((n) => {
            if (activeFilter === "unread") return !n.read;
            if (activeFilter === "appointment") {
                return ["appointment", "approved", "reminder_d3", "reminder_d1", "reminder_d0"].includes(n.type);
            }
            if (activeFilter === "queue") {
                return ["queue_call", "near_queue"].includes(n.type);
            }
            if (activeFilter === "result") {
                return ["result", "completed", "passed"].includes(n.type);
            }
            return true;
        });
    }, [notifications, activeFilter]);

    const readCount = notifications.length - unreadCount;

    const handleAddToCalendar = (notif: AppNotification) => {
        let meta: any = {};
        if (notif.metadata) {
            try {
                meta = JSON.parse(notif.metadata);
            } catch {}
        }
        if (!meta.appointedDate) {
            toast.error("ไม่พบข้อมูลวันนัดหมาย");
            return;
        }

        const url = buildGoogleCalendarUrl({
            title: meta.itemName || notif.title,
            startDate: meta.appointedDate,
            location: meta.location || "สถาบันพัฒนาฝีมือแรงงาน 24 ยะลา",
            description: `นัดหมายจากระบบ สพร.24 ยะลา | ประเภท: ${meta.bookingType === "test" ? "ทดสอบมาตรฐาน" : "ฝึกอบรม"}`,
        });

        // Open synchronously within click event so iOS Safari does not block popup
        window.open(url, "_blank", "noopener,noreferrer");
        if (!notif.read) markAsRead(notif.id);
        toast.success("เปิด Google Calendar เรียบร้อย! กรุณากด Save ใน Calendar");
    };

    if (authLoading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-slate-50">
                <span className="loading loading-spinner loading-lg text-blue-600"></span>
            </div>
        );
    }

    if (!user && !profile) return null;

    return (
        <div className="min-h-screen bg-slate-50 pb-24 font-sans">
            <div className="pt-24 px-4 max-w-3xl mx-auto">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
                    <div>
                        <h1 className="text-2xl font-black text-slate-800 tracking-tight flex items-center gap-2.5">
                            <i className="fa-solid fa-bell text-blue-600"></i>
                            การแจ้งเตือน
                            {unreadCount > 0 && (
                                <span className="bg-red-100 text-red-600 px-2.5 py-0.5 rounded-full text-xs font-extrabold">
                                    {unreadCount} ใหม่
                                </span>
                            )}
                        </h1>
                        <p className="text-sm text-slate-500 mt-0.5">อัปเดตสถานะคิว การนัดหมาย และผลการประเมิน</p>
                    </div>

                    <div className="flex items-center gap-2">
                        {unreadCount > 0 && (
                            <button
                                type="button"
                                onClick={markAllAsRead}
                                className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors flex items-center gap-1.5 shadow-sm"
                            >
                                <i className="fa-solid fa-check-double"></i>
                                อ่านทั้งหมด
                            </button>
                        )}
                        {readCount > 0 && (
                            <button
                                type="button"
                                onClick={clearReadNotifications}
                                className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 text-xs font-bold transition-colors flex items-center gap-1.5"
                            >
                                <i className="fa-regular fa-trash-can"></i>
                                ล้างที่อ่านแล้ว
                            </button>
                        )}
                    </div>
                </div>

                {/* Filter Tabs */}
                <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-5">
                    {FILTER_TABS.map((tab) => (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => setActiveFilter(tab.id)}
                            className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
                                activeFilter === tab.id
                                    ? "bg-slate-900 text-white shadow-sm"
                                    : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-100"
                            }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                {/* List */}
                {loading && notifications.length === 0 ? (
                    <div className="py-20 flex justify-center">
                        <span className="loading loading-spinner loading-lg text-blue-600"></span>
                    </div>
                ) : filteredNotifications.length === 0 ? (
                    <div className="py-16 text-center text-slate-400 bg-white rounded-3xl border border-slate-100 shadow-sm">
                        <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-3">
                            <i className="fa-regular fa-bell-slash text-2xl text-slate-300"></i>
                        </div>
                        <p className="font-semibold text-sm text-slate-500">ไม่มีการแจ้งเตือนในหมวดนี้</p>
                    </div>
                ) : (
                    <div className="space-y-3">
                        <AnimatePresence>
                            {filteredNotifications.map((notif, index) => {
                                let meta: any = {};
                                if (notif.metadata) {
                                    try {
                                        meta = JSON.parse(notif.metadata);
                                    } catch {}
                                }
                                const style = getNotificationTypeStyle(notif.type);
                                const isUnread = !notif.read;
                                const hasAppointmentDate =
                                    Boolean(meta.appointedDate) &&
                                    ["appointment", "approved", "reminder_d3", "reminder_d1", "reminder_d0"].includes(notif.type);

                                return (
                                    <motion.div
                                        key={notif.id}
                                        initial={{ opacity: 0, y: 8 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, scale: 0.96 }}
                                        transition={{ delay: Math.min(index * 0.03, 0.18) }}
                                        onClick={() => isUnread && markAsRead(notif.id)}
                                        className={`p-4 sm:p-5 rounded-2xl border transition-all cursor-pointer ${
                                            isUnread
                                                ? "bg-white border-blue-200 shadow-md shadow-blue-500/5"
                                                : "bg-white/80 border-slate-100 opacity-85"
                                        }`}
                                    >
                                        <div className="flex gap-3.5">
                                            <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${style.iconBgClass}`}>
                                                <i className={`fa-solid ${style.icon} text-base`}></i>
                                            </div>

                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-start justify-between gap-2 mb-1">
                                                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${style.badgeClass}`}>
                                                            {style.label}
                                                        </span>
                                                        <h3 className={`font-bold text-sm truncate ${isUnread ? "text-slate-900" : "text-slate-600"}`}>
                                                            {notif.title}
                                                        </h3>
                                                    </div>
                                                    <div className="flex items-center gap-2 shrink-0">
                                                        {isUnread && (
                                                            <span className="w-2 h-2 rounded-full bg-blue-600"></span>
                                                        )}
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                deleteNotification(notif.id);
                                                            }}
                                                            className="w-7 h-7 rounded-lg text-slate-300 hover:text-rose-500 hover:bg-rose-50 flex items-center justify-center transition-colors"
                                                            title="ลบการแจ้งเตือน"
                                                            aria-label="ลบการแจ้งเตือน"
                                                        >
                                                            <i className="fa-regular fa-trash-can text-xs"></i>
                                                        </button>
                                                    </div>
                                                </div>

                                                <p className={`text-xs leading-relaxed ${isUnread ? "text-slate-700" : "text-slate-500"}`}>
                                                    {notif.message}
                                                </p>

                                                <p className="text-[11px] text-slate-400 mt-1.5">
                                                    {formatNotificationDate(notif.createdAt)}
                                                </p>

                                                {hasAppointmentDate && (
                                                    <div className="mt-3 pt-3 border-t border-slate-100">
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                handleAddToCalendar(notif);
                                                            }}
                                                            className="w-full sm:w-auto px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white text-xs font-bold flex items-center justify-center gap-2 hover:opacity-90 active:scale-95 transition-all"
                                                        >
                                                            <i className="fa-brands fa-google"></i>
                                                            รับนัดหมาย &amp; บันทึก Google Calendar
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </motion.div>
                                );
                            })}
                        </AnimatePresence>
                    </div>
                )}
            </div>
        </div>
    );
}
