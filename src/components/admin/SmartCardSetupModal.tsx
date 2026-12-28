"use client";

import React, { useEffect, useState } from "react";
import {
    checkSmartCardAgentHealth,
    SmartCardHealthResult,
    tryWakeSmartCardAgent,
} from "@/lib/smartcard-client";

interface SmartCardSetupModalProps {
    isOpen: boolean;
    onClose: () => void;
    onConnectedAndRetry: () => void;
}

type ClientOS = "windows" | "android" | "ios" | "other";

function detectClientOS(): ClientOS {
    if (typeof navigator === "undefined") return "windows";
    const ua = navigator.userAgent || "";
    if (/Android/i.test(ua)) return "android";
    if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
    if (/Windows/i.test(ua)) return "windows";
    return "other";
}

export default function SmartCardSetupModal({
    isOpen,
    onClose,
    onConnectedAndRetry,
}: SmartCardSetupModalProps) {
    const [health, setHealth] = useState<SmartCardHealthResult | null>(null);
    const [checking, setChecking] = useState(false);
    const [os, setOs] = useState<ClientOS>("windows");

    useEffect(() => {
        setOs(detectClientOS());
    }, []);

    useEffect(() => {
        if (!isOpen) {
            setHealth(null);
            return;
        }

        let cancelled = false;
        let autoTriggered = false;

        const poll = async () => {
            if (cancelled) return;
            const res = await checkSmartCardAgentHealth(1200);
            if (cancelled) return;
            setHealth(res);
            if (res.online && !autoTriggered) {
                autoTriggered = true;
                setTimeout(() => {
                    if (!cancelled) {
                        onClose();
                        onConnectedAndRetry();
                    }
                }, 700);
            }
        };

        poll();
        const timer = setInterval(poll, 1600);
        return () => {
            cancelled = true;
            clearInterval(timer);
        };
    }, [isOpen, onClose, onConnectedAndRetry]);

    if (!isOpen) return null;

    const handleManualCheck = async () => {
        setChecking(true);
        try {
            const res = await checkSmartCardAgentHealth(1500);
            setHealth(res);
            if (res.online) {
                onClose();
                onConnectedAndRetry();
            }
        } finally {
            setChecking(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4">
            <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden max-h-[92vh] flex flex-col">
                {/* Header */}
                <div className="bg-gradient-to-r from-emerald-600 to-teal-600 px-6 py-4 text-white flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-2xl bg-white/15 flex items-center justify-center text-lg">
                            <i className="fa-solid fa-id-card"></i>
                        </div>
                        <div>
                            <h3 className="text-base font-extrabold leading-tight">
                                เชื่อมต่อเครื่องอ่านบัตรประชาชน ({os === "android" ? "Android OTG" : os === "ios" ? "iPhone / iPad" : "Windows PC"})
                            </h3>
                            <p className="text-xs text-emerald-100 mt-0.5">
                                {os === "ios"
                                    ? "สำหรับ iPhone/iPad แนะนำใช้ปุ่มสแกนหน้าบัตรด้วยกล้อง (OCR)"
                                    : os === "android"
                                        ? "รองรับหัวอ่าน USB-C OTG และสแกนหน้าบัตรด้วยกล้อง"
                                        : "ติดตั้งครั้งเดียว ไม่ต้องใช้สิทธิ์ Admin ไม่ต้องลง .NET เพิ่ม"}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors"
                        aria-label="ปิดหน้าต่าง"
                    >
                        <i className="fa-solid fa-xmark"></i>
                    </button>
                </div>

                {/* Body */}
                <div className="p-6 space-y-4 overflow-y-auto">
                    {os !== "ios" && os !== "other" && (
                        <div
                            className={`rounded-2xl px-4 py-3 border flex items-center justify-between text-xs font-bold ${
                                health?.online
                                    ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                                    : "bg-amber-50 border-amber-200 text-amber-800"
                            }`}
                        >
                            <div className="flex items-center gap-2.5">
                                <span
                                    className={`w-2.5 h-2.5 rounded-full ${
                                        health?.online ? "bg-emerald-500 animate-pulse" : "bg-amber-500 animate-pulse"
                                    }`}
                                />
                                {health?.online ? (
                                    <span>เชื่อมต่อตัวอ่านบัตรสำเร็จแล้ว! กำลังอ่านข้อมูลบัตร...</span>
                                ) : (
                                    <span>ยังไม่พบโปรแกรมเชื่อมเครื่องอ่านบัตรบนเครื่องนี้ (กำลังรอเชื่อมต่ออัตโนมัติ...)</span>
                                )}
                            </div>
                        </div>
                    )}

                    {os === "ios" || os === "other" ? (
                        <div className="p-4 rounded-2xl bg-sky-50 border border-sky-200 text-xs text-sky-900 space-y-2">
                            <p className="font-bold flex items-center gap-1.5">
                                <i className="fa-solid fa-camera text-sky-600"></i>
                                แนะนำใช้งานปุ่ม &quot;สแกนหน้าบัตร (กล้อง)&quot; แทนหัวอ่าน USB
                            </p>
                            <p className="text-sky-700 leading-relaxed">
                                ระบบปฏิบัติการ iOS/macOS ไม่อนุญาตให้เบราว์เซอร์เชื่อมต่อหัวอ่านบัตร USB โดยตรง คุณสามารถปิดหน้าต่างนี้แล้วกดปุ่มสีฟ้า <strong>&quot;สแกนหน้าบัตร (กล้อง)&quot;</strong> เพื่อถ่ายรูปหน้าบัตรแล้วดึงข้อมูลลงฟอร์มอัตโนมัติได้ทันทีครับ
                            </p>
                        </div>
                    ) : os === "android" ? (
                        <>
                            <ol className="space-y-2.5 text-xs text-slate-700">
                                <li className="flex items-start gap-3">
                                    <span className="w-6 h-6 shrink-0 rounded-full bg-emerald-100 text-emerald-700 font-black flex items-center justify-center">
                                        1
                                    </span>
                                    <div className="pt-0.5">
                                        <span className="font-bold text-slate-900">ดาวน์โหลดแอปเชื่อมหัวอ่าน Android (.apk)</span>
                                        <p className="text-slate-500 mt-0.5">
                                            กดปุ่มสีเขียวด้านล่างเพื่อโหลด <code className="px-1 py-0.5 bg-slate-100 rounded text-[11px]">DsdCardBridge.apk</code> แล้วกดติดตั้ง (อนุญาตติดตั้งจากเบราว์เซอร์หากระบบถาม)
                                        </p>
                                    </div>
                                </li>
                                <li className="flex items-start gap-3">
                                    <span className="w-6 h-6 shrink-0 rounded-full bg-emerald-100 text-emerald-700 font-black flex items-center justify-center">
                                        2
                                    </span>
                                    <div className="pt-0.5">
                                        <span className="font-bold text-slate-900">เสียบหัวอ่าน USB-C OTG และเปิดแอป 1 ครั้ง</span>
                                        <p className="text-slate-500 mt-0.5">
                                            เปิดแอป <strong>DSD24 Card Bridge</strong> กดอนุญาตสิทธิ์ USB (Allow) แล้วสลับกลับมาหน้าเว็บ Chrome นี้
                                        </p>
                                    </div>
                                </li>
                                <li className="flex items-start gap-3">
                                    <span className="w-6 h-6 shrink-0 rounded-full bg-emerald-100 text-emerald-700 font-black flex items-center justify-center">
                                        3
                                    </span>
                                    <div className="pt-0.5">
                                        <span className="font-bold text-slate-900">เสียบบัตรประชาชนแล้วใช้งานได้ทันที</span>
                                        <p className="text-slate-500 mt-0.5">
                                            หรือหากไม่ได้พกหัวอ่าน USB สามารถใช้ปุ่ม <strong>&quot;สแกนหน้าบัตร (กล้อง)&quot;</strong> แทนได้ทันที
                                        </p>
                                    </div>
                                </li>
                            </ol>

                            <div className="pt-1 flex flex-col sm:flex-row gap-2.5">
                                <a
                                    href="/downloads/DsdCardBridge.apk"
                                    download="DsdCardBridge.apk"
                                    className="flex-1 py-3 px-4 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs font-extrabold shadow-md shadow-emerald-600/20 flex items-center justify-center gap-2 transition-all active:scale-95"
                                >
                                    <i className="fa-brands fa-android text-sm"></i>
                                    ดาวน์โหลด DsdCardBridge.apk
                                </a>
                                <button
                                    type="button"
                                    onClick={handleManualCheck}
                                    disabled={checking}
                                    className="px-4 py-3 rounded-2xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                                >
                                    <i className={`fa-solid ${checking ? "fa-spinner fa-spin" : "fa-rotate"}`}></i>
                                    ลองเชื่อมต่ออีกครั้ง
                                </button>
                            </div>
                        </>
                    ) : (
                        <>
                            <ol className="space-y-2.5 text-xs text-slate-700">
                                <li className="flex items-start gap-3">
                                    <span className="w-6 h-6 shrink-0 rounded-full bg-emerald-100 text-emerald-700 font-black flex items-center justify-center">
                                        1
                                    </span>
                                    <div className="pt-0.5">
                                        <span className="font-bold text-slate-900">ดาวน์โหลดตัวเชื่อมขนาดจิ๋ว (379 KB)</span>
                                        <p className="text-slate-500 mt-0.5">
                                            กดปุ่มสีเขียวด้านล่างเพื่อโหลดไฟล์ <code className="px-1 py-0.5 bg-slate-100 rounded text-[11px]">DsdCardBridge.exe</code>
                                        </p>
                                    </div>
                                </li>
                                <li className="flex items-start gap-3">
                                    <span className="w-6 h-6 shrink-0 rounded-full bg-emerald-100 text-emerald-700 font-black flex items-center justify-center">
                                        2
                                    </span>
                                    <div className="pt-0.5">
                                        <span className="font-bold text-slate-900">ดับเบิลคลิกเปิดไฟล์ที่โหลดมา 1 ครั้ง</span>
                                        <p className="text-slate-500 mt-0.5">
                                            โปรแกรมจะทำงานเงียบที่มุมขวาล่าง (System Tray) และตั้งค่าเปิดอัตโนมัติทุกครั้งที่เปิดเครื่อง Windows
                                        </p>
                                    </div>
                                </li>
                                <li className="flex items-start gap-3">
                                    <span className="w-6 h-6 shrink-0 rounded-full bg-emerald-100 text-emerald-700 font-black flex items-center justify-center">
                                        3
                                    </span>
                                    <div className="pt-0.5">
                                        <span className="font-bold text-slate-900">เสียบบัตรประชาชนแล้วใช้งานได้ทันที</span>
                                        <p className="text-slate-500 mt-0.5">
                                            ทันทีที่เปิดไฟล์ หน้าต่างนี้จะตรวจเจอและเริ่มอ่านบัตรให้อัตโนมัติ
                                        </p>
                                    </div>
                                </li>
                            </ol>

                            <div className="pt-1 flex flex-col sm:flex-row gap-2.5">
                                <a
                                    href="/downloads/DsdCardBridge.exe"
                                    download="DsdCardBridge.exe"
                                    className="flex-1 py-3 px-4 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs font-extrabold shadow-md shadow-emerald-600/20 flex items-center justify-center gap-2 transition-all active:scale-95"
                                >
                                    <i className="fa-solid fa-download"></i>
                                    ดาวน์โหลด DsdCardBridge.exe (379 KB)
                                </a>
                                <button
                                    type="button"
                                    onClick={handleManualCheck}
                                    disabled={checking}
                                    className="px-4 py-3 rounded-2xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                                >
                                    <i className={`fa-solid ${checking ? "fa-spinner fa-spin" : "fa-rotate"}`}></i>
                                    ลองเชื่อมต่ออีกครั้ง
                                </button>
                            </div>

                            <p className="text-[11px] text-slate-400 leading-relaxed">
                                * หาก Windows SmartScreen แจ้งเตือนตอนเปิดครั้งแรก ให้กด <strong>More info (ข้อมูลเพิ่มเติม)</strong> → <strong>Run anyway (เรียกใช้ต่อไป)</strong>
                            </p>
                        </>
                    )}

                    {(os === "windows" || os === "android") && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
                            <button
                                type="button"
                                onClick={async () => {
                                    setChecking(true);
                                    try {
                                        const ok = await tryWakeSmartCardAgent();
                                        if (ok) {
                                            onClose();
                                            onConnectedAndRetry();
                                        }
                                    } finally {
                                        setChecking(false);
                                    }
                                }}
                                className="text-[11px] font-bold text-indigo-600 hover:text-indigo-800 underline underline-offset-2"
                            >
                                <i className="fa-solid fa-bolt mr-1"></i>
                                เคยติดตั้งแล้ว? กดเปิดโปรแกรมอัตโนมัติ
                            </button>
                            <div className="text-[11px] text-slate-400 flex items-center gap-2">
                                <span>ระบบอื่น:</span>
                                <a href="/downloads/DsdCardBridge.exe" download="DsdCardBridge.exe" className="text-slate-600 hover:text-indigo-600 font-semibold underline">
                                    Windows (.exe)
                                </a>
                                <span>·</span>
                                <a href="/downloads/DsdCardBridge.apk" download="DsdCardBridge.apk" className="text-slate-600 hover:text-indigo-600 font-semibold underline">
                                    Android (.apk)
                                </a>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
