"use client";

import React, { useCallback, useEffect, useState } from "react";
import { checkSmartCardAgentHealth, SmartCardHealthResult } from "@/lib/smartcard-client";

interface SmartCardStatusBadgeProps {
    onOpenSetup: () => void;
    refreshKey?: unknown;
}

export default function SmartCardStatusBadge({
    onOpenSetup,
    refreshKey,
}: SmartCardStatusBadgeProps) {
    const [health, setHealth] = useState<SmartCardHealthResult | null>(null);
    const [checking, setChecking] = useState(true);

    const check = useCallback(async () => {
        setChecking(true);
        try {
            const res = await checkSmartCardAgentHealth(1400);
            setHealth(res);
        } finally {
            setChecking(false);
        }
    }, []);

    useEffect(() => {
        void check();
    }, [check, refreshKey]);

    if (checking && !health) {
        return (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 text-slate-500 text-[11px] font-semibold">
                <span className="w-2 h-2 rounded-full bg-slate-400 animate-pulse" />
                กำลังตรวจเครื่องอ่านบัตร...
            </span>
        );
    }

    if (health?.online && health.hasReader) {
        return (
            <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold"
                title={health.readers.join(", ") || "เครื่องอ่านบัตรพร้อมใช้งาน"}
            >
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                เครื่องอ่านบัตรพร้อมใช้งาน
            </span>
        );
    }

    if (health?.online && !health.hasReader) {
        return (
            <button
                type="button"
                onClick={() => void check()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-bold transition-colors"
                title="โปรแกรมตัวเชื่อมทำงานอยู่แล้ว แต่ยังไม่พบหัวอ่าน USB (คลิกเพื่อตรวจซ้ำ)"
            >
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                ตัวเชื่อมพร้อม · รอเสียบหัวอ่าน USB
            </button>
        );
    }

    const isAndroid = typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent || "");

    return (
        <button
            type="button"
            onClick={onOpenSetup}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[11px] font-bold transition-colors shadow-2xs"
            title={
                isAndroid
                    ? "คลิกเพื่อดาวน์โหลดแอปตัวเชื่อม Android OTG (DsdCardBridge.apk)"
                    : "คลิกเพื่อดาวน์โหลดและติดตั้งตัวเชื่อมเครื่องอ่านบัตร (DsdCardBridge.exe)"
            }
        >
            <i className="fa-solid fa-download text-[10px]"></i>
            <span>{isAndroid ? "ติดตั้งตัวอ่านบัตร (Android .apk)" : "ติดตั้งตัวอ่านบัตร (DsdCardBridge.exe)"}</span>
        </button>
    );
}
