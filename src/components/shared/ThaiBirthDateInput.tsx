"use client";

import React, { useMemo } from "react";

const THAI_MONTHS = [
    "มกราคม",
    "กุมภาพันธ์",
    "มีนาคม",
    "เมษายน",
    "พฤษภาคม",
    "มิถุนายน",
    "กรกฎาคม",
    "สิงหาคม",
    "กันยายน",
    "ตุลาคม",
    "พฤศจิกายน",
    "ธันวาคม",
];

interface ThaiBirthDateInputProps {
    value: string;
    onChange: (isoDate: string) => void;
    variant?: "dark" | "light";
    required?: boolean;
}

function parseIsoDateParts(raw: string): { year: string; month: string; day: string } {
    if (!raw) return { year: "", month: "", day: "" };
    const clean = String(raw).trim().slice(0, 10);
    const match = clean.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (!match) return { year: "", month: "", day: "" };
    let y = parseInt(match[1], 10);
    if (y >= 2400) y -= 543;
    const m = parseInt(match[2], 10);
    const d = parseInt(match[3], 10);
    if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) {
        return { year: "", month: "", day: "" };
    }
    return {
        year: String(y),
        month: String(m).padStart(2, "0"),
        day: String(d).padStart(2, "0"),
    };
}

export default function ThaiBirthDateInput({
    value,
    onChange,
    variant = "light",
    required = false,
}: ThaiBirthDateInputProps) {
    const parsed = useMemo(() => parseIsoDateParts(value), [value]);

    const currentCeYear = new Date().getFullYear();
    const maxCeYear = currentCeYear - 12;
    const minCeYear = 1927; // พ.ศ. 2470

    const years = useMemo(() => {
        const list: number[] = [];
        for (let y = maxCeYear; y >= minCeYear; y--) {
            list.push(y);
        }
        return list;
    }, [maxCeYear]);

    const daysInMonth = useMemo(() => {
        const y = parsed.year ? parseInt(parsed.year, 10) : 2000;
        const m = parsed.month ? parseInt(parsed.month, 10) : 1;
        return new Date(y, m, 0).getDate();
    }, [parsed.year, parsed.month]);

    const handlePartChange = (part: "day" | "month" | "year", newVal: string) => {
        const next = { ...parsed, [part]: newVal };
        if (next.year && next.month && next.day) {
            const maxD = new Date(parseInt(next.year, 10), parseInt(next.month, 10), 0).getDate();
            const clampedDay = Math.min(parseInt(next.day, 10), maxD);
            onChange(`${next.year}-${next.month}-${String(clampedDay).padStart(2, "0")}`);
        } else if (!next.year && !next.month && !next.day) {
            onChange("");
        } else {
            // Keep partial selection using sensible defaults if user starts picking from any dropdown
            const y = next.year || String(maxCeYear - 10);
            const m = next.month || "01";
            const maxD = new Date(parseInt(y, 10), parseInt(m, 10), 0).getDate();
            const d = next.day ? String(Math.min(parseInt(next.day, 10), maxD)).padStart(2, "0") : "01";
            onChange(`${y}-${m}-${d}`);
        }
    };

    const selectCls =
        variant === "dark"
            ? "select w-full bg-white/5 border border-white/10 focus:border-[#2563EB]/70 focus:bg-slate-900 rounded-2xl text-xs sm:text-sm text-white focus:outline-none transition-all px-2.5"
            : "w-full px-2.5 py-2 border border-slate-200 rounded-xl bg-white text-slate-800 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400/30";

    const optionCls = variant === "dark" ? "bg-slate-900 text-white" : "";

    return (
        <div className="grid grid-cols-12 gap-2">
            <div className="col-span-3">
                <select
                    aria-label="วันเกิด"
                    required={required}
                    value={parsed.day}
                    onChange={(e) => handlePartChange("day", e.target.value)}
                    className={selectCls}
                >
                    <option value="" className={optionCls}>วัน</option>
                    {Array.from({ length: daysInMonth }, (_, i) => {
                        const d = String(i + 1).padStart(2, "0");
                        return (
                            <option key={d} value={d} className={optionCls}>
                                {i + 1}
                            </option>
                        );
                    })}
                </select>
            </div>

            <div className="col-span-5">
                <select
                    aria-label="เดือนเกิด"
                    required={required}
                    value={parsed.month}
                    onChange={(e) => handlePartChange("month", e.target.value)}
                    className={selectCls}
                >
                    <option value="" className={optionCls}>เดือน</option>
                    {THAI_MONTHS.map((name, idx) => {
                        const m = String(idx + 1).padStart(2, "0");
                        return (
                            <option key={m} value={m} className={optionCls}>
                                {name}
                            </option>
                        );
                    })}
                </select>
            </div>

            <div className="col-span-4">
                <select
                    aria-label="ปี พ.ศ. เกิด"
                    required={required}
                    value={parsed.year}
                    onChange={(e) => handlePartChange("year", e.target.value)}
                    className={selectCls}
                >
                    <option value="" className={optionCls}>ปี พ.ศ.</option>
                    {years.map((ce) => (
                        <option key={ce} value={String(ce)} className={optionCls}>
                            {ce + 543} ({ce})
                        </option>
                    ))}
                </select>
            </div>
        </div>
    );
}
