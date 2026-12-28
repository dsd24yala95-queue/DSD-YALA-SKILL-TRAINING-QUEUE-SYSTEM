"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { signIn } from "@/lib/auth-client";
import { useAuth } from "@/context/AuthContext";
import {
    SegmentedRingInput,
    SegmentedRingInputHandle,
} from "@/components/auth/SegmentedRingInput";

function parseThaiBirthDigitsToIso(digits: string): string {
    if (!/^\d{8}$/.test(digits)) return "";
    const day = parseInt(digits.slice(0, 2), 10);
    const month = parseInt(digits.slice(2, 4), 10);
    let year = parseInt(digits.slice(4, 8), 10);
    if (year >= 2400) year -= 543;
    if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
        return "";
    }
    const dt = new Date(Date.UTC(year, month - 1, day));
    if (
        Number.isNaN(dt.getTime()) ||
        dt.getUTCFullYear() !== year ||
        dt.getUTCMonth() !== month - 1 ||
        dt.getUTCDate() !== day
    ) {
        return "";
    }
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export default function LoginPage() {
    const [phone, setPhone] = useState("");
    const [birthDigits, setBirthDigits] = useState("");
    const [showBirth, setShowBirth] = useState(false);
    const [callbackUrl, setCallbackUrl] = useState("/booking");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [fieldError, setFieldError] = useState<"phone" | "birth" | "both" | null>(null);
    const [shakeKey, setShakeKey] = useState(0);
    const [loginSuccess, setLoginSuccess] = useState(false);
    const birthInputRef = useRef<SegmentedRingInputHandle>(null);
    const router = useRouter();
    const { user, loading: authLoading } = useAuth();

    useEffect(() => {
        if (typeof window === "undefined") return;
        const cb = new URLSearchParams(window.location.search).get("callbackUrl");
        if (cb && cb.startsWith("/") && !cb.startsWith("//")) {
            setCallbackUrl(cb);
        }
    }, []);

    // Auto-redirect if already logged in
    useEffect(() => {
        if (!authLoading && user) {
            router.push(callbackUrl);
        }
    }, [user, authLoading, router, callbackUrl]);

    const submitLogin = async () => {
        if (loading || loginSuccess) return;
        setError("");
        setFieldError(null);
        if (!/^0\d{9}$/.test(phone)) {
            setError("กรุณากรอกเบอร์โทรศัพท์ 10 หลัก (ขึ้นต้นด้วย 0 เช่น 0812345678)");
            setFieldError("phone");
            setShakeKey((k) => k + 1);
            return;
        }
        const birthIso = parseThaiBirthDigitsToIso(birthDigits);
        if (!birthIso) {
            setError("กรุณากรอกวันเดือนปีเกิด พ.ศ. 8 หลักให้ถูกต้อง (ตัวอย่าง: 02032540)");
            setFieldError("birth");
            setShakeKey((k) => k + 1);
            return;
        }
        setLoading(true);
        const toastId = toast.loading("กำลังตรวจสอบข้อมูลและล็อกอิน...");
        
        try {
            const res = await signIn("credentials", {
                redirect: false,
                phoneNumber: phone,
                birthDate: birthIso,
            });

            if (res?.error) {
                setFieldError("both");
                setShakeKey((k) => k + 1);
                if (res.error.includes("ไม่พบประวัติ")) {
                    toast.error(res.error, { id: toastId });
                    setTimeout(() => {
                        router.push(`/register?phone=${phone}`);
                    }, 1800);
                } else {
                    setError(res.error);
                    toast.error(res.error, { id: toastId });
                }
            } else {
                setLoginSuccess(true);
                toast.success("เข้าสู่ระบบสำเร็จแล้ว!", { id: toastId });
                setTimeout(() => {
                    router.push(callbackUrl);
                }, 450);
            }
        } catch (err: any) {
            console.error("Login Error:", err);
            toast.error("เกิดข้อผิดพลาด: " + err.message, { id: toastId });
        } finally {
            setLoading(false);
        }
    };

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        await submitLogin();
    };



    const [showThaIDModal, setShowThaIDModal] = useState(false);
    const [loadingThaID, setLoadingThaID] = useState(false);

    const openThaIDApp = () => {
        // Trigger ThaID mobile app via URI Scheme imauth://
        window.location.href = "imauth://";
    };

    const handleThaIDClick = () => {
        setShowThaIDModal(true);
        // Automatically attempt opening ThaID app on mobile devices
        setTimeout(() => {
            openThaIDApp();
        }, 300);
    };

    const handleThaIDConfirmLogin = async () => {
        setLoadingThaID(true);
        const toastId = toast.loading("กำลังยืนยันตัวตนกับ ThaID กรมการปกครอง...");
        try {
            const res = await signIn("credentials", {
                redirect: false,
                isThaID: "true",
                fullName: "ผู้สมัครยืนยันตัวตน ThaID",
            });
            if (res?.error) {
                toast.error(res.error, { id: toastId });
            } else {
                toast.success("ยืนยันตัวตนผ่าน ThaID สำเร็จ! กำลังเข้าสู่ด่านตรวจข้อมูล...", { id: toastId });
                router.push("/booking");
            }
        } catch (err: any) {
            toast.error("เกิดข้อผิดพลาดในการเชื่อมต่อ ThaID", { id: toastId });
        } finally {
            setLoadingThaID(false);
            setShowThaIDModal(false);
        }
    };

    return (
        <div className="relative min-h-[calc(100dvh-4rem)] sm:min-h-screen flex items-center justify-center bg-gradient-to-br from-[#001a33] via-[#003366] to-[#002244] px-5 py-6 pb-24 sm:p-6 overflow-hidden">
            {/* Background elements */}
            <div className="absolute inset-0 overflow-hidden -z-10">
                <div className="absolute -top-10 left-10 w-80 h-80 bg-[#2563EB]/15 rounded-full blur-3xl animate-float"></div>
                <div className="absolute -bottom-10 right-10 w-96 h-96 bg-[#6366F1]/15 rounded-full blur-3xl animate-float" style={{ animationDelay: "3s" }}></div>
            </div>

            <motion.div
                initial={{ opacity: 0, y: 30, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.6, type: "spring" }}
                className="w-full max-w-[390px] sm:max-w-md relative z-10"
            >
                {/* Main Login Card */}
                <div className="relative overflow-hidden rounded-3xl border border-white/20 shadow-2xl bg-white/5 backdrop-blur-2xl p-6 sm:p-8">
                    <div className="absolute inset-0 opacity-[0.02] bg-noise mix-blend-overlay pointer-events-none"></div>
                    
                    {/* Header */}
                    <div className="text-center mb-6">
                        <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#6366F1] flex items-center justify-center mx-auto mb-3.5 shadow-[0_0_15px_rgba(37,99,235,0.4)] border border-white/10">
                            <i className="fa-solid fa-mobile-screen-button text-white text-xl sm:text-2xl animate-pulse"></i>
                        </div>
                        <h1 className="text-xl sm:text-2xl font-extrabold text-white font-sans">เข้าสู่ระบบใช้งาน</h1>
                        <p className="text-xs text-blue-200/75 mt-1">ยืนยันตัวตนด้วยเบอร์โทรศัพท์และวันเดือนปีเกิด</p>
                    </div>

                    {/* ThaID OAuth Button (Temporarily Disabled - Ready for future update) */}
                    {/* 
                    <div className="mb-5">
                        <button
                            type="button"
                            onClick={handleThaIDClick}
                            disabled={loadingThaID || loading}
                            className="w-full group relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#030B30] via-[#0A1A54] to-[#030B30] border border-amber-400/40 hover:border-amber-400 p-3.5 shadow-xl hover:shadow-amber-500/20 active:scale-95 transition-all text-left flex items-center justify-between"
                        >
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-[#000833] border border-amber-400/40 flex items-center justify-center shrink-0 shadow-inner">
                                    <span className="text-white font-extrabold text-xs tracking-tight">Tha<span className="text-amber-400">iD</span></span>
                                </div>
                                <div>
                                    <h3 className="text-xs font-black text-white group-hover:text-amber-300 transition-colors flex items-center gap-1.5">
                                        <span>เข้าสู่ระบบด้วย ThaID</span>
                                        <span className="px-1.5 py-0.2 bg-amber-400/20 text-amber-300 text-[9px] rounded font-semibold">แนะนำ</span>
                                    </h3>
                                    <p className="text-[10px] text-blue-200/60">กดเพื่อเปิดแอปพลิเคชัน ThaID กรมการปกครอง</p>
                                </div>
                            </div>
                            <i className="fa-solid fa-arrow-up-right-from-square text-xs text-amber-400/80 group-hover:text-amber-300 group-hover:translate-x-0.5 transition-all"></i>
                        </button>
                    </div>

                    <div className="relative my-5 text-center">
                        <div className="absolute inset-0 flex items-center">
                            <span className="w-full border-t border-white/10"></span>
                        </div>
                        <span className="relative bg-[#001D40]/80 px-3 text-[10px] text-blue-200/50 uppercase tracking-widest font-semibold">หรือเข้าสู่ระบบด้วยเบอร์โทรศัพท์</span>
                    </div>
                    */}

                    <form onSubmit={handleLogin} autoComplete="off" className="space-y-5">
                        <div className="form-control">
                            <div className="flex items-center justify-between mb-2 px-1">
                                <span className="text-blue-200 text-xs font-semibold flex items-center gap-1.5">
                                    <i className="fa-solid fa-phone text-sky-400"></i>
                                    เบอร์โทรศัพท์เคลื่อนที่ (10 หลัก)
                                </span>
                                <span className="text-[11px] font-mono text-blue-200/45">
                                    {phone.length}/10
                                </span>
                            </div>
                            <SegmentedRingInput
                                groups={[3, 3, 4]}
                                separator="-"
                                value={phone}
                                onChange={(val) => {
                                    setPhone(val);
                                    setError("");
                                    setFieldError(null);
                                }}
                                groupPlaceholders={["0XX", "XXX", "XXXX"]}
                                ariaLabelPrefix="เบอร์โทรศัพท์ส่วนที่"
                                status={
                                    loginSuccess
                                        ? "success"
                                        : fieldError === "phone" || fieldError === "both"
                                          ? "error"
                                          : "idle"
                                }
                                shakeKey={shakeKey}
                                disabled={loading || loginSuccess}
                                onComplete={() => {
                                    birthInputRef.current?.focusFirst();
                                }}
                                onEnter={submitLogin}
                            />
                        </div>

                        <div className="form-control">
                            <div className="flex items-center justify-between mb-2 px-1">
                                <span className="text-blue-200 text-xs font-semibold flex items-center gap-1.5">
                                    <i className="fa-solid fa-cake-candles text-sky-400"></i>
                                    วันเดือนปีเกิด (พ.ศ. 8 หลัก)
                                </span>
                                <button
                                    type="button"
                                    onClick={() => setShowBirth((v) => !v)}
                                    className="text-[11px] text-blue-200/70 hover:text-white transition-colors flex items-center gap-1 cursor-pointer"
                                    aria-label={showBirth ? "ซ่อนวันเกิด" : "แสดงวันเกิด"}
                                >
                                    <i className={`fa-solid ${showBirth ? "fa-eye-slash" : "fa-eye"}`}></i>
                                    <span>{showBirth ? "ซ่อน" : "แสดง"}</span>
                                </button>
                            </div>
                            <SegmentedRingInput
                                ref={birthInputRef}
                                groups={[2, 2, 4]}
                                separator="/"
                                masked={!showBirth}
                                value={birthDigits}
                                onChange={(val) => {
                                    setBirthDigits(val);
                                    setError("");
                                    setFieldError(null);
                                }}
                                groupPlaceholders={["วว", "ดด", "ปปปป"]}
                                ariaLabelPrefix="วันเดือนปีเกิดส่วนที่"
                                status={
                                    loginSuccess
                                        ? "success"
                                        : fieldError === "birth" || fieldError === "both"
                                          ? "error"
                                          : "idle"
                                }
                                shakeKey={shakeKey}
                                disabled={loading || loginSuccess}
                                onEnter={submitLogin}
                            />
                            <p className="text-[11px] text-blue-200/75 mt-2 text-center">
                                ตัวอย่าง เกิดวันที่ 2 มีนาคม 2540 คือ <span className="font-mono font-bold text-amber-300">02 / 03 / 2540</span>
                            </p>
                            {loginSuccess && (
                                <motion.p
                                    initial={{ opacity: 0, y: -4 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    className="text-xs text-emerald-400 mt-2 font-semibold text-center"
                                >
                                    ✓ ยืนยันตัวตนสำเร็จ กำลังเข้าสู่ระบบ...
                                </motion.p>
                            )}
                            {error && (
                                <motion.p
                                    initial={{ opacity: 0, y: -5 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    className="text-xs text-red-400 mt-2 font-medium text-center"
                                >
                                    ⚠️ {error}
                                </motion.p>
                            )}
                        </div>

                        <button
                            type="submit"
                            disabled={loading}
                            className="btn w-full rounded-2xl text-white font-bold h-auto py-4 bg-gradient-to-r from-[#2563EB] to-[#6366F1] border-0 hover:from-blue-600 hover:to-indigo-700 shadow-lg shadow-blue-500/20 active:scale-95 transition-all text-sm sm:text-base flex items-center justify-center gap-2"
                        >
                            {loading ? (
                                <span className="loading loading-spinner loading-sm"></span>
                            ) : (
                                <>
                                    <i className="fa-solid fa-right-to-bracket"></i>
                                    เข้าสู่ระบบ
                                </>
                            )}
                        </button>
                    </form>


                    {/* Officer Access */}
                    <div className="flex items-center gap-3 my-5">
                        <span className="flex-1 border-t border-white/10"></span>
                        <span className="text-[10px] text-blue-200/50 uppercase tracking-widest">เจ้าหน้าที่</span>
                        <span className="flex-1 border-t border-white/10"></span>
                    </div>

                    <button
                        onClick={() => router.push("/login/admin")}
                        type="button"
                        className="btn btn-ghost w-full rounded-2xl text-blue-200/60 hover:text-white transition-all text-xs font-semibold flex items-center justify-center gap-2 relative z-10 cursor-pointer"
                    >
                        <i className="fa-solid fa-user-shield text-blue-300"></i>
                        สำหรับผู้ดูแลระบบและเจ้าหน้าที่
                    </button>
                </div>

                {/* Footer register link */}
                <div className="text-center mt-6">
                    <p className="text-xs sm:text-sm text-blue-200/60 font-sans">
                        ยังไม่มีบัญชีสมาชิก?{" "}
                        <Link href="/register" className="text-yellow-400 font-bold hover:underline">
                            สมัครสมาชิกฟรี
                        </Link>
                    </p>
                </div>
            </motion.div>

            {/* ThaID Modal dialog for App Switch & Verification */}
            {showThaIDModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-fade-in">
                    <motion.div
                        initial={{ opacity: 0, scale: 0.9, y: 20 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        className="w-full max-w-sm bg-[#0A1633] border border-amber-400/40 rounded-3xl p-6 text-white text-center space-y-5 shadow-2xl relative"
                    >
                        {/* Close button */}
                        <button
                            onClick={() => setShowThaIDModal(false)}
                            className="absolute top-4 right-4 text-slate-400 hover:text-white text-sm w-8 h-8 rounded-full bg-white/5 flex items-center justify-center"
                        >
                            <i className="fa-solid fa-xmark"></i>
                        </button>

                        <div className="w-16 h-16 rounded-2xl bg-[#000B3B] border border-amber-400/50 flex items-center justify-center mx-auto shadow-inner">
                            <span className="text-white font-extrabold text-xl tracking-tight">Tha<span className="text-amber-400">iD</span></span>
                        </div>

                        <div className="space-y-1.5">
                            <h3 className="text-lg font-black text-white">กำลังเชื่อมต่อ ThaID App</h3>
                            <p className="text-xs text-blue-200/70">
                                ระบบกำลังส่งคำสั่งเปิดแอปพลิเคชัน <span className="text-amber-300 font-bold">ThaID</span> บนมือถือของคุณ
                            </p>
                        </div>

                        <div className="p-3 bg-amber-400/10 border border-amber-400/20 rounded-2xl text-[11px] text-amber-200 text-left space-y-1">
                            <p className="font-bold flex items-center gap-1">
                                <i className="fa-solid fa-mobile-button text-amber-400"></i>
                                <span>คำแนะนำการใช้งาน:</span>
                            </p>
                            <ol className="list-decimal list-inside space-y-0.5 text-[10px] text-amber-100/80">
                                <li>หากมีแอป ระบบจะเด้งเปิดแอปพลิเคชัน ThaID อัตโนมัติ</li>
                                <li>กดยืนยันตัวตนในแอปพลิเคชัน ThaID บนโทรศัพท์มือถือ</li>
                                <li>กลับมาที่หน้านี้แล้วกดปุ่ม "ยืนยันการล็อกอิน" ด้านล่าง</li>
                            </ol>
                        </div>

                        <div className="space-y-2.5 pt-1">
                            <button
                                type="button"
                                onClick={openThaIDApp}
                                className="w-full py-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shadow-lg active:scale-95 transition-all flex items-center justify-center gap-2"
                            >
                                <i className="fa-solid fa-mobile-screen text-sm"></i>
                                <span>เปิดแอปพลิเคชัน ThaID บนมือถือ</span>
                            </button>

                            <button
                                type="button"
                                onClick={handleThaIDConfirmLogin}
                                disabled={loadingThaID}
                                className="w-full py-3 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-xs shadow-lg active:scale-95 transition-all flex items-center justify-center gap-2"
                            >
                                {loadingThaID ? (
                                    <span className="loading loading-spinner loading-xs"></span>
                                ) : (
                                    <>
                                        <i className="fa-solid fa-circle-check text-emerald-400"></i>
                                        <span>ยืนยันตัวตนสำเร็จและเข้าสู่ระบบ</span>
                                    </>
                                )}
                            </button>
                        </div>

                        <div className="pt-2 border-t border-white/10 text-[10px] text-blue-200/50 flex justify-between items-center">
                            <span>หากยังไม่มีแอปพลิเคชัน ThaID:</span>
                            <a
                                href="https://imauth.bora.dopa.go.th/"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-amber-400 font-bold hover:underline"
                            >
                                ดาวน์โหลดแอป ThaID ➔
                            </a>
                        </div>
                    </motion.div>
                </div>
            )}
        </div>
    );
}