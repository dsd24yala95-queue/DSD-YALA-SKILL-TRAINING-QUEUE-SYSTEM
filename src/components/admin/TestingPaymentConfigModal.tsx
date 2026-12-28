"use client";

import React, { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";

interface TestingPaymentConfigModalProps {
    isOpen: boolean;
    onClose: () => void;
}

export default function TestingPaymentConfigModal({
    isOpen,
    onClose,
}: TestingPaymentConfigModalProps) {
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [feeAmount, setFeeAmount] = useState<string>("100");
    const [bankName, setBankName] = useState("ธนาคารกรุงไทย");
    const [accountName, setAccountName] = useState("สถาบันพัฒนาฝีมือแรงงาน 24 ยะลา");
    const [accountNumber, setAccountNumber] = useState("");
    const [promptPayId, setPromptPayId] = useState("");
    const [note, setNote] = useState(
        "สามารถให้บุคคลอื่นช่วยโอนเงินแทนได้ แต่กรุณาโอนแยก 1 สลิป ต่อ 1 ผู้สมัคร และใช้สลิปที่โอนภายใน 7 วันล่าสุด"
    );
    const [existingQrUrl, setExistingQrUrl] = useState("");
    const [removeQr, setRemoveQr] = useState(false);
    const [qrFile, setQrFile] = useState<File | null>(null);
    const [qrPreview, setQrPreview] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    useEffect(() => {
        if (!isOpen) return;
        setLoading(true);
        setQrFile(null);
        setQrPreview(null);
        setRemoveQr(false);

        fetch("/api/admin/testing-payment-config")
            .then((res) => res.json())
            .then((data) => {
                if (!data.error) {
                    setFeeAmount(String(data.feeAmount ?? 100));
                    setBankName(data.bankName || "ธนาคารกรุงไทย");
                    setAccountName(data.accountName || "สถาบันพัฒนาฝีมือแรงงาน 24 ยะลา");
                    setAccountNumber(data.accountNumber || "");
                    setPromptPayId(data.promptPayId || "");
                    setExistingQrUrl(data.qrImageUrl || "");
                    if (data.note) setNote(data.note);
                }
            })
            .catch(() => toast.error("ไม่สามารถโหลดการตั้งค่าการชำระเงินได้"))
            .finally(() => setLoading(false));
    }, [isOpen]);

    useEffect(() => {
        return () => {
            if (qrPreview) URL.revokeObjectURL(qrPreview);
        };
    }, [qrPreview]);

    const handleSelectQr = (e: React.ChangeEvent<HTMLInputElement>) => {
        const f = e.target.files?.[0];
        if (!f) return;
        if (!f.type.startsWith("image/")) {
            toast.error("กรุณาเลือกไฟล์รูปภาพ (JPG, PNG, WEBP)");
            return;
        }
        if (f.size > 5 * 1024 * 1024) {
            toast.error("ขนาดรูป QR Code ต้องไม่เกิน 5MB");
            return;
        }
        if (qrPreview) URL.revokeObjectURL(qrPreview);
        setQrFile(f);
        setQrPreview(URL.createObjectURL(f));
        setRemoveQr(false);
    };

    const handleSave = async () => {
        const numericFee = Number(feeAmount);
        if (Number.isNaN(numericFee) || numericFee < 0) {
            toast.error("กรุณาระบุค่าสมัครเป็นตัวเลขตั้งแต่ 0 ขึ้นไป");
            return;
        }
        if (numericFee > 0 && !accountNumber.trim() && !promptPayId.trim()) {
            toast.error("กรุณาระบุเลขบัญชีธนาคาร หรือหมายเลขพร้อมเพย์อย่างน้อย 1 ช่องทาง");
            return;
        }

        setSaving(true);
        try {
            const fd = new FormData();
            fd.append("feeAmount", String(numericFee));
            fd.append("bankName", bankName.trim());
            fd.append("accountName", accountName.trim());
            fd.append("accountNumber", accountNumber.trim());
            fd.append("promptPayId", promptPayId.trim());
            fd.append("note", note.trim());
            if (removeQr) fd.append("removeQr", "true");
            if (qrFile) fd.append("qrFile", qrFile);

            const res = await fetch("/api/admin/testing-payment-config", {
                method: "POST",
                body: fd,
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.error || "บันทึกไม่สำเร็จ");
            }

            toast.success("บันทึกการตั้งค่าการชำระเงินทดสอบเรียบร้อยแล้ว!");
            onClose();
        } catch (err: any) {
            toast.error(err.message || "เกิดข้อผิดพลาดในการบันทึก");
        } finally {
            setSaving(false);
        }
    };

    const shownQr = qrPreview || (!removeQr ? existingQrUrl : "");

    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm overflow-y-auto"
                    onClick={() => !saving && onClose()}
                >
                    <motion.div
                        initial={{ opacity: 0, scale: 0.94, y: 12 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.94, y: 12 }}
                        onClick={(e) => e.stopPropagation()}
                        className="bg-white rounded-3xl shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden"
                    >
                        <div className="px-6 py-4 bg-gradient-to-r from-emerald-600 to-teal-600 text-white flex items-center justify-between shrink-0">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">
                                    <i className="fa-solid fa-money-check-dollar text-base"></i>
                                </div>
                                <div>
                                    <h3 className="font-extrabold text-base leading-tight">
                                        ตั้งค่าการชำระเงินทดสอบมาตรฐาน
                                    </h3>
                                    <p className="text-[11px] text-emerald-100">
                                        ใช้แสดงในขั้นตอนสมัครทดสอบและเป็นเกณฑ์ตรวจสลิป AI
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                disabled={saving}
                                onClick={onClose}
                                className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors"
                            >
                                <i className="fa-solid fa-xmark"></i>
                            </button>
                        </div>

                        <div className="p-6 overflow-y-auto flex-1 space-y-4">
                            {loading ? (
                                <div className="py-12 flex flex-col items-center gap-2 text-slate-400">
                                    <span className="loading loading-spinner loading-md text-emerald-600"></span>
                                    <p className="text-xs font-semibold">กำลังโหลดข้อมูล...</p>
                                </div>
                            ) : (
                                <>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 mb-1">
                                                ค่าธรรมเนียมสมัครทดสอบ (บาท) *
                                            </label>
                                            <input
                                                type="number"
                                                min={0}
                                                step={1}
                                                value={feeAmount}
                                                onChange={(e) => setFeeAmount(e.target.value)}
                                                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                                                placeholder="100"
                                            />
                                            <p className="text-[10px] text-slate-400 mt-1">
                                                หากตั้งเป็น 0 บาท ระบบจะข้ามขั้นตอนแนบสลิปอัตโนมัติ
                                            </p>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 mb-1">
                                                ชื่อธนาคาร *
                                            </label>
                                            <input
                                                type="text"
                                                value={bankName}
                                                onChange={(e) => setBankName(e.target.value)}
                                                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                                                placeholder="เช่น ธนาคารกรุงไทย"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 mb-1">
                                            ชื่อบัญชีรับโอน *
                                        </label>
                                        <input
                                            type="text"
                                            value={accountName}
                                            onChange={(e) => setAccountName(e.target.value)}
                                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                                            placeholder="เช่น สถาบันพัฒนาฝีมือแรงงาน 24 ยะลา"
                                        />
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 mb-1">
                                                เลขที่บัญชีธนาคาร
                                            </label>
                                            <input
                                                type="text"
                                                value={accountNumber}
                                                onChange={(e) => setAccountNumber(e.target.value)}
                                                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                                                placeholder="เช่น 909-0-xxxxx-x"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-bold text-slate-700 mb-1">
                                                หมายเลขพร้อมเพย์ (ถ้ามี)
                                            </label>
                                            <input
                                                type="text"
                                                value={promptPayId}
                                                onChange={(e) => setPromptPayId(e.target.value)}
                                                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm font-mono text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                                                placeholder="เบอร์โทร หรือ เลขประจำตัวผู้เสียภาษี"
                                            />
                                        </div>
                                    </div>

                                    {/* QR Code Upload */}
                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                                            รูป QR Code รับโอนเงิน (แสดงให้ผู้สมัครสแกน)
                                        </label>
                                        <input
                                            ref={fileInputRef}
                                            type="file"
                                            accept="image/jpeg,image/png,image/webp"
                                            onChange={handleSelectQr}
                                            className="hidden"
                                        />
                                        <div className="flex items-center gap-4 p-3.5 rounded-2xl border border-dashed border-slate-300 bg-slate-50">
                                            {shownQr ? (
                                                <div className="w-24 h-24 rounded-xl bg-white border border-slate-200 p-1.5 shrink-0 overflow-hidden">
                                                    <img
                                                        src={shownQr}
                                                        alt="QR รับโอน"
                                                        className="w-full h-full object-contain"
                                                    />
                                                </div>
                                            ) : (
                                                <div className="w-24 h-24 rounded-xl bg-slate-200/70 text-slate-400 flex flex-col items-center justify-center shrink-0">
                                                    <i className="fa-solid fa-qrcode text-2xl"></i>
                                                    <span className="text-[10px] mt-1 font-semibold">ยังไม่มี QR</span>
                                                </div>
                                            )}
                                            <div className="flex-1 space-y-2">
                                                <div className="flex flex-wrap gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => fileInputRef.current?.click()}
                                                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                                                    >
                                                        <i className="fa-solid fa-upload mr-1.5"></i>
                                                        {shownQr ? "เปลี่ยนรูป QR Code" : "อัปโหลดรูป QR Code"}
                                                    </button>
                                                    {shownQr && (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setQrFile(null);
                                                                setQrPreview(null);
                                                                setRemoveQr(true);
                                                            }}
                                                            className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs font-bold transition-colors"
                                                        >
                                                            ลบรูป
                                                        </button>
                                                    )}
                                                </div>
                                                <p className="text-[11px] text-slate-500">
                                                    รองรับไฟล์ JPG, PNG, WEBP ขนาดไม่เกิน 5MB
                                                </p>
                                            </div>
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 mb-1">
                                            หมายเหตุ/คำแนะนำการโอนเงิน
                                        </label>
                                        <textarea
                                            rows={2}
                                            value={note}
                                            onChange={(e) => setNote(e.target.value)}
                                            className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                                        />
                                    </div>
                                </>
                            )}
                        </div>

                        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex gap-3 shrink-0">
                            <button
                                type="button"
                                disabled={saving}
                                onClick={onClose}
                                className="flex-1 py-2.5 rounded-xl bg-slate-200/80 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors"
                            >
                                ยกเลิก
                            </button>
                            <button
                                type="button"
                                disabled={saving || loading}
                                onClick={handleSave}
                                className="flex-1 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-600/20 transition-all disabled:opacity-50"
                            >
                                {saving ? "กำลังบันทึก..." : "💾 บันทึกการตั้งค่าการชำระเงิน"}
                            </button>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}
