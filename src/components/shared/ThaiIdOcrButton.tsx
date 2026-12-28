"use client";

import React, { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { SmartCardDraft } from "@/lib/smartcard-client";

interface ThaiIdOcrButtonProps {
    onScanned: (draft: SmartCardDraft) => void | Promise<void>;
    disabled?: boolean;
    label?: string;
    className?: string;
}

async function compressCardImageToBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            URL.revokeObjectURL(url);
            const maxW = 1280;
            const scale = img.naturalWidth > maxW ? maxW / img.naturalWidth : 1;
            const w = Math.max(1, Math.round(img.naturalWidth * scale));
            const h = Math.max(1, Math.round(img.naturalHeight * scale));
            const canvas = document.createElement("canvas");
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext("2d");
            if (!ctx) {
                reject(new Error("Canvas unavailable"));
                return;
            }
            ctx.drawImage(img, 0, 0, w, h);
            resolve(canvas.toDataURL("image/jpeg", 0.85));
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error("ไม่สามารถอ่านไฟล์รูปภาพได้"));
        };
        img.src = url;
    });
}

export default function ThaiIdOcrButton({
    onScanned,
    disabled = false,
    label = "สแกนหน้าบัตร (กล้อง)",
    className,
}: ThaiIdOcrButtonProps) {
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const videoRef = useRef<HTMLVideoElement | null>(null);
    const streamRef = useRef<MediaStream | null>(null);

    const [modalOpen, setModalOpen] = useState(false);
    const [cameraError, setCameraError] = useState<string>("");
    const [cameraReady, setCameraReady] = useState(false);
    const [scanning, setScanning] = useState(false);

    const stopStream = () => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach((t) => t.stop());
            streamRef.current = null;
        }
        setCameraReady(false);
    };

    useEffect(() => {
        if (!modalOpen) {
            stopStream();
            setCameraError("");
            return;
        }

        let cancelled = false;
        setCameraError("");
        setCameraReady(false);

        if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
            setCameraError("เบราว์เซอร์นี้ไม่รองรับการเปิดกล้องโดยตรง กรุณาเลือกรูปจากไฟล์แทน");
            return;
        }

        navigator.mediaDevices
            .getUserMedia({
                video: {
                    facingMode: { ideal: "environment" },
                    width: { ideal: 1280 },
                    height: { ideal: 720 },
                },
                audio: false,
            })
            .then((stream) => {
                if (cancelled) {
                    stream.getTracks().forEach((t) => t.stop());
                    return;
                }
                streamRef.current = stream;
                if (videoRef.current) {
                    videoRef.current.srcObject = stream;
                    videoRef.current.onloadedmetadata = () => {
                        if (!cancelled) setCameraReady(true);
                    };
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setCameraError("ไม่พบกล้องเว็บแคม หรือไม่ได้รับอนุญาตให้เปิดกล้อง (สามารถเลือกรูปจากไฟล์แทนได้)");
                }
            });

        return () => {
            cancelled = true;
            stopStream();
        };
    }, [modalOpen]);

    const sendBase64ForOcr = async (imageBase64: string) => {
        setScanning(true);
        const tId = toast.loading("กำลังอ่านข้อมูลจากภาพบัตรประชาชน...");
        try {
            const res = await fetch("/api/ocr/thai-id", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ imageBase64 }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data?.draft) {
                throw new Error(data?.error || "ไม่สามารถอ่านข้อมูลจากภาพบัตรได้");
            }
            toast.success(data.message || "สแกนข้อมูลหน้าบัตรสำเร็จ!", { id: tId });
            setModalOpen(false);
            await onScanned(data.draft as SmartCardDraft);
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : "สแกนหน้าบัตรไม่สำเร็จ", { id: tId });
        } finally {
            setScanning(false);
        }
    };

    const handleCaptureFrame = async () => {
        const video = videoRef.current;
        if (!video || video.videoWidth === 0) return;

        const maxW = 1280;
        const scale = video.videoWidth > maxW ? maxW / video.videoWidth : 1;
        const w = Math.max(1, Math.round(video.videoWidth * scale));
        const h = Math.max(1, Math.round(video.videoHeight * scale));

        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        ctx.drawImage(video, 0, 0, w, h);
        const base64 = canvas.toDataURL("image/jpeg", 0.88);
        await sendBase64ForOcr(base64);
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        try {
            const imageBase64 = await compressCardImageToBase64(file);
            await sendBase64ForOcr(imageBase64);
        } catch (err: unknown) {
            toast.error(err instanceof Error ? err.message : "ไม่สามารถอ่านไฟล์รูปภาพได้");
        }
    };

    return (
        <>
            <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="hidden"
            />
            <button
                type="button"
                disabled={disabled || scanning}
                onClick={() => setModalOpen(true)}
                className={
                    className ||
                    "px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-bold transition-all shadow-sm flex items-center gap-1.5"
                }
                title="เปิดกล้องสแกนหน้าบัตรประชาชน หรือเลือกรูปบัตร (ใช้ได้ทั้ง PC และมือถือ)"
            >
                <i className={`fa-solid ${scanning ? "fa-spinner fa-spin" : "fa-camera"}`}></i>
                <span>{scanning ? "กำลังสแกน..." : label}</span>
            </button>

            {modalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4">
                    <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden">
                        {/* Header */}
                        <div className="bg-gradient-to-r from-sky-600 to-indigo-600 px-5 py-3.5 text-white flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <i className="fa-solid fa-id-card text-lg"></i>
                                <div>
                                    <h3 className="text-sm font-extrabold leading-tight">สแกนหน้าบัตรประชาชน (กล้อง / รูปภาพ)</h3>
                                    <p className="text-[11px] text-sky-100">วางบัตรให้อยู่ในกรอบ แล้วกดถ่ายภาพ (ไม่บันทึกภาพบัตรลงระบบ)</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setModalOpen(false)}
                                className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center"
                                aria-label="ปิด"
                            >
                                <i className="fa-solid fa-xmark"></i>
                            </button>
                        </div>

                        {/* Camera View */}
                        <div className="p-5 space-y-4">
                            <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-slate-900 border border-slate-200 flex items-center justify-center">
                                {cameraError ? (
                                    <div className="p-6 text-center text-slate-300 space-y-2">
                                        <i className="fa-solid fa-video-slash text-3xl text-amber-400"></i>
                                        <p className="text-xs font-semibold leading-relaxed">{cameraError}</p>
                                    </div>
                                ) : (
                                    <>
                                        <video
                                            ref={videoRef}
                                            autoPlay
                                            playsInline
                                            muted
                                            className="w-full h-full object-cover"
                                        />
                                        {/* ID Card Alignment Frame */}
                                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
                                            <div className="w-full max-w-[320px] aspect-[1.58/1] border-2 border-dashed border-emerald-400/90 rounded-xl shadow-[0_0_0_9999px_rgba(0,0,0,0.28)] flex items-end justify-center pb-1.5">
                                                <span className="px-2 py-0.5 rounded bg-slate-900/75 text-emerald-300 text-[10px] font-bold">
                                                    วางบัตรประชาชนให้ตรงกรอบ
                                                </span>
                                            </div>
                                        </div>
                                        {!cameraReady && (
                                            <div className="absolute inset-0 bg-slate-900/70 flex flex-col items-center justify-center gap-2 text-white text-xs">
                                                <span className="loading loading-spinner loading-md"></span>
                                                <span>กำลังเปิดกล้อง...</span>
                                            </div>
                                        )}
                                    </>
                                )}
                            </div>

                            <div className="flex flex-col sm:flex-row gap-2.5">
                                {!cameraError && (
                                    <button
                                        type="button"
                                        disabled={!cameraReady || scanning}
                                        onClick={handleCaptureFrame}
                                        className="flex-1 py-3 px-4 rounded-2xl bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-700 hover:to-indigo-700 disabled:opacity-50 text-white text-xs font-extrabold shadow-md flex items-center justify-center gap-2 transition-all active:scale-95"
                                    >
                                        <i className={`fa-solid ${scanning ? "fa-spinner fa-spin" : "fa-camera"}`}></i>
                                        <span>{scanning ? "กำลังสแกนบัตร..." : "ถ่ายภาพ & สแกนบัตร"}</span>
                                    </button>
                                )}
                                <button
                                    type="button"
                                    disabled={scanning}
                                    onClick={() => fileInputRef.current?.click()}
                                    className={`py-3 px-4 rounded-2xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${cameraError ? "flex-1" : ""}`}
                                >
                                    <i className="fa-solid fa-image"></i>
                                    <span>เลือกรูปจากไฟล์</span>
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
