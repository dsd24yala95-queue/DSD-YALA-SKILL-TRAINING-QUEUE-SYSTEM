"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useNotifications } from "@/context/NotificationContext";
import { motion, AnimatePresence } from "framer-motion";

// Shared AudioContext to prevent browser limit/memory leaks across repeated rings
let sharedAudioCtx: AudioContext | null = null;

function playDing() {
    try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx) return;
        if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
            sharedAudioCtx = new AudioCtx();
        }
        const ctx = sharedAudioCtx;
        if (ctx.state === "suspended") {
            ctx.resume().catch(() => {});
        }

        const o1 = ctx.createOscillator();
        const g1 = ctx.createGain();
        o1.connect(g1);
        g1.connect(ctx.destination);
        o1.type = "sine";
        o1.frequency.setValueAtTime(880, ctx.currentTime);
        o1.frequency.exponentialRampToValueAtTime(660, ctx.currentTime + 0.4);
        g1.gain.setValueAtTime(0.85, ctx.currentTime);
        g1.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.0);
        o1.start(ctx.currentTime);
        o1.stop(ctx.currentTime + 1.0);

        const o2 = ctx.createOscillator();
        const g2 = ctx.createGain();
        o2.connect(g2);
        g2.connect(ctx.destination);
        o2.type = "sine";
        o2.frequency.setValueAtTime(1100, ctx.currentTime + 0.3);
        o2.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.8);
        g2.gain.setValueAtTime(0.55, ctx.currentTime + 0.3);
        g2.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.1);
        o2.start(ctx.currentTime + 0.3);
        o2.stop(ctx.currentTime + 1.1);
    } catch {
        // Ignore audio errors when autoplay is blocked before interaction
    }
}

export default function QueueAlertModal() {
    const { activeCall, acknowledgeActiveCall } = useNotifications();
    const [acknowledging, setAcknowledging] = useState(false);
    const soundIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const prevCallRef = useRef<{ id: string; callCount: number } | null>(null);

    const stopSounds = useCallback(() => {
        if (soundIntervalRef.current) {
            clearInterval(soundIntervalRef.current);
            soundIntervalRef.current = null;
        }
    }, []);

    const startSounds = useCallback(() => {
        stopSounds();
        playDing();
        if (typeof navigator !== "undefined" && navigator.vibrate) {
            navigator.vibrate([300, 100, 300, 100, 300]);
        }
        soundIntervalRef.current = setInterval(() => {
            playDing();
            if (typeof navigator !== "undefined" && navigator.vibrate) {
                navigator.vibrate([300, 100, 300]);
            }
        }, 4500);
    }, [stopSounds]);

    useEffect(() => {
        if (!activeCall) {
            stopSounds();
            prevCallRef.current = null;
            return;
        }

        const prev = prevCallRef.current;
        const isNewCall = !prev || prev.id !== activeCall.id;
        const countIncreased = Boolean(prev && prev.id === activeCall.id && activeCall.callCount > prev.callCount);

        if (isNewCall || countIncreased) {
            startSounds();
            prevCallRef.current = { id: activeCall.id, callCount: activeCall.callCount };
        }
    }, [activeCall, startSounds, stopSounds]);

    useEffect(() => {
        return () => stopSounds();
    }, [stopSounds]);

    const handleAcknowledge = async () => {
        if (!activeCall || acknowledging) return;
        setAcknowledging(true);
        stopSounds();
        prevCallRef.current = null;
        try {
            await acknowledgeActiveCall();
        } finally {
            setAcknowledging(false);
        }
    };

    if (!activeCall) return null;

    const isRepeat = activeCall.callCount > 1;
    const prefix = activeCall.bookingType === "training" ? "A" : "T";
    const queueDisplay = activeCall.queueNumber
        ? `${prefix}-${String(activeCall.queueNumber).padStart(3, "0")}`
        : "---";

    return (
        <AnimatePresence>
            <motion.div
                key="queue-alert-overlay"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-[90] flex items-center justify-center overflow-hidden p-4"
                style={{
                    backdropFilter: "blur(20px)",
                    background: "rgba(0,0,0,0.84)",
                }}
            >
                {/* Animated red pulsing background rings */}
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    {[0, 0.6, 1.2].map((delay) => (
                        <motion.div
                            key={delay}
                            animate={{ scale: [1, 2.5], opacity: [0.14, 0] }}
                            transition={{ duration: 2, delay, repeat: Infinity, ease: "easeOut" }}
                            className="absolute w-64 h-64 rounded-full bg-red-500"
                        />
                    ))}
                </div>

                {/* Main Card */}
                <motion.div
                    initial={{ scale: 0.85, opacity: 0, y: 30 }}
                    animate={{ scale: [1, 1.02, 1], opacity: 1, y: 0 }}
                    transition={{
                        scale: { duration: 1.4, repeat: Infinity, repeatType: "reverse", ease: "easeInOut" },
                        opacity: { duration: 0.35 },
                        y: { duration: 0.35 },
                    }}
                    className="relative w-full max-w-[560px] flex flex-col items-center text-center px-6 py-9 sm:px-12 sm:py-12 rounded-[32px] border border-white/20 bg-white/10 shadow-[0_0_80px_rgba(239,68,68,0.3)]"
                >
                    {isRepeat && (
                        <div className="absolute top-4 right-4 bg-red-500 text-white text-xs font-extrabold px-3.5 py-1 rounded-full shadow-lg">
                            เรียกครั้งที่ {activeCall.callCount}
                        </div>
                    )}

                    <motion.div
                        animate={{ rotate: [-18, 18, -14, 14, -8, 8, 0] }}
                        transition={{ duration: 0.8, repeat: Infinity, repeatDelay: 1 }}
                        className="text-5xl sm:text-7xl mb-4 select-none"
                        style={{ filter: "drop-shadow(0 0 20px rgba(239,68,68,0.9))" }}
                    >
                        🔔
                    </motion.div>

                    <h1 className="font-extrabold text-white leading-tight mb-1.5 text-3xl sm:text-5xl">
                        ถึงคิวของท่านแล้ว
                    </h1>
                    <p className="text-white/75 mb-6 text-base sm:text-xl">
                        กรุณาติดต่อเจ้าหน้าที่ที่จุดให้บริการ
                    </p>

                    <div className="mb-6 px-8 py-4 rounded-2xl bg-black/35 border border-white/15">
                        <p
                            className="font-black text-white tracking-widest leading-none"
                            style={{
                                fontSize: "clamp(52px,14vw,108px)",
                                textShadow: "0 0 20px #ef4444, 0 0 40px #ef4444",
                            }}
                        >
                            {queueDisplay}
                        </p>
                    </div>

                    <p className="text-white/80 text-sm sm:text-base mb-4 px-4 font-semibold">
                        {activeCall.itemName}
                    </p>

                    <div className="mb-8 text-yellow-300 text-lg sm:text-2xl font-extrabold">
                        <i className="fa-solid fa-location-dot mr-2"></i>
                        กรุณาไปที่จุดให้บริการ
                    </div>

                    <motion.button
                        whileHover={{ scale: 1.04 }}
                        whileTap={{ scale: 0.97 }}
                        onClick={handleAcknowledge}
                        disabled={acknowledging}
                        className="flex items-center justify-center gap-3 rounded-2xl font-bold text-white bg-red-500 hover:bg-red-600 shadow-[0_20px_50px_rgba(239,68,68,0.45)] w-full max-w-[300px] h-16 sm:h-20 text-xl sm:text-2xl transition-colors disabled:opacity-70"
                    >
                        {acknowledging ? (
                            <span className="loading loading-spinner loading-sm"></span>
                        ) : (
                            <>
                                <i className="fa-solid fa-check"></i>
                                รับทราบ
                            </>
                        )}
                    </motion.button>
                </motion.div>
            </motion.div>
        </AnimatePresence>
    );
}
