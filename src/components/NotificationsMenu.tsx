"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { useNotifications } from "@/context/NotificationContext";
import { getNotificationTypeStyle, formatNotificationDate } from "@/lib/notification-ui";
import { AnimatePresence, motion } from "framer-motion";

export default function NotificationsMenu() {
    const { profile } = useAuth();
    const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();
    const [isOpen, setIsOpen] = useState(false);
    const menuRef = useRef<HTMLDivElement>(null);

    // Close menu when clicking outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    if (!profile || profile.role === "admin") return null;

    const previewItems = notifications.slice(0, 10);

    return (
        <div className="relative" ref={menuRef}>
            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                className="relative w-10 h-10 rounded-full flex items-center justify-center bg-white/10 hover:bg-white/20 text-white transition-all duration-300 active:scale-95 border border-white/20 backdrop-blur-md"
                aria-label="การแจ้งเตือน"
            >
                <i className="fa-regular fa-bell text-base"></i>
                {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-red-600 text-white text-[10px] font-black rounded-full border-2 border-[#0B1528] flex items-center justify-center shadow-sm animate-pulse">
                        {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                )}
            </button>

            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 10, scale: 0.95 }}
                        transition={{ duration: 0.18 }}
                        className="absolute right-0 mt-3 w-80 sm:w-96 bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden z-50 text-slate-800"
                    >
                        <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
                            <h3 className="font-bold text-slate-800 flex items-center gap-2 text-sm">
                                <i className="fa-solid fa-bell text-indigo-600"></i>
                                การแจ้งเตือน
                                {unreadCount > 0 && (
                                    <span className="bg-indigo-100 text-indigo-700 text-[11px] px-2 py-0.5 rounded-full font-bold">
                                        {unreadCount} ใหม่
                                    </span>
                                )}
                            </h3>
                            {unreadCount > 0 && (
                                <button
                                    type="button"
                                    onClick={() => markAllAsRead()}
                                    className="text-xs text-indigo-600 hover:text-indigo-800 font-bold"
                                >
                                    อ่านทั้งหมด
                                </button>
                            )}
                        </div>

                        <div className="max-h-[360px] overflow-y-auto">
                            {previewItems.length === 0 ? (
                                <div className="p-8 text-center text-slate-400">
                                    <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-3">
                                        <i className="fa-regular fa-bell-slash text-xl"></i>
                                    </div>
                                    <p className="text-sm font-medium">ไม่มีการแจ้งเตือน</p>
                                </div>
                            ) : (
                                <div className="divide-y divide-slate-100">
                                    {previewItems.map((n) => {
                                        const style = getNotificationTypeStyle(n.type);
                                        return (
                                            <div
                                                key={n.id}
                                                onClick={() => !n.read && markAsRead(n.id)}
                                                className={`p-3.5 hover:bg-slate-50 cursor-pointer transition-colors ${
                                                    !n.read ? "bg-indigo-50/50" : ""
                                                }`}
                                            >
                                                <div className="flex gap-3">
                                                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${style.iconBgClass}`}>
                                                        <i className={`fa-solid ${style.icon} text-xs`}></i>
                                                    </div>
                                                    <div className="flex-1 min-w-0">
                                                        <div className="flex items-start justify-between gap-2">
                                                            <p className={`text-xs truncate ${!n.read ? "font-extrabold text-slate-900" : "font-semibold text-slate-700"}`}>
                                                                {n.title || style.label}
                                                            </p>
                                                            {!n.read && (
                                                                <span className="w-2 h-2 rounded-full bg-indigo-600 shrink-0 mt-1"></span>
                                                            )}
                                                        </div>
                                                        <p className="text-xs text-slate-600 line-clamp-2 mt-0.5 leading-relaxed">
                                                            {n.message}
                                                        </p>
                                                        <p className="text-[10px] text-slate-400 mt-1">
                                                            {formatNotificationDate(n.createdAt)}
                                                        </p>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        <div className="p-2.5 bg-slate-50 border-t border-slate-100 text-center">
                            <Link
                                href="/notifications"
                                onClick={() => setIsOpen(false)}
                                className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 hover:text-indigo-800 py-1 px-3 rounded-lg hover:bg-indigo-50 transition-colors"
                            >
                                ดูการแจ้งเตือนทั้งหมด
                                <i className="fa-solid fa-arrow-right text-[10px]"></i>
                            </Link>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
