"use client";

import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from "react";
import { useAuth } from "@/context/AuthContext";

export interface AppNotification {
    id: string;
    userId: string;
    title: string;
    message: string;
    type: string;
    metadata?: string | null;
    read: boolean;
    createdAt: string;
}

export interface ActiveCall {
    id: string;
    queueId?: string | null;
    queueNumber: number | string;
    itemName: string;
    bookingType?: string;
    callCount: number;
    calledAt: string;
}

interface NotificationContextValue {
    notifications: AppNotification[];
    unreadCount: number;
    loading: boolean;
    activeCall: ActiveCall | null;
    refresh: () => Promise<void>;
    markAsRead: (id: string) => Promise<void>;
    markAllAsRead: () => Promise<void>;
    deleteNotification: (id: string) => Promise<void>;
    clearReadNotifications: () => Promise<void>;
    acknowledgeActiveCall: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextValue | undefined>(undefined);

const LIST_POLL_MS = 20_000;
const ACTIVE_CALL_POLL_MS = 5_000;

export function NotificationProvider({ children }: { children: React.ReactNode }) {
    const { user, profile } = useAuth();
    const userId = profile?.uid || user?.id || null;
    const role = String(profile?.role || user?.role || "member");
    const isStaff = role
        .split(",")
        .map((r) => r.trim())
        .some((r) => ["admin", "officer_training", "officer_test", "officer_registrar"].includes(r));

    const [notifications, setNotifications] = useState<AppNotification[]>([]);
    const [loading, setLoading] = useState(false);
    const [activeCall, setActiveCall] = useState<ActiveCall | null>(null);

    const fetchNotifications = useCallback(async () => {
        if (!userId) return;
        try {
            const res = await fetch(`/api/notifications?userId=${encodeURIComponent(userId)}&limit=50&_t=${Date.now()}`, {
                cache: "no-store",
            });
            if (res.ok) {
                const data = await res.json();
                if (Array.isArray(data)) {
                    setNotifications(data);
                }
            }
        } catch {
            // Silently ignore transient polling errors
        } finally {
            setLoading(false);
        }
    }, [userId]);

    const fetchActiveCall = useCallback(async () => {
        if (!userId || isStaff) return;
        try {
            const res = await fetch(`/api/notifications/active-call?userId=${encodeURIComponent(userId)}&_t=${Date.now()}`, {
                cache: "no-store",
            });
            if (res.ok) {
                const data = await res.json();
                setActiveCall(data?.call || null);
            }
        } catch {
            // Silently ignore transient polling errors
        }
    }, [userId, isStaff]);

    const refresh = useCallback(async () => {
        await Promise.all([fetchNotifications(), fetchActiveCall()]);
    }, [fetchNotifications, fetchActiveCall]);

    useEffect(() => {
        if (!userId) {
            setNotifications([]);
            setActiveCall(null);
            setLoading(false);
            return;
        }

        setLoading(true);
        fetchNotifications();
        if (!isStaff) fetchActiveCall();

        let listTimer: ReturnType<typeof setInterval> | null = null;
        let callTimer: ReturnType<typeof setInterval> | null = null;

        const stopTimers = () => {
            if (listTimer) {
                clearInterval(listTimer);
                listTimer = null;
            }
            if (callTimer) {
                clearInterval(callTimer);
                callTimer = null;
            }
        };

        const startTimers = () => {
            stopTimers();
            if (typeof document !== "undefined" && document.hidden) return;
            listTimer = setInterval(fetchNotifications, LIST_POLL_MS);
            if (!isStaff) {
                callTimer = setInterval(fetchActiveCall, ACTIVE_CALL_POLL_MS);
            }
        };

        const handleVisibility = () => {
            if (document.hidden) {
                stopTimers();
            } else {
                fetchNotifications();
                if (!isStaff) fetchActiveCall();
                startTimers();
            }
        };

        startTimers();
        document.addEventListener("visibilitychange", handleVisibility);

        return () => {
            stopTimers();
            document.removeEventListener("visibilitychange", handleVisibility);
        };
    }, [userId, isStaff, fetchNotifications, fetchActiveCall]);

    const markAsRead = useCallback(async (id: string) => {
        setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
        try {
            await fetch("/api/notifications", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id, read: true }),
            });
        } catch {
            // Re-sync on next poll
        }
    }, []);

    const markAllAsRead = useCallback(async () => {
        if (!userId) return;
        setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
        try {
            await fetch("/api/notifications", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ markAllRead: true, userId }),
            });
        } catch {
            fetchNotifications();
        }
    }, [userId, fetchNotifications]);

    const deleteNotification = useCallback(async (id: string) => {
        setNotifications((prev) => prev.filter((n) => n.id !== id));
        try {
            await fetch(`/api/notifications?id=${encodeURIComponent(id)}`, {
                method: "DELETE",
            });
        } catch {
            fetchNotifications();
        }
    }, [fetchNotifications]);

    const clearReadNotifications = useCallback(async () => {
        if (!userId) return;
        setNotifications((prev) => prev.filter((n) => !n.read));
        try {
            await fetch(`/api/notifications?clearRead=true&userId=${encodeURIComponent(userId)}`, {
                method: "DELETE",
            });
        } catch {
            fetchNotifications();
        }
    }, [userId, fetchNotifications]);

    const acknowledgeActiveCall = useCallback(async () => {
        if (!activeCall) return;
        const callId = activeCall.id;
        setActiveCall(null);
        setNotifications((prev) => prev.map((n) => (n.id === callId ? { ...n, read: true } : n)));
        try {
            await fetch("/api/notifications", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id: callId, read: true }),
            });
        } catch {
            fetchActiveCall();
        }
    }, [activeCall, fetchActiveCall]);

    const unreadCount = useMemo(
        () => notifications.reduce((acc, n) => acc + (n.read ? 0 : 1), 0),
        [notifications]
    );

    const value = useMemo<NotificationContextValue>(
        () => ({
            notifications,
            unreadCount,
            loading,
            activeCall,
            refresh,
            markAsRead,
            markAllAsRead,
            deleteNotification,
            clearReadNotifications,
            acknowledgeActiveCall,
        }),
        [
            notifications,
            unreadCount,
            loading,
            activeCall,
            refresh,
            markAsRead,
            markAllAsRead,
            deleteNotification,
            clearReadNotifications,
            acknowledgeActiveCall,
        ]
    );

    return (
        <NotificationContext.Provider value={value}>
            {children}
        </NotificationContext.Provider>
    );
}

export function useNotifications() {
    const ctx = useContext(NotificationContext);
    if (!ctx) {
        throw new Error("useNotifications must be used within a NotificationProvider");
    }
    return ctx;
}
