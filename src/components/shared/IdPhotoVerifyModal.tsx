"use client";

import React, { useEffect, useState } from "react";
import {
    analyzeIdPhoto,
    IdPhotoAnalysis,
    IdPhotoBackgroundOption,
    renderProcessedIdPhoto,
} from "@/lib/imageVerification";

interface IdPhotoVerifyModalProps {
    file: File | null;
    onCancel: () => void;
    onConfirm: (processedFile: File, dataUrl: string) => void;
}

export default function IdPhotoVerifyModal({
    file,
    onCancel,
    onConfirm,
}: IdPhotoVerifyModalProps) {
    const [analyzing, setAnalyzing] = useState(false);
    const [analysis, setAnalysis] = useState<IdPhotoAnalysis | null>(null);
    const [bgOption, setBgOption] = useState<IdPhotoBackgroundOption>("original");
    const [previewUrl, setPreviewUrl] = useState<string>("");
    const [processedFile, setProcessedFile] = useState<File | null>(null);
    const [errorMsg, setErrorMsg] = useState<string>("");

    useEffect(() => {
        if (!file) {
            setAnalysis(null);
            setPreviewUrl("");
            setProcessedFile(null);
            setErrorMsg("");
            return;
        }

        let cancelled = false;
        setAnalyzing(true);
        setAnalysis(null);
        setBgOption("original");
        setErrorMsg("");

        analyzeIdPhoto(file)
            .then(async (res) => {
                if (cancelled) return;
                setAnalysis(res);
                if (res.imageElement?.naturalWidth > 0) {
                    const rendered = await renderProcessedIdPhoto(res, "original");
                    if (!cancelled) {
                        setPreviewUrl(rendered.dataUrl);
                        setProcessedFile(rendered.file);
                    }
                }
            })
            .catch((err: unknown) => {
                if (!cancelled) {
                    setErrorMsg(err instanceof Error ? err.message : "ไม่สามารถตรวจสอบรูปภาพได้");
                }
            })
            .finally(() => {
                if (!cancelled) setAnalyzing(false);
            });

        return () => {
            cancelled = true;
        };
    }, [file]);

    useEffect(() => {
        if (!analysis || analysis.imageElement.naturalWidth === 0) return;
        let cancelled = false;
        renderProcessedIdPhoto(analysis, bgOption)
            .then((rendered) => {
                if (!cancelled) {
                    setPreviewUrl(rendered.dataUrl);
                    setProcessedFile(rendered.file);
                }
            })
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, [analysis, bgOption]);

    if (!file) return null;

    const hasWarnings = Boolean(analysis?.checks.some((c) => c.status === "warn"));
    const canConfirm = Boolean(!analyzing && analysis?.canProceed && processedFile && previewUrl);

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 backdrop-blur-xs p-4">
            <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-2xl w-full overflow-hidden max-h-[92vh] flex flex-col">
                {/* Header */}
                <div className="bg-gradient-to-r from-indigo-600 to-blue-600 px-6 py-4 text-white flex items-center justify-between shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-2xl bg-white/15 flex items-center justify-center text-lg">
                            <i className="fa-solid fa-camera-retro"></i>
                        </div>
                        <div>
                            <h3 className="text-base font-extrabold leading-tight">
                                ตรวจสอบและจัดกรอบรูปถ่ายติดบัตรอัตโนมัติ
                            </h3>
                            <p className="text-xs text-blue-100 mt-0.5">
                                ตรวจบนเครื่องของคุณโดยตรง (ไม่ส่งรูปออกไปภายนอกก่อนกดยืนยัน)
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onCancel}
                        className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors"
                        aria-label="ปิด"
                    >
                        <i className="fa-solid fa-xmark"></i>
                    </button>
                </div>

                {/* Body */}
                <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
                    {analyzing ? (
                        <div className="py-12 flex flex-col items-center justify-center text-center gap-3">
                            <span className="loading loading-spinner loading-lg text-indigo-600"></span>
                            <p className="text-sm font-bold text-slate-800">
                                กำลังตรวจสอบใบหน้า ความคมชัด แสง และพื้นหลัง...
                            </p>
                            <p className="text-xs text-slate-400">
                                ครั้งแรกอาจใช้เวลาโหลดตัวตรวจจับ 2-3 วินาที
                            </p>
                        </div>
                    ) : errorMsg ? (
                        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold">
                            <i className="fa-solid fa-triangle-exclamation mr-2"></i>
                            {errorMsg}
                        </div>
                    ) : analysis ? (
                        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                            {/* Left: 1:1.5 Cropped Preview + Background Switcher */}
                            <div className="md:col-span-5 flex flex-col items-center gap-3">
                                <div className="w-44 aspect-[2/3] rounded-2xl overflow-hidden border-2 border-slate-200 shadow-md bg-slate-100 relative">
                                    {previewUrl ? (
                                        <img
                                            src={previewUrl}
                                            alt="ตัวอย่างรูปติดบัตร"
                                            className="w-full h-full object-cover"
                                        />
                                    ) : (
                                        <div className="w-full h-full flex items-center justify-center text-slate-400 text-xs">
                                            ไม่มีตัวอย่างภาพ
                                        </div>
                                    )}
                                    <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-full bg-slate-900/70 text-white text-[10px] font-bold">
                                        1:1.5 (400×600)
                                    </span>
                                </div>

                                {analysis.personMask && analysis.canProceed && (
                                    <div className="w-full">
                                        <p className="text-[11px] font-bold text-slate-600 mb-1.5 text-center">
                                            ปรับพื้นหลังรูปติดบัตรอัตโนมัติ:
                                        </p>
                                        <div className="grid grid-cols-3 gap-1.5">
                                            {(
                                                [
                                                    { id: "original", label: "เดิม" },
                                                    { id: "white", label: "สีขาว" },
                                                    { id: "blue", label: "สีน้ำเงิน" },
                                                ] as const
                                            ).map((opt) => (
                                                <button
                                                    key={opt.id}
                                                    type="button"
                                                    onClick={() => setBgOption(opt.id)}
                                                    className={`py-1.5 px-2 rounded-xl text-[11px] font-bold border transition-all ${
                                                        bgOption === opt.id
                                                            ? "bg-indigo-600 text-white border-indigo-600 shadow-xs"
                                                            : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                                                    }`}
                                                >
                                                    {opt.label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Right: Score + Checklist */}
                            <div className="md:col-span-7 space-y-3">
                                <div
                                    className={`p-3.5 rounded-2xl border flex items-center justify-between ${
                                        !analysis.canProceed
                                            ? "bg-rose-50 border-rose-200 text-rose-800"
                                            : hasWarnings
                                                ? "bg-amber-50 border-amber-200 text-amber-800"
                                                : "bg-emerald-50 border-emerald-200 text-emerald-800"
                                    }`}
                                >
                                    <div className="flex items-center gap-2 text-xs font-extrabold">
                                        <i
                                            className={`fa-solid ${
                                                !analysis.canProceed
                                                    ? "fa-circle-xmark text-rose-600"
                                                    : hasWarnings
                                                        ? "fa-circle-exclamation text-amber-600"
                                                        : "fa-circle-check text-emerald-600"
                                            } text-base`}
                                        ></i>
                                        <span>
                                            {!analysis.canProceed
                                                ? "ไม่ผ่านเกณฑ์ขั้นต่ำ กรุณาเลือกรูปใหม่"
                                                : hasWarnings
                                                    ? "ใช้งานได้ (มีคำแนะนำเพิ่มเติม)"
                                                    : "ผ่านเกณฑ์รูปถ่ายติดบัตรเรียบร้อย"}
                                        </span>
                                    </div>
                                    <span className="text-xs font-black px-2.5 py-1 rounded-full bg-white/80">
                                        {analysis.score}/100
                                    </span>
                                </div>

                                <div className="space-y-2">
                                    {analysis.checks.map((item) => (
                                        <div
                                            key={item.id}
                                            className="p-2.5 rounded-xl border border-slate-100 bg-slate-50/70 flex items-start gap-2.5"
                                        >
                                            <i
                                                className={`fa-solid mt-0.5 text-sm ${
                                                    item.status === "pass"
                                                        ? "fa-circle-check text-emerald-500"
                                                        : item.status === "warn"
                                                            ? "fa-triangle-exclamation text-amber-500"
                                                            : "fa-circle-xmark text-rose-500"
                                                }`}
                                            ></i>
                                            <div className="min-w-0">
                                                <p className="text-xs font-bold text-slate-800">{item.label}</p>
                                                <p className="text-[11px] text-slate-500 leading-snug">{item.detail}</p>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    ) : null}
                </div>

                {/* Footer */}
                <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5 shrink-0">
                    <button
                        type="button"
                        onClick={onCancel}
                        className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-bold transition-colors"
                    >
                        <i className="fa-solid fa-rotate-left mr-1.5"></i>
                        เลือกรูปใหม่ / ยกเลิก
                    </button>
                    <button
                        type="button"
                        disabled={!canConfirm}
                        onClick={() => {
                            if (processedFile && previewUrl) {
                                onConfirm(processedFile, previewUrl);
                            }
                        }}
                        className={`px-5 py-2.5 rounded-xl text-xs font-extrabold transition-all flex items-center gap-1.5 ${
                            canConfirm
                                ? "bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-600/20 active:scale-95"
                                : "bg-slate-200 text-slate-400 cursor-not-allowed"
                        }`}
                    >
                        <i className="fa-solid fa-check"></i>
                        ยืนยันใช้รูปนี้
                    </button>
                </div>
            </div>
        </div>
    );
}
