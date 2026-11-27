"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { SessionData } from "./auth-session";

interface SessionContextValue {
    data: SessionData | null;
    status: "loading" | "authenticated" | "unauthenticated";
    update: () => Promise<SessionData | null>;
}

const SessionContext = createContext<SessionContextValue>({
    data: null,
    status: "loading",
    update: async () => null,
});

let globalRefreshSession: (() => Promise<SessionData | null>) | null = null;

export function SessionProvider({ children }: { children: React.ReactNode }) {
    const [data, setData] = useState<SessionData | null>(null);
    const [status, setStatus] = useState<"loading" | "authenticated" | "unauthenticated">("loading");

    const fetchSession = useCallback(async (): Promise<SessionData | null> => {
        try {
            const res = await fetch("/api/auth/session", { cache: "no-store" });
            if (!res.ok) {
                setData(null);
                setStatus("unauthenticated");
                return null;
            }
            const json = await res.json();
            if (json && json.user) {
                setData(json);
                setStatus("authenticated");
                return json;
            }
            setData(null);
            setStatus("unauthenticated");
            return null;
        } catch {
            setData(null);
            setStatus("unauthenticated");
            return null;
        }
    }, []);

    useEffect(() => {
        globalRefreshSession = fetchSession;
        fetchSession();
        return () => {
            if (globalRefreshSession === fetchSession) {
                globalRefreshSession = null;
            }
        };
    }, [fetchSession]);

    return (
        <SessionContext.Provider value={{ data, status, update: fetchSession }}>
            {children}
        </SessionContext.Provider>
    );
}

export function useSession() {
    return useContext(SessionContext);
}

export interface SignInResponse {
    ok: boolean;
    error: string | null;
    status: number;
    url: string | null;
}

export async function signIn(
    _provider: string,
    options?: Record<string, unknown>
): Promise<SignInResponse> {
    const { redirect = true, callbackUrl = "/", ...credentials } = options || {};
    try {
        const res = await fetch("/api/auth/callback/credentials", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(credentials),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.error) {
            return {
                ok: false,
                error: data.error || "เข้าสู่ระบบไม่สำเร็จ",
                status: res.status,
                url: null,
            };
        }
        if (globalRefreshSession) {
            await globalRefreshSession();
        }
        const targetUrl = typeof callbackUrl === "string" ? callbackUrl : "/";
        if (redirect && typeof window !== "undefined") {
            window.location.href = targetUrl;
        }
        return { ok: true, error: null, status: 200, url: targetUrl };
    } catch {
        return { ok: false, error: "ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้", status: 500, url: null };
    }
}

export async function signOut(options?: { redirect?: boolean; callbackUrl?: string }) {
    const { redirect = true, callbackUrl = "/login" } = options || {};
    await fetch("/api/auth/signout", { method: "POST" }).catch(() => {});
    if (globalRefreshSession) {
        await globalRefreshSession();
    }
    if (redirect && typeof window !== "undefined") {
        window.location.href = callbackUrl;
    }
}
