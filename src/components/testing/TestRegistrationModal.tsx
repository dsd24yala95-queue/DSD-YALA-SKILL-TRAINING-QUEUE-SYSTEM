"use client";

import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { MasterBranch, createQueueBooking } from "@/lib/services/db-service";
import { formatDateRangeTh } from "@/lib/dateFormatter";

interface PaymentConfig {
    feeAmount: number;
    bankName: string;
    accountName: string;
    accountNumber: string;
    promptPayId: string;
    qrImageUrl: string;
    note: string;
    isConfigured?: boolean;
}

interface VerifiedSlipSummary {
    transRef: string;
    amount: number;
    bankName?: string;
    senderName?: string;
    receiverName?: string;
    receiverAccount?: string;
    dateTimeDisplay?: string;
    dateTimeIso?: string;
    isThirdPartyTransfer?: boolean;
}

interface TestRegistrationModalProps {
    branch: MasterBranch | null;
    userId: string;
    onClose: () => void;
    onSuccess: (createdBooking: any, branch: MasterBranch) => void;
}

async function compressSlipImage(file: File, maxDimension = 1280, quality = 0.82): Promise<File> {
    if (!file.type.startsWith("image/")) return file;
    try {
        const bitmap = await createImageBitmap(file);
        let width = bitmap.width;
        let height = bitmap.height;
        if (width > maxDimension || height > maxDimension) {
            if (width >= height) {
                height = Math.round((height * maxDimension) / width);
                width = maxDimension;
            } else {
                width = Math.round((width * maxDimension) / height);
                height = maxDimension;
            }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return file;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(bitmap, 0, 0, width, height);
        bitmap.close();

        const blob = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob(resolve, "image/jpeg", quality)
        );
        if (!blob) return file;
        return new File([blob], `slip_${Date.now()}.jpg`, { type: "image/jpeg" });
    } catch {
        return file;
    }
}

export default function TestRegistrationModal({
    branch,
    userId,
    onClose,
    onSuccess,
}: TestRegistrationModalProps) {
    const [step, setStep] = useState<1 | 2>(1);
    const [acceptedTerms, setAcceptedTerms] = useState(false);

    const [paymentConfig, setPaymentConfig] = useState<PaymentConfig | null>(null);
    const [configLoading, setConfigLoading] = useState(false);

    const [slipFile, setSlipFile] = useState<File | null>(null);
    const [slipPreview, setSlipPreview] = useState<string | null>(null);
    const [verifyingSlip, setVerifyingSlip] = useState(false);
    const [verifyError, setVerifyError] = useState<string | null>(null);
    const [verificationToken, setVerificationToken] = useState<string | null>(null);
    const [slipSummary, setSlipSummary] = useState<VerifiedSlipSummary | null>(null);

    const [submitting, setSubmitting] = useState(false);
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    useEffect(() => {
        if (!branch) return;
        // Reset state whenever branch changes
        setStep(1);
        setAcceptedTerms(false);
        setSlipFile(null);
        setSlipPreview(null);
        setVerifyingSlip(false);
        setVerifyError(null);
        setVerificationToken(null);
        setSlipSummary(null);
        setSubmitting(false);

        let cancelled = false;
        setConfigLoading(true);
        fetch(`/api/testing/payment-config?t=${Date.now()}`, { cache: "no-store" })
            .then((res) => res.json())
            .then((data) => {
                if (!cancelled && !data.error) {
                    setPaymentConfig(data);
                }
            })
            .catch(() => {
                if (!cancelled) toast.error("ไม่สามารถโหลดข้อมูลค่าสมัครทดสอบได้");
            })
            .finally(() => {
                if (!cancelled) setConfigLoading(false);
            });

        // Lock background scroll while modal is open
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";

        return () => {
            cancelled = true;
            document.body.style.overflow = prevOverflow;
        };
    }, [branch]);

    useEffect(() => {
        return () => {
            if (slipPreview) URL.revokeObjectURL(slipPreview);
        };
    }, [slipPreview]);

    if (!branch) return null;

    const feeAmount = paymentConfig?.feeAmount ?? 100;
    const requiresSlip = feeAmount > 0;
    const maxQueue = branch.maxQueue || 20;
    const currentQueue = branch.currentQueue || 0;
    const remaining = Math.max(0, maxQueue - currentQueue);

    const handleCopyText = async (text: string, label: string) => {
        try {
            await navigator.clipboard.writeText(text);
            toast.success(`คัดลอก${label}แล้ว`);
        } catch {
            toast.error("ไม่สามารถคัดลอกได้ กรุณาคัดลอกด้วยตนเอง");
        }
    };

    const handleSelectSlipFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const raw = e.target.files?.[0];
        if (!raw) return;

        if (!raw.type.startsWith("image/")) {
            toast.error("กรุณาเลือกไฟล์รูปภาพ (JPG, PNG, WEBP)");
            return;
        }
        if (raw.size > 10 * 1024 * 1024) {
            toast.error("ขนาดไฟล์ต้องไม่เกิน 10MB");
            return;
        }

        const compressed = await compressSlipImage(raw);
        if (slipPreview) URL.revokeObjectURL(slipPreview);
        setSlipFile(compressed);
        setSlipPreview(URL.createObjectURL(compressed));
        // Reset previous verification whenever a new file is selected
        setVerificationToken(null);
        setSlipSummary(null);
        setVerifyError(null);
    };

    const handleVerifySlip = async () => {
        if (!slipFile) {
            toast.error("กรุณาแนบรูปสลิปโอนเงินก่อนกดตรวจสอบ");
            return;
        }

        setVerifyingSlip(true);
        setVerifyError(null);
        setVerificationToken(null);
        setSlipSummary(null);

        try {
            const fd = new FormData();
            fd.append("file", slipFile);
            fd.append("branchId", branch.id);

            const res = await fetch("/api/testing/verify-slip", {
                method: "POST",
                body: fd,
            });
            const data = await res.json();

            if (!res.ok || !data.verified || !data.verificationToken) {
                setVerifyError(data.error || "ตรวจสอบสลิปไม่ผ่าน กรุณาตรวจสอบและแนบสลิปใหม่อีกครั้ง");
                toast.error(data.error || "ตรวจสอบสลิปไม่ผ่าน");
                return;
            }

            setVerificationToken(data.verificationToken);
            setSlipSummary(data.slipSummary || null);
            toast.success("ตรวจสอบสลิปผ่านแล้ว! สามารถกดยืนยันสมัครได้ทันที");
        } catch (err: any) {
            const msg = err?.message || "เกิดข้อผิดพลาดในการเชื่อมต่อระบบตรวจสอบสลิป";
            setVerifyError(msg);
            toast.error(msg);
        } finally {
            setVerifyingSlip(false);
        }
    };

    const handleConfirmBooking = async () => {
        if (requiresSlip && !verificationToken) {
            toast.error("กรุณาตรวจสอบสลิปโอนเงินให้ผ่านก่อนกดยืนยันสมัคร");
            return;
        }

        let toastId: string | number | undefined;
        try {
            setSubmitting(true);
            toastId = toast.loading(`กำลังส่งคำขอสมัครทดสอบมาตรฐาน "${branch.branchName}"...`);
            const created = await createQueueBooking(
                userId,
                "test",
                branch.id,
                branch.branchName,
                verificationToken ? { slipVerificationToken: verificationToken } : undefined
            );
            toast.success(`สมัครทดสอบมาตรฐาน "${branch.branchName}" สำเร็จแล้ว!`, { id: toastId });
            onSuccess(created, branch);
        } catch (error: any) {
            console.error("Test booking error:", error);
            toast.error(error.message || "เกิดข้อผิดพลาดในการสมัครทดสอบมาตรฐาน", { id: toastId });
        } finally {
            setSubmitting(false);
        }
    };

    const gpsHref = branch.LocationGPS?.startsWith("http")
        ? branch.LocationGPS
        : branch.LocationGPS
            ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(branch.LocationGPS)}`
            : "https://maps.app.goo.gl/brFvnbXxdL2M5cdk9";

    return (
        <AnimatePresence>
            <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[70] flex items-center justify-center p-2.5 sm:p-4 bg-black/75 backdrop-blur-md overflow-y-auto"
                onClick={() => !submitting && !verifyingSlip && onClose()}
            >
                <motion.div
                    initial={{ opacity: 0, scale: 0.94, y: 16 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.94, y: 16 }}
                    transition={{ duration: 0.22 }}
                    onClick={(e) => e.stopPropagation()}
                    className="relative w-full max-w-2xl bg-[#0F172A] border border-slate-700/80 rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[90dvh] flex flex-col text-white"
                >
                    {/* Header & Stepper */}
                    <div className="px-5 sm:px-7 pt-5 pb-4 bg-gradient-to-r from-blue-950/90 via-slate-900 to-indigo-950/90 border-b border-white/10 shrink-0">
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-300 text-[11px] font-bold mb-1.5">
                                    <i className="fa-solid fa-clipboard-check"></i>
                                    สมัครทดสอบมาตรฐานฝีมือแรงงาน
                                </div>
                                <h3 className="text-lg sm:text-xl font-extrabold text-white leading-snug">
                                    {branch.branchName}
                                </h3>
                            </div>
                            <button
                                type="button"
                                disabled={submitting || verifyingSlip}
                                onClick={onClose}
                                className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white flex items-center justify-center transition-colors shrink-0 disabled:opacity-50"
                                aria-label="ปิดหน้าต่าง"
                            >
                                <i className="fa-solid fa-xmark text-base"></i>
                            </button>
                        </div>

                        {/* Step Indicator */}
                        {requiresSlip && (
                            <div className="mt-4 flex items-center gap-1.5 sm:gap-2 min-w-0">
                                <div className={`flex-1 min-w-0 flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-2 rounded-xl border text-[11px] sm:text-xs font-bold transition-all ${
                                    step === 1
                                        ? "bg-blue-600/25 border-blue-400/60 text-white"
                                        : "bg-emerald-500/15 border-emerald-400/40 text-emerald-300"
                                }`}>
                                    <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-black shrink-0 ${
                                        step === 1 ? "bg-blue-500 text-white" : "bg-emerald-500 text-white"
                                    }`}>
                                        {step > 1 ? <i className="fa-solid fa-check text-[10px]"></i> : "1"}
                                    </span>
                                    <span className="truncate sm:hidden">สรุปรายละเอียด</span>
                                    <span className="truncate hidden sm:inline">สรุปรายละเอียด &amp; เงื่อนไข</span>
                                </div>
                                <i className="fa-solid fa-chevron-right text-slate-500 text-[10px] sm:text-xs shrink-0"></i>
                                <div className={`flex-1 min-w-0 flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-2 rounded-xl border text-[11px] sm:text-xs font-bold transition-all ${
                                    step === 2
                                        ? verificationToken
                                            ? "bg-emerald-500/20 border-emerald-400/60 text-emerald-200"
                                            : "bg-blue-600/25 border-blue-400/60 text-white"
                                        : "bg-white/5 border-white/10 text-slate-400"
                                }`}>
                                    <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-black shrink-0 ${
                                        step === 2
                                            ? verificationToken ? "bg-emerald-500 text-white" : "bg-blue-500 text-white"
                                            : "bg-slate-700 text-slate-400"
                                    }`}>
                                        {verificationToken ? <i className="fa-solid fa-check text-[10px]"></i> : "2"}
                                    </span>
                                    <span className="truncate sm:hidden">แนบสลิป &amp; ตรวจ</span>
                                    <span className="truncate hidden sm:inline">แนบสลิป &amp; ตรวจอัตโนมัติ</span>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Scrollable Body */}
                    <div className="p-5 sm:p-7 overflow-y-auto flex-1 space-y-5">
                        {configLoading ? (
                            <div className="py-14 flex flex-col items-center justify-center gap-3 text-slate-400">
                                <span className="loading loading-spinner loading-md text-blue-400"></span>
                                <p className="text-xs font-semibold">กำลังโหลดรายละเอียดการสมัครและข้อมูลค่าสมัคร...</p>
                            </div>
                        ) : step === 1 ? (
                            /* ================= STEP 1: SUMMARY & TERMS ================= */
                            <div className="space-y-4">
                                {/* Branch Summary Grid */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-800/60 border border-slate-700/60 rounded-2xl p-4">
                                    <div className="flex items-start gap-2.5">
                                        <div className="w-8 h-8 rounded-lg bg-blue-500/15 text-blue-400 flex items-center justify-center shrink-0 mt-0.5">
                                            <i className="fa-solid fa-layer-group text-xs"></i>
                                        </div>
                                        <div>
                                            <p className="text-[11px] text-slate-400">ระดับมาตรฐาน</p>
                                            <p className="text-sm font-bold text-white">ระดับ {branch.levels || "1"}</p>
                                        </div>
                                    </div>
                                    <div className="flex items-start gap-2.5">
                                        <div className="w-8 h-8 rounded-lg bg-indigo-500/15 text-indigo-400 flex items-center justify-center shrink-0 mt-0.5">
                                            <i className="fa-regular fa-calendar-days text-xs"></i>
                                        </div>
                                        <div>
                                            <p className="text-[11px] text-slate-400">วัน-เวลาทดสอบ</p>
                                            <p className="text-sm font-bold text-white">
                                                {formatDateRangeTh(branch.Date, branch.DateEnd) || "ตามกำหนดนัดหมาย"}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="flex items-start gap-2.5">
                                        <div className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                                            <i className="fa-solid fa-location-dot text-xs"></i>
                                        </div>
                                        <div>
                                            <p className="text-[11px] text-slate-400">สถานที่ทดสอบ</p>
                                            <p className="text-sm font-bold text-white leading-snug">
                                                {branch.LocationName || "สนามทดสอบ สพร.24 ยะลา"}
                                            </p>
                                            <a
                                                href={gpsHref}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1 text-[11px] text-blue-400 hover:text-blue-300 font-semibold mt-0.5"
                                            >
                                                <i className="fa-solid fa-map-location-dot"></i> เปิดแผนที่ GPS
                                            </a>
                                        </div>
                                    </div>
                                    <div className="flex items-start gap-2.5">
                                        <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
                                            <i className="fa-solid fa-coins text-xs"></i>
                                        </div>
                                        <div>
                                            <p className="text-[11px] text-slate-400">ค่าธรรมเนียมสมัครทดสอบ</p>
                                            <p className="text-sm font-extrabold text-amber-300">
                                                {feeAmount > 0 ? `${feeAmount.toLocaleString()} บาท` : "ฟรี (ไม่มีค่าธรรมเนียม)"}
                                            </p>
                                            <p className="text-[10px] text-slate-400">โควต้าคงเหลือ {remaining} / {maxQueue} ที่นั่ง</p>
                                        </div>
                                    </div>
                                </div>

                                {/* Documents Checklist */}
                                <div className="bg-blue-950/35 border border-blue-500/25 rounded-2xl p-4">
                                    <h4 className="text-xs font-extrabold text-blue-300 uppercase tracking-wider mb-2.5 flex items-center gap-2">
                                        <i className="fa-solid fa-folder-open"></i>
                                        เอกสารและการเตรียมตัวในวันทดสอบ
                                    </h4>
                                    <ul className="space-y-2 text-xs text-slate-200 leading-relaxed">
                                        <li className="flex items-start gap-2">
                                            <i className="fa-solid fa-circle-check text-emerald-400 mt-0.5 shrink-0"></i>
                                            <span><strong>บัตรประจำตัวประชาชนตัวจริง</strong> (ยังไม่หมดอายุ) สำหรับยืนยันตัวตนและรายงานตัว</span>
                                        </li>
                                        <li className="flex items-start gap-2">
                                            <i className="fa-solid fa-circle-check text-emerald-400 mt-0.5 shrink-0"></i>
                                            <span><strong>สำเนาวุฒิการศึกษา</strong> หรือหนังสือรับรองประสบการณ์ทำงานในสาขาที่สมัคร (ถ้ามี)</span>
                                        </li>
                                        <li className="flex items-start gap-2">
                                            <i className="fa-solid fa-circle-check text-emerald-400 mt-0.5 shrink-0"></i>
                                            <span><strong>รูปถ่ายหน้าตรงขนาด 1 นิ้ว จำนวน 2 รูป</strong> (ถ่ายไม่เกิน 6 เดือน)</span>
                                        </li>
                                        <li className="flex items-start gap-2">
                                            <i className="fa-solid fa-circle-check text-emerald-400 mt-0.5 shrink-0"></i>
                                            <span><strong>แต่งกายสุภาพและสวมรองเท้าหุ้มส้น</strong> เพื่อความปลอดภัยในการทดสอบภาคปฏิบัติ</span>
                                        </li>
                                    </ul>
                                </div>

                                {/* Conditions & Confirmation Checkbox */}
                                <label className="flex items-start gap-3 p-4 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 cursor-pointer transition-colors">
                                    <input
                                        type="checkbox"
                                        checked={acceptedTerms}
                                        onChange={(e) => setAcceptedTerms(e.target.checked)}
                                        className="checkbox checkbox-primary checkbox-sm mt-0.5"
                                    />
                                    <span className="text-xs text-slate-200 leading-relaxed">
                                        ข้าพเจ้าได้ตรวจสอบรายละเอียดสาขา วัน-เวลา สถานที่ เอกสารที่ต้องเตรียม และเงื่อนไขการสมัครทดสอบมาตรฐานฝีมือแรงงานเรียบร้อยแล้ว
                                        {requiresSlip && " และรับทราบว่าต้องแนบสลิปโอนเงินค่าสมัครที่ผ่านการตรวจสอบก่อนยืนยันการสมัคร"}
                                    </span>
                                </label>
                            </div>
                        ) : (
                            /* ================= STEP 2: PAYMENT & AI SLIP VERIFICATION ================= */
                            <div className="space-y-4">
                                {/* Bank / PromptPay Info Card */}
                                <div className="bg-gradient-to-br from-slate-800/90 to-slate-900 border border-blue-500/30 rounded-2xl p-4 sm:p-5">
                                    <div className="flex flex-col sm:flex-row gap-4 items-center sm:items-start">
                                        {paymentConfig?.qrImageUrl && (
                                            <div className="w-36 h-36 sm:w-40 sm:h-40 rounded-2xl bg-white p-2 shrink-0 shadow-lg flex items-center justify-center overflow-hidden">
                                                <img
                                                    src={paymentConfig.qrImageUrl}
                                                    alt="QR Code รับโอนค่าสมัครทดสอบ"
                                                    className="w-full h-full object-contain"
                                                />
                                            </div>
                                        )}
                                        <div className="flex-1 w-full space-y-2 text-center sm:text-left">
                                            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/30 text-amber-300 text-xs font-extrabold">
                                                <i className="fa-solid fa-money-bill-transfer"></i>
                                                ยอดที่ต้องโอน: {feeAmount.toLocaleString()} บาท
                                            </div>
                                            <div className="space-y-1 text-xs sm:text-sm">
                                                <p className="text-slate-300">
                                                    <span className="text-slate-400">ธนาคาร:</span>{" "}
                                                    <strong className="text-white">{paymentConfig?.bankName || "-"}</strong>
                                                </p>
                                                <p className="text-slate-300">
                                                    <span className="text-slate-400">ชื่อบัญชี:</span>{" "}
                                                    <strong className="text-white">{paymentConfig?.accountName || "-"}</strong>
                                                </p>
                                                {paymentConfig?.accountNumber && (
                                                    <div className="flex items-center justify-center sm:justify-start gap-2 pt-0.5">
                                                        <span className="text-slate-400">เลขบัญชี:</span>
                                                        <code className="px-2 py-0.5 rounded-lg bg-slate-950/80 text-blue-300 font-bold tracking-wider">
                                                            {paymentConfig.accountNumber}
                                                        </code>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleCopyText(paymentConfig.accountNumber, "เลขบัญชี")}
                                                            className="px-2 py-1 rounded-lg bg-blue-500/20 hover:bg-blue-500/30 text-blue-300 text-[11px] font-bold transition-colors"
                                                        >
                                                            <i className="fa-regular fa-copy mr-1"></i>คัดลอก
                                                        </button>
                                                    </div>
                                                )}
                                                {paymentConfig?.promptPayId && (
                                                    <div className="flex items-center justify-center sm:justify-start gap-2 pt-0.5">
                                                        <span className="text-slate-400">พร้อมเพย์:</span>
                                                        <code className="px-2 py-0.5 rounded-lg bg-slate-950/80 text-emerald-300 font-bold tracking-wider">
                                                            {paymentConfig.promptPayId}
                                                        </code>
                                                        <button
                                                            type="button"
                                                            onClick={() => handleCopyText(paymentConfig.promptPayId, "เลขพร้อมเพย์")}
                                                            className="px-2 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-[11px] font-bold transition-colors"
                                                        >
                                                            <i className="fa-regular fa-copy mr-1"></i>คัดลอก
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Third-party transfer & 1-slip-per-applicant notice */}
                                    <div className="mt-3.5 pt-3 border-t border-white/10 flex items-start gap-2 text-[11px] text-amber-200/90 leading-relaxed">
                                        <i className="fa-solid fa-circle-info text-amber-400 mt-0.5 shrink-0"></i>
                                        <span>
                                            {paymentConfig?.note ||
                                                "สามารถให้บุคคลอื่นช่วยโอนเงินแทนได้ แต่กรุณาโอนแยก 1 สลิป ต่อ 1 ผู้สมัคร และใช้สลิปที่โอนภายใน 7 วันล่าสุด"}
                                        </span>
                                    </div>
                                </div>

                                {!paymentConfig?.isConfigured && (
                                    <div className="p-3.5 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2">
                                        <i className="fa-solid fa-triangle-exclamation text-rose-400 mt-0.5"></i>
                                        <span>เจ้าหน้าที่ยังไม่ได้ตั้งค่าบัญชีรับโอนในระบบ กรุณาติดต่อเจ้าหน้าที่ สพร.24 ยะลา</span>
                                    </div>
                                )}

                                {/* Upload Slip Box */}
                                <div className={`bg-slate-800/50 border border-dashed rounded-2xl p-4 transition-opacity ${
                                    !paymentConfig?.isConfigured
                                        ? "border-slate-700 opacity-50"
                                        : "border-slate-600"
                                }`}>
                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp"
                                        onChange={handleSelectSlipFile}
                                        disabled={!paymentConfig?.isConfigured}
                                        className="hidden"
                                    />

                                    {!slipPreview ? (
                                        <button
                                            type="button"
                                            disabled={!paymentConfig?.isConfigured}
                                            onClick={() => paymentConfig?.isConfigured && fileInputRef.current?.click()}
                                            className={`w-full py-6 flex flex-col items-center justify-center gap-2 transition-colors ${
                                                !paymentConfig?.isConfigured
                                                    ? "text-slate-500 cursor-not-allowed"
                                                    : "text-slate-300 hover:text-white"
                                            }`}
                                        >
                                            <div className="w-12 h-12 rounded-2xl bg-blue-500/15 border border-blue-400/30 text-blue-400 flex items-center justify-center text-xl">
                                                <i className="fa-solid fa-receipt"></i>
                                            </div>
                                            <p className="text-sm font-bold">
                                                {!paymentConfig?.isConfigured ? "ยังไม่เปิดรับแนบสลิปชั่วคราว" : "คลิกเพื่อแนบรูปสลิปโอนเงิน"}
                                            </p>
                                            <p className="text-[11px] text-slate-400 text-center">
                                                {!paymentConfig?.isConfigured
                                                    ? "รอเจ้าหน้าที่ตั้งค่าบัญชีรับโอนในระบบก่อนแนบสลิป"
                                                    : "รองรับ JPG, PNG, WEBP (ระบบจะย่อขนาดอัตโนมัติและเก็บอย่างปลอดภัย)"}
                                            </p>
                                        </button>
                                    ) : (
                                        <div className="flex flex-col sm:flex-row items-center gap-4">
                                            <div className="w-32 h-44 rounded-xl overflow-hidden border border-white/15 bg-black/40 shrink-0">
                                                <img
                                                    src={slipPreview}
                                                    alt="ตัวอย่างสลิปโอนเงิน"
                                                    className="w-full h-full object-contain"
                                                />
                                            </div>
                                            <div className="flex-1 w-full space-y-2.5">
                                                <div className="flex items-center justify-between gap-2">
                                                    <p className="text-xs font-bold text-slate-200 truncate">
                                                        {slipFile?.name || "สลิปโอนเงิน"}
                                                    </p>
                                                    <button
                                                        type="button"
                                                        disabled={verifyingSlip || submitting}
                                                        onClick={() => fileInputRef.current?.click()}
                                                        className="text-xs text-blue-400 hover:text-blue-300 font-bold shrink-0 disabled:opacity-50"
                                                    >
                                                        เปลี่ยนรูป
                                                    </button>
                                                </div>

                                                <button
                                                    type="button"
                                                    disabled={verifyingSlip || submitting || !paymentConfig?.isConfigured}
                                                    onClick={handleVerifySlip}
                                                    className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-slate-950 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                                                >
                                                    {verifyingSlip ? (
                                                        <>
                                                            <span className="loading loading-spinner loading-xs"></span>
                                                            AI กำลังตรวจสอบสลิปโอนเงิน...
                                                        </>
                                                    ) : verificationToken ? (
                                                        <>
                                                            <i className="fa-solid fa-rotate-right"></i>
                                                            ตรวจสอบสลิปใหม่อีกครั้ง
                                                        </>
                                                    ) : (
                                                        <>
                                                            <i className="fa-solid fa-shield-check"></i>
                                                            ตรวจสอบสลิปโอนเงิน
                                                        </>
                                                    )}
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* Verification Error Result */}
                                {verifyError && (
                                    <div className="p-4 rounded-2xl bg-rose-500/15 border border-rose-500/40 text-rose-200 text-xs space-y-1">
                                        <div className="font-extrabold text-rose-300 flex items-center gap-2">
                                            <i className="fa-solid fa-circle-xmark text-sm"></i>
                                            ตรวจสอบสลิปไม่ผ่าน — ยังไม่สามารถยืนยันการสมัครได้
                                        </div>
                                        <p className="leading-relaxed">{verifyError}</p>
                                    </div>
                                )}

                                {/* Verification Success Result */}
                                {verificationToken && slipSummary && (
                                    <div className="p-4 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-100 text-xs space-y-2">
                                        <div className="font-extrabold text-emerald-300 flex items-center justify-between gap-2">
                                            <span className="flex items-center gap-2">
                                                <i className="fa-solid fa-circle-check text-sm"></i>
                                                ตรวจสอบสลิปผ่านเรียบร้อยแล้ว!
                                            </span>
                                            {slipSummary.isThirdPartyTransfer && (
                                                <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[10px] font-bold">
                                                    โอนแทนผู้สมัคร
                                                </span>
                                            )}
                                        </div>
                                        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] bg-black/20 rounded-xl p-3">
                                            <div>
                                                <span className="text-slate-400">ยอดเงิน:</span>{" "}
                                                <strong className="text-emerald-300">{slipSummary.amount.toLocaleString()} บาท</strong>
                                            </div>
                                            <div>
                                                <span className="text-slate-400">ธนาคาร:</span>{" "}
                                                <strong className="text-white">{slipSummary.bankName || "-"}</strong>
                                            </div>
                                            <div className="col-span-2">
                                                <span className="text-slate-400">ผู้โอน:</span>{" "}
                                                <strong className="text-white">{slipSummary.senderName || "-"}</strong>
                                            </div>
                                            <div className="col-span-2">
                                                <span className="text-slate-400">วัน-เวลาโอน:</span>{" "}
                                                <strong className="text-white">{slipSummary.dateTimeDisplay || "-"}</strong>
                                            </div>
                                            <div className="col-span-2 truncate">
                                                <span className="text-slate-400">เลขอ้างอิง:</span>{" "}
                                                <code className="text-blue-300 font-bold">{slipSummary.transRef}</code>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Footer Action Buttons */}
                    <div className="px-4 sm:px-7 py-3.5 sm:py-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] bg-slate-950/90 border-t border-white/10 flex items-center justify-between gap-2.5 sm:gap-3 shrink-0">
                        {step === 1 ? (
                            <>
                                <button
                                    type="button"
                                    onClick={onClose}
                                    className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs sm:text-sm font-bold transition-colors shrink-0"
                                >
                                    ยกเลิก
                                </button>
                                {requiresSlip ? (
                                    <button
                                        type="button"
                                        disabled={!acceptedTerms || configLoading}
                                        onClick={() => setStep(2)}
                                        className="px-4 sm:px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs sm:text-sm font-extrabold flex items-center gap-1.5 sm:gap-2 shadow-lg transition-all disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                                    >
                                        <span className="sm:hidden">ถัดไป: แนบสลิป</span>
                                        <span className="hidden sm:inline">ถัดไป: โอนค่าสมัครและแนบสลิป</span>
                                        <i className="fa-solid fa-arrow-right"></i>
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        disabled={!acceptedTerms || submitting || configLoading}
                                        onClick={handleConfirmBooking}
                                        className="px-4 sm:px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white text-xs sm:text-sm font-extrabold flex items-center gap-1.5 sm:gap-2 shadow-lg transition-all disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                                    >
                                        {submitting ? (
                                            <><span className="loading loading-spinner loading-xs"></span> กำลังยืนยัน...</>
                                        ) : (
                                            <><i className="fa-solid fa-paper-plane"></i> ยืนยันสมัคร</>
                                        )}
                                    </button>
                                )}
                            </>
                        ) : (
                            <>
                                <button
                                    type="button"
                                    disabled={verifyingSlip || submitting}
                                    onClick={() => setStep(1)}
                                    className="px-3.5 sm:px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs sm:text-sm font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50 shrink-0"
                                >
                                    <i className="fa-solid fa-arrow-left"></i> ย้อนกลับ
                                </button>
                                <button
                                    type="button"
                                    disabled={!verificationToken || submitting || verifyingSlip}
                                    onClick={handleConfirmBooking}
                                    className={`px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold flex items-center gap-1.5 sm:gap-2 shadow-lg transition-all whitespace-nowrap ${
                                        verificationToken
                                            ? "bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-600 hover:to-teal-700 text-white"
                                            : "bg-slate-800 text-slate-500 border border-slate-700 cursor-not-allowed"
                                    }`}
                                >
                                    {submitting ? (
                                        <><span className="loading loading-spinner loading-xs"></span> กำลังบันทึก...</>
                                    ) : verificationToken ? (
                                        <><i className="fa-solid fa-circle-check"></i> <span className="sm:hidden">ยืนยันสมัคร</span><span className="hidden sm:inline">ยืนยันสมัครทดสอบมาตรฐาน</span></>
                                    ) : (
                                        <><i className="fa-solid fa-lock"></i> <span className="sm:hidden">รอตรวจสลิป</span><span className="hidden sm:inline">รอตรวจสอบสลิปก่อนยืนยัน</span></>
                                    )}
                                </button>
                            </>
                        )}
                    </div>
                </motion.div>
            </motion.div>
        </AnimatePresence>
    );
}
