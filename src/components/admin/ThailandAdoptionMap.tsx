"use client";

import React, { useState } from "react";

export interface ProvinceMapItem {
    name: string;
    region: string;
    x: number;
    y: number;
    status: "none" | "prototype" | "online" | "idle" | "offline";
    count: number;
    totalBookings: number;
    totalMembers: number;
    institutes: {
        id: string;
        name: string;
        siteUrl: string;
        health: string;
        lastHeartbeatAt: string;
    }[];
}

interface ThailandAdoptionMapProps {
    provinces: ProvinceMapItem[];
    selectedProvince: string | null;
    onSelectProvince: (province: string | null) => void;
}

const STATUS_STYLE: Record<
    ProvinceMapItem["status"],
    { fill: string; stroke: string; label: string; badgeClass: string; radius: number }
> = {
    prototype: {
        fill: "#F59E0B",
        stroke: "#78350F",
        label: "หน่วยงานต้นแบบ (สพร.24 ยะลา)",
        badgeClass: "bg-amber-100 text-amber-800 border-amber-300",
        radius: 8,
    },
    online: {
        fill: "#10B981",
        stroke: "#065F46",
        label: "ใช้งานจริง (ออนไลน์ ≤ 7 วัน)",
        badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-300",
        radius: 7,
    },
    idle: {
        fill: "#3B82F6",
        stroke: "#1E3A8A",
        label: "ติดตั้งแล้ว (8–30 วัน)",
        badgeClass: "bg-blue-100 text-blue-800 border-blue-300",
        radius: 6.5,
    },
    offline: {
        fill: "#FB923C",
        stroke: "#9A3412",
        label: "ไม่เคลื่อนไหว (> 30 วัน)",
        badgeClass: "bg-orange-100 text-orange-800 border-orange-300",
        radius: 6,
    },
    none: {
        fill: "#CBD5E1",
        stroke: "#94A3B8",
        label: "ยังไม่ติดตั้ง",
        badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
        radius: 4.5,
    },
};

export default function ThailandAdoptionMap({
    provinces,
    selectedProvince,
    onSelectProvince,
}: ThailandAdoptionMapProps) {
    const [hovered, setHovered] = useState<ProvinceMapItem | null>(null);

    return (
        <div className="relative flex flex-col items-center w-full">
            {/* Legend */}
            <div className="flex flex-wrap items-center justify-center gap-2.5 mb-3 text-xs">
                {(["prototype", "online", "idle", "offline", "none"] as const).map((key) => {
                    const st = STATUS_STYLE[key];
                    return (
                        <span
                            key={key}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-50 border border-slate-200 text-slate-700 font-medium"
                        >
                            <span
                                className="w-2.5 h-2.5 rounded-full inline-block shrink-0"
                                style={{ backgroundColor: st.fill, border: `1.5px solid ${st.stroke}` }}
                            />
                            {st.label}
                        </span>
                    );
                })}
            </div>

            {/* Interactive SVG Map Canvas */}
            <div className="relative w-full max-w-[420px] bg-gradient-to-b from-[#F8FAFC] to-[#EFF6FF] rounded-2xl border border-slate-200/80 p-3 shadow-inner">
                <svg
                    viewBox="0 0 440 760"
                    className="w-full h-auto select-none"
                    role="img"
                    aria-label="แผนที่ประเทศไทยแสดงสถานะการติดตั้ง DSD Skill Queue 77 จังหวัด"
                >
                    <defs>
                        <linearGradient id="thaiLandGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#FFFFFF" />
                            <stop offset="100%" stopColor="#E2E8F0" />
                        </linearGradient>
                        <filter id="nodeShadow" x="-40%" y="-40%" width="180%" height="180%">
                            <feDropShadow dx="0" dy="1" stdDeviation="1.5" floodOpacity="0.22" />
                        </filter>
                    </defs>

                    {/* Simplified Geographic Silhouette of Thailand */}
                    <path
                        d="M 148 38
                           C 168 42, 188 68, 204 102
                           C 214 128, 224 148, 245 148
                           C 272 142, 305 118, 336 126
                           C 365 136, 382 168, 386 205
                           C 392 246, 396 286, 376 306
                           C 348 322, 304 322, 282 342
                           C 278 366, 296 404, 288 438
                           C 272 448, 250 422, 228 416
                           C 208 408, 198 386, 180 384
                           C 164 388, 152 422, 150 462
                           C 148 492, 146 520, 158 548
                           C 172 574, 180 606, 184 636
                           C 202 648, 228 656, 248 682
                           C 254 702, 236 718, 212 716
                           C 188 712, 168 690, 148 682
                           C 126 672, 118 644, 108 624
                           C 94 632, 74 622, 74 602
                           C 76 576, 84 548, 86 516
                           C 92 484, 108 452, 114 416
                           C 118 386, 102 362, 92 332
                           C 82 296, 86 254, 78 214
                           C 66 176, 46 138, 48 96
                           C 52 68, 84 58, 108 52
                           C 124 46, 134 36, 148 38 Z"
                        fill="url(#thaiLandGrad)"
                        stroke="#94A3B8"
                        strokeWidth="2"
                        strokeLinejoin="round"
                    />

                    {/* Region Watermarks */}
                    <text x="58" y="64" className="fill-slate-400 text-[10px] font-bold">ภาคเหนือ</text>
                    <text x="315" y="114" className="fill-slate-400 text-[10px] font-bold">ภาคอีสาน</text>
                    <text x="242" y="390" className="fill-slate-400 text-[10px] font-bold">ตะวันออก</text>
                    <text x="48" y="346" className="fill-slate-400 text-[10px] font-bold">ตะวันตก</text>
                    <text x="206" y="556" className="fill-slate-400 text-[10px] font-bold">อ่าวไทย</text>
                    <text x="42" y="654" className="fill-slate-400 text-[10px] font-bold">ภาคใต้</text>

                    {/* 77 Province Nodes (render inactive first, active on top) */}
                    {[...provinces]
                        .sort((a, b) => (a.status === "none" ? -1 : 1) - (b.status === "none" ? -1 : 1))
                        .map((prov) => {
                            const st = STATUS_STYLE[prov.status];
                            const isSelected = selectedProvince === prov.name;
                            const isHovered = hovered?.name === prov.name;
                            const r = isSelected || isHovered ? st.radius + 2.5 : st.radius;

                            return (
                                <g
                                    key={prov.name}
                                    className="cursor-pointer transition-transform"
                                    onMouseEnter={() => setHovered(prov)}
                                    onMouseLeave={() => setHovered(null)}
                                    onClick={() =>
                                        onSelectProvince(selectedProvince === prov.name ? null : prov.name)
                                    }
                                >
                                    {/* Pulse ring for prototype or online provinces */}
                                    {(prov.status === "prototype" || prov.status === "online") && (
                                        <circle
                                            cx={prov.x}
                                            cy={prov.y}
                                            r={st.radius + 5}
                                            fill={st.fill}
                                            opacity="0.22"
                                        >
                                            <animate
                                                attributeName="r"
                                                values={`${st.radius + 2};${st.radius + 8};${st.radius + 2}`}
                                                dur="2.4s"
                                                repeatCount="indefinite"
                                            />
                                            <animate
                                                attributeName="opacity"
                                                values="0.32;0.05;0.32"
                                                dur="2.4s"
                                                repeatCount="indefinite"
                                            />
                                        </circle>
                                    )}

                                    {/* Selection ring */}
                                    {isSelected && (
                                        <circle
                                            cx={prov.x}
                                            cy={prov.y}
                                            r={r + 4}
                                            fill="none"
                                            stroke="#071B3A"
                                            strokeWidth="2"
                                            strokeDasharray="3 2"
                                        />
                                    )}

                                    <circle
                                        cx={prov.x}
                                        cy={prov.y}
                                        r={r}
                                        fill={st.fill}
                                        stroke={isSelected ? "#071B3A" : st.stroke}
                                        strokeWidth={isSelected ? 2.2 : 1.4}
                                        filter={prov.status !== "none" ? "url(#nodeShadow)" : undefined}
                                    />

                                    {/* Label for installed/prototype provinces */}
                                    {prov.status !== "none" && (
                                        <text
                                            x={prov.x + r + 4}
                                            y={prov.y + 3.5}
                                            className="fill-[#071B3A] text-[9.5px] font-bold pointer-events-none"
                                            style={{
                                                paintOrder: "stroke",
                                                stroke: "#FFFFFF",
                                                strokeWidth: "2.5px",
                                                strokeLinejoin: "round",
                                            }}
                                        >
                                            {prov.name}
                                        </text>
                                    )}
                                </g>
                            );
                        })}
                </svg>

                {/* Hover / Selected Floating Info Card */}
                {hovered && (
                    <div className="pointer-events-none absolute top-3 right-3 z-20 w-56 rounded-xl bg-[#071B3A]/95 text-white p-3 shadow-xl border border-[#F5C451]/40 text-xs">
                        <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-sm text-[#F5C451]">จ.{hovered.name}</span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-blue-100">
                                ภาค{hovered.region}
                            </span>
                        </div>
                        <p className="mt-1 text-[11px] text-blue-100/90">
                            {STATUS_STYLE[hovered.status].label}
                        </p>
                        {hovered.count > 0 ? (
                            <div className="mt-2 pt-2 border-t border-white/15 space-y-1 text-[11px]">
                                <div className="flex justify-between">
                                    <span className="text-blue-200">จำนวนหน่วยงาน:</span>
                                    <span className="font-bold text-white">{hovered.count} แห่ง</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-blue-200">จองคิวสะสม:</span>
                                    <span className="font-bold text-emerald-300">
                                        {hovered.totalBookings.toLocaleString()} คิว
                                    </span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-blue-200">สมาชิกรวม:</span>
                                    <span className="font-bold text-sky-300">
                                        {hovered.totalMembers.toLocaleString()} คน
                                    </span>
                                </div>
                                <p className="text-[10px] text-[#F5C451] pt-1">
                                    คลิกที่จุดเพื่อกรองตารางด้านล่าง
                                </p>
                            </div>
                        ) : (
                            <p className="mt-1.5 text-[10.5px] text-slate-300">
                                ยังไม่มีรายงานการติดตั้งในจังหวัดนี้
                            </p>
                        )}
                    </div>
                )}
            </div>

            <p className="mt-2 text-[11.5px] text-slate-500 text-center">
                คลิกที่จุดจังหวัดบนแผนที่เพื่อกรองดูข้อมูลเฉพาะจังหวัดนั้น (คลิกซ้ำเพื่อล้างตัวกรอง)
            </p>
        </div>
    );
}
