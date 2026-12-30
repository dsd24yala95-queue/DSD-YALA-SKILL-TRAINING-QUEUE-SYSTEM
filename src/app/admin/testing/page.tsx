"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import MapLocationPickerModal from "@/components/MapLocationPickerModal";
import ApplicantListModal from "@/components/admin/ApplicantListModal";
import TestingPaymentConfigModal from "@/components/admin/TestingPaymentConfigModal";
import { formatDateRangeTh } from "@/lib/dateFormatter";

interface MasterBranch {
    id: string;
    branchName: string;
    levels: string;
    maxQueue: number;
    currentQueue?: number;
    Date: string;
    DateEnd: string;
    LocationName?: string;
    LocationGPS?: string;
    status: "active" | "inactive";
}

const emptyBranch: Omit<MasterBranch, "id"> = {
    branchName: "",
    levels: "1,2,3",
    maxQueue: 20,
    Date: "",
    DateEnd: "",
    LocationName: "สถาบันพัฒนาฝีมือแรงงาน 24 ยะลา",
    LocationGPS: "https://maps.app.goo.gl/brFvnbXxdL2M5cdk9",
    status: "active",
};

export default function AdminTestingPage() {
    const [branches, setBranches] = useState<MasterBranch[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("all");

    const [modalOpen, setModalOpen] = useState(false);
    const [paymentConfigOpen, setPaymentConfigOpen] = useState(false);
    const [mapPickerOpen, setMapPickerOpen] = useState(false);
    const [editTarget, setEditTarget] = useState<MasterBranch | null>(null);
    const [form, setForm] = useState<any>({ ...emptyBranch });
    const [saving, setSaving] = useState(false);
    const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
    const [applicantModalTarget, setApplicantModalTarget] = useState<{
        id: string;
        name: string;
        fromDate?: string;
        toDate?: string;
        locationName?: string;
        levels?: string;
    } | null>(null);

    const loadBranches = useCallback(async () => {
        setLoading(true);
        try {
            const res = await fetch("/api/master/branches");
            if (!res.ok) throw new Error("Failed to load branches");
            const data = await res.json();
            setBranches(data);
        } catch {
            toast.error("ไม่สามารถโหลดข้อมูลสาขาทดสอบได้");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadBranches();
    }, [loadBranches]);

    const openAdd = () => {
        setEditTarget(null);
        setForm({ ...emptyBranch });
        setModalOpen(true);
    };

    const openEdit = (branch: MasterBranch) => {
        setEditTarget(branch);
        setForm({ ...branch });
        setModalOpen(true);
    };

    const handleSave = async () => {
        if (!form.branchName?.trim()) {
            toast.error("กรุณากรอกชื่อสาขาทดสอบมาตรฐาน");
            return;
        }

        setSaving(true);
        try {
            const method = editTarget ? "PUT" : "POST";
            const payload = editTarget ? { ...form, id: editTarget.id } : form;

            const res = await fetch("/api/master/branches", {
                method,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });

            if (!res.ok) throw new Error("Failed to save branch");

            toast.success(editTarget ? "บันทึกการแก้ไขสาขาทดสอบแล้ว" : "เพิ่มสาขาทดสอบใหม่เรียบร้อย");
            setModalOpen(false);
            loadBranches();
        } catch {
            toast.error("เกิดข้อผิดพลาดในการบันทึกข้อมูล");
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id: string) => {
        try {
            const res = await fetch(`/api/master/branches?id=${id}`, { method: "DELETE" });
            if (!res.ok) throw new Error("Failed to delete");
            toast.success("ลบสาขาทดสอบเรียบร้อยแล้ว");
            setDeleteConfirm(null);
            loadBranches();
        } catch {
            toast.error("เกิดข้อผิดพลาดในการลบสาขาทดสอบ");
        }
    };

    const handleUseCurrentGPS = () => {
        if (!navigator.geolocation) {
            toast.error("อุปกรณ์นี้ไม่รองรับ GPS");
            return;
        }
        toast.loading("กำลังดึงพิกัด GPS...", { id: "gps-quick" });
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                const coords = `${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}`;
                setForm((p: any) => ({ ...p, LocationGPS: coords }));
                toast.success(`ดึงพิกัด GPS สำเร็จ: ${coords}`, { id: "gps-quick" });
            },
            (err) => {
                console.error(err);
                toast.error("ไม่สามารถดึงตำแหน่ง GPS ได้ กรุณาเปิด Location", { id: "gps-quick" });
            },
            { enableHighAccuracy: true }
        );
    };

    const formatDateRange = (startDate?: string, endDate?: string) => {
        return formatDateRangeTh(startDate, endDate);
    };

    const filteredBranches = branches.filter((b) => {
        const matchSearch =
            b.branchName.toLowerCase().includes(search.toLowerCase()) ||
            (b.LocationName || "").toLowerCase().includes(search.toLowerCase());
        const matchStatus = statusFilter === "all" || b.status === statusFilter;
        return matchSearch && matchStatus;
    });

    const activeCount = branches.filter((b) => b.status === "active").length;
    const totalMaxQueue = branches.reduce((acc, b) => acc + (b.maxQueue || 0), 0);

    return (
        <div className="p-4 sm:p-6 bg-[#f8fafc] min-h-screen font-sans">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-8 gap-4">
                <div>
                    <h1 className="text-xl sm:text-2xl font-black text-slate-800 tracking-tight flex items-center gap-3">
                        <i className="fa-solid fa-clipboard-check text-indigo-600"></i>
                        การทดสอบมาตรฐาน (Standard Testing Management)
                    </h1>
                    <p className="text-xs text-slate-400 mt-1">
                        จัดการข้อมูลสาขาทดสอบมาตรฐานฝีมือแรงงานแห่งชาติ สพร.24 ยะลา
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <Link
                        href="/admin/import-json?tab=master&type=test"
                        className="flex items-center justify-center gap-2 px-4 py-2.5 bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-2xl text-xs sm:text-sm font-bold shadow-xs transition-all active:scale-95"
                    >
                        <i className="fa-solid fa-file-import"></i> นำเข้า JSON
                    </Link>
                    <button
                        onClick={() => setPaymentConfigOpen(true)}
                        className="flex items-center justify-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs sm:text-sm font-bold shadow-md shadow-emerald-500/20 transition-all active:scale-95"
                    >
                        <i className="fa-solid fa-money-check-dollar"></i> ตั้งค่าการชำระเงินทดสอบ
                    </button>
                    <button
                        onClick={openAdd}
                        className="flex items-center justify-center gap-2 px-5 py-2.5 bg-gradient-to-r from-[#6366F1] to-[#4F46E5] hover:from-[#4F46E5] hover:to-[#4338CA] text-white rounded-2xl text-xs sm:text-sm font-bold shadow-md shadow-indigo-500/20 transition-all active:scale-95"
                    >
                        <i className="fa-solid fa-plus"></i> เพิ่มสาขาทดสอบใหม่
                    </button>
                </div>
            </div>

            {/* Summary Counters */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
                {[
                    { label: "สาขาทดสอบทั้งหมด", value: branches.length, icon: "fa-clipboard-check", color: "from-blue-500 to-indigo-600" },
                    { label: "เปิดรับสมัครอยู่", value: activeCount, icon: "fa-circle-check", color: "from-emerald-500 to-teal-600" },
                    { label: "คิวสูงสุดรวมต่อวัน", value: `${totalMaxQueue} คิว/วัน`, icon: "fa-users", color: "from-indigo-500 to-purple-600" },
                ].map((c, i) => (
                    <div key={i} className="bg-white rounded-2xl border border-slate-100 p-4 shadow-sm flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${c.color} flex items-center justify-center shadow-sm text-white text-sm shrink-0`}>
                            <i className={`fa-solid ${c.icon}`}></i>
                        </div>
                        <div>
                            <p className="text-xl sm:text-2xl font-black text-slate-800">{c.value}</p>
                            <p className="text-[10px] sm:text-[11px] font-semibold text-slate-400 leading-tight">{c.label}</p>
                        </div>
                    </div>
                ))}
            </div>

            {/* Controls Bar */}
            <div className="bg-white rounded-2xl border border-slate-100 p-4 shadow-sm mb-6 flex flex-col md:flex-row gap-3 items-center justify-between">
                <div className="relative w-full md:w-80">
                    <i className="fa-solid fa-magnifying-glass absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 text-xs"></i>
                    <input
                        type="text"
                        placeholder="ค้นหาชื่อสาขาทดสอบ, สถานที่สอบ..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="w-full pl-9 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-400/30"
                    />
                </div>

                <div className="flex items-center gap-2 w-full md:w-auto overflow-x-auto pb-1 md:pb-0">
                    <span className="text-xs font-bold text-slate-500 shrink-0">สถานะ:</span>
                    {[
                        { id: "all", label: "ทั้งหมด" },
                        { id: "active", label: "🟢 เปิดรับสมัคร" },
                        { id: "inactive", label: "🔴 ปิดรับสมัคร" },
                    ].map((s) => (
                        <button
                            key={s.id}
                            onClick={() => setStatusFilter(s.id)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                                statusFilter === s.id
                                    ? "bg-indigo-600 text-white shadow-sm"
                                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                            }`}
                        >
                            {s.label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Branches Card Grid */}
            {loading ? (
                <div className="py-24 flex flex-col items-center gap-3">
                    <span className="loading loading-spinner loading-lg text-indigo-600"></span>
                    <p className="text-xs text-slate-400 font-medium">กำลังโหลดข้อมูลสาขาทดสอบ...</p>
                </div>
            ) : filteredBranches.length === 0 ? (
                <div className="bg-white rounded-3xl border border-slate-100 py-16 text-center text-slate-400 p-4">
                    <i className="fa-solid fa-clipboard-check text-4xl mb-3 block opacity-30"></i>
                    <p className="text-sm font-semibold mb-3">ยังไม่มีข้อมูลสาขาทดสอบมาตรฐานตามเงื่อนไข</p>
                    <button onClick={openAdd} className="px-5 py-2.5 bg-indigo-600 text-white rounded-xl text-xs font-bold shadow-sm">
                        + เพิ่มสาขาทดสอบแรก
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    <AnimatePresence>
                        {filteredBranches.map((b, i) => {
                            const max = b.maxQueue || 20;
                            const current = b.currentQueue || 0;
                            const percent = max > 0 ? Math.min(100, Math.round((current / max) * 100)) : 0;

                            return (
                                <motion.div
                                    key={b.id}
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ delay: i * 0.04 }}
                                    onClick={() => setApplicantModalTarget({
                                        id: b.id,
                                        name: b.branchName,
                                        fromDate: b.Date,
                                        toDate: b.DateEnd,
                                        locationName: b.LocationName,
                                        levels: b.levels,
                                    })}
                                    className="bg-white rounded-2xl border border-slate-100 shadow-sm p-5 hover:shadow-md hover:border-indigo-200 hover:-translate-y-0.5 transition-all group flex flex-col justify-between cursor-pointer"
                                >
                                    <div>
                                        <div className="flex items-start justify-between mb-3">
                                            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-sm text-white text-sm">
                                                <i className="fa-solid fa-tools"></i>
                                            </div>
                                            <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border ${b.status === "active" ? "bg-emerald-500/10 text-emerald-600 border-emerald-400/20" : "bg-slate-100 text-slate-400 border-slate-200"}`}>
                                                {b.status === "active" ? "เปิดรับสมัคร" : "ปิดรับสมัคร"}
                                            </span>
                                        </div>

                                        <h3 className="font-bold text-slate-800 text-sm sm:text-base leading-snug mb-2">{b.branchName}</h3>

                                        <div className="space-y-2 mt-3">
                                            {/* Thai Date Range */}
                                            <p className="text-xs font-semibold text-slate-600 flex items-center gap-2 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-100">
                                                <i className="fa-regular fa-calendar-days text-indigo-500 shrink-0"></i>
                                                <span>{formatDateRangeTh(b.Date, b.DateEnd)}</span>
                                            </p>

                                            <p className="text-[11px] text-slate-500 flex items-center gap-2">
                                                <i className="fa-solid fa-layer-group w-4 text-blue-400"></i>
                                                <span>ระดับทักษะ {b.levels}</span>
                                            </p>

                                            {b.LocationName && (
                                                <p className="text-[11px] text-slate-500 truncate flex items-center gap-2">
                                                    <i className="fa-solid fa-location-dot w-4 text-rose-400"></i>
                                                    <span className="truncate">{b.LocationName}</span>
                                                </p>
                                            )}

                                            {/* GPS Map Button */}
                                            <div>
                                                <a
                                                    href={
                                                        b.LocationGPS?.startsWith("http")
                                                            ? b.LocationGPS
                                                            : b.LocationGPS
                                                                ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(b.LocationGPS)}`
                                                                : "https://maps.app.goo.gl/brFvnbXxdL2M5cdk9"
                                                    }
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    onClick={(e) => e.stopPropagation()}
                                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200/60 text-[11px] font-bold transition-all"
                                                >
                                                    <i className="fa-solid fa-map-location-dot text-indigo-500"></i>
                                                    <span>📍 เปิดแผนที่ (GPS)</span>
                                                    <i className="fa-solid fa-arrow-up-right-from-square text-[9px] opacity-70"></i>
                                                </a>
                                            </div>

                                            {/* Dynamic Capacity Progress Bar (Green -> Orange -> Red) */}
                                            <div className="bg-slate-50 rounded-xl p-2.5 border border-slate-100 mt-2">
                                                <div className="flex justify-between text-[11px] font-bold mb-1">
                                                    <span className="text-slate-500">ผู้สมัครทดสอบ:</span>
                                                    <span className={
                                                        percent >= 100
                                                            ? "text-rose-600 font-extrabold"
                                                            : percent >= 70
                                                                ? "text-amber-600 font-extrabold"
                                                                : "text-emerald-600 font-extrabold"
                                                    }>
                                                        {current} / {max} คน ({percent}%)
                                                    </span>
                                                </div>
                                                <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                                                    <div
                                                        className={`h-full rounded-full transition-all duration-500 ${
                                                            percent >= 100
                                                                ? "bg-gradient-to-r from-red-500 to-rose-600"
                                                                : percent >= 70
                                                                    ? "bg-gradient-to-r from-amber-500 to-orange-500"
                                                                    : "bg-gradient-to-r from-emerald-500 to-teal-400"
                                                        }`}
                                                        style={{ width: `${Math.max(5, percent)}%` }}
                                                    ></div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap gap-2 mt-4 pt-3 border-t border-slate-50" onClick={(e) => e.stopPropagation()}>
                                    <button
                                        type="button"
                                        onClick={() => setApplicantModalTarget({
                                        id: b.id,
                                        name: b.branchName,
                                        fromDate: b.Date,
                                        toDate: b.DateEnd,
                                        locationName: b.LocationName,
                                        levels: b.levels,
                                    })}
                                        className="py-2 px-3 rounded-xl bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-xs font-bold transition-all flex items-center gap-1.5 border border-indigo-200/60 shadow-sm"
                                        title="ดูรายชื่อผู้สมัครและพิมพ์ใบเซ็นชื่อ"
                                    >
                                        <i className="fa-solid fa-users text-indigo-600"></i>
                                        <span>รายชื่อ</span>
                                    </button>
                                    <Link
                                        href={`/admin/walkin?type=test&itemId=${encodeURIComponent(b.id)}`}
                                        className="py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm"
                                        title="สมัครเพิ่มในสาขานี้"
                                    >
                                        <i className="fa-solid fa-user-plus"></i>
                                        <span>สมัครเพิ่ม</span>
                                    </Link>
                                    <button onClick={() => openEdit(b)} className="flex-1 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition-all">
                                        <i className="fa-solid fa-pen mr-1"></i> แก้ไข
                                    </button>
                                    {deleteConfirm === b.id ? (
                                        <div className="flex gap-1.5">
                                            <button onClick={() => handleDelete(b.id)} className="py-2 px-3 rounded-xl bg-red-600 text-white text-xs font-bold shadow-sm">ยืนยัน</button>
                                            <button onClick={() => setDeleteConfirm(null)} className="py-2 px-3 rounded-xl border border-slate-200 text-xs font-bold text-slate-500">ยกเลิก</button>
                                        </div>
                                    ) : (
                                        <button onClick={() => setDeleteConfirm(b.id)} className="py-2 px-3 rounded-xl border border-red-100 text-xs font-bold text-red-400 hover:bg-red-50 transition-all">
                                            <i className="fa-solid fa-trash"></i>
                                        </button>
                                    )}
                                    </div>
                                </motion.div>
                            );
                        })}
                    </AnimatePresence>
                </div>
            )}

            {/* Add / Edit Branch Modal */}
            <AnimatePresence>
                {modalOpen && (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm overflow-y-auto">
                        <motion.div initial={{ scale: 0.95, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.95, y: 20 }} className="bg-white rounded-3xl shadow-2xl w-full max-w-lg p-6 sm:p-7 max-h-[90vh] overflow-y-auto my-8">
                            <div className="flex items-center justify-between mb-5 pb-3 border-b border-slate-100">
                                <h2 className="text-base sm:text-lg font-black text-slate-800 flex items-center gap-2">
                                    <i className="fa-solid fa-clipboard-check text-indigo-600"></i>
                                    {editTarget ? "✏️ แก้ไขสาขาทดสอบ" : "➕ เพิ่มสาขาทดสอบใหม่"}
                                </h2>
                                <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600 p-1">
                                    <i className="fa-solid fa-xmark text-lg"></i>
                                </button>
                            </div>

                            <div className="space-y-3.5 text-xs">
                                <div>
                                    <label className="font-bold text-slate-600 block mb-1">ชื่อสาขาทดสอบมาตรฐาน <span className="text-rose-500">*</span></label>
                                    <input
                                        type="text"
                                        placeholder="เช่น ช่างไฟฟ้าภายในอาคาร"
                                        value={form.branchName || ""}
                                        onChange={(e) => setForm({ ...form, branchName: e.target.value })}
                                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-400/30 text-sm"
                                    />
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="font-bold text-slate-600 block mb-1">ระดับทักษะ (เช่น 1, 2, 3)</label>
                                        <input
                                            type="text"
                                            placeholder="1, 2"
                                            value={form.levels || "1,2,3"}
                                            onChange={(e) => setForm({ ...form, levels: e.target.value })}
                                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-400/30"
                                        />
                                    </div>
                                    <div>
                                        <label className="font-bold text-slate-600 block mb-1">จำนวนคิวสูงสุดต่อวัน</label>
                                        <input
                                            type="number"
                                            min={1}
                                            value={form.maxQueue || 20}
                                            onChange={(e) => setForm({ ...form, maxQueue: Number(e.target.value) })}
                                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-400/30"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="font-bold text-slate-600 block mb-1">
                                            <i className="fa-regular fa-calendar-check text-indigo-500 mr-1"></i>
                                            วันที่เริ่มทดสอบ
                                        </label>
                                        <input
                                            type="date"
                                            value={form.Date || ""}
                                            onChange={(e) => setForm({ ...form, Date: e.target.value })}
                                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-400/30 font-sans"
                                        />
                                    </div>
                                    <div>
                                        <label className="font-bold text-slate-600 block mb-1">
                                            <i className="fa-regular fa-calendar-xmark text-indigo-500 mr-1"></i>
                                            วันที่สิ้นสุดทดสอบ
                                        </label>
                                        <input
                                            type="date"
                                            value={form.DateEnd || ""}
                                            onChange={(e) => setForm({ ...form, DateEnd: e.target.value })}
                                            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-400/30 font-sans"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="font-bold text-slate-600 block mb-1">สถานที่สอบ</label>
                                    <input
                                        type="text"
                                        placeholder="เช่น ศูนย์ทดสอบมาตรฐาน สพร.24 ยะลา"
                                        value={form.LocationName || ""}
                                        onChange={(e) => setForm({ ...form, LocationName: e.target.value })}
                                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-400/30"
                                    />
                                </div>

                                {/* Location GPS Picker Field */}
                                <div>
                                    <label className="font-bold text-slate-600 block mb-1">
                                        <i className="fa-solid fa-location-crosshairs mr-1 text-indigo-500"></i>
                                        พิกัดแผนที่ (Lat, Long)
                                    </label>

                                    <div className="flex gap-2 mb-1.5">
                                        <input
                                            type="text"
                                            placeholder="เช่น https://maps.app.goo.gl/brFvnbXxdL2M5cdk9 หรือ 6.541094, 101.280388"
                                            value={form.LocationGPS || ""}
                                            onChange={(e) => setForm({ ...form, LocationGPS: e.target.value })}
                                            className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-400/30 font-mono text-xs"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setMapPickerOpen(true)}
                                            className="px-3.5 py-2.5 bg-gradient-to-r from-[#6366F1] to-[#4F46E5] hover:from-[#4F46E5] text-white rounded-xl text-xs font-bold shadow-sm flex items-center gap-1.5 shrink-0 active:scale-95"
                                        >
                                            <i className="fa-solid fa-map-location-dot"></i>
                                            <span>ปักหมุดแผนที่</span>
                                        </button>
                                    </div>

                                    <div className="flex flex-wrap gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => setForm({ ...form, LocationGPS: "https://maps.app.goo.gl/brFvnbXxdL2M5cdk9" })}
                                            className="px-2.5 py-1 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded-lg text-[10px] font-bold border border-indigo-200/60 transition-all flex items-center gap-1"
                                        >
                                            <i className="fa-solid fa-building text-indigo-500"></i>
                                            📍 สพร.24 ยะลา
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleUseCurrentGPS}
                                            className="px-2.5 py-1 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 rounded-lg text-[10px] font-bold border border-emerald-200/60 transition-all flex items-center gap-1"
                                        >
                                            <i className="fa-solid fa-location-crosshairs text-emerald-600"></i>
                                            🎯 พิกัด GPS ปัจจุบัน
                                        </button>
                                    </div>
                                </div>

                                <div>
                                    <label className="font-bold text-slate-600 block mb-1">สถานะเปิดรับสมัคร</label>
                                    <select
                                        value={form.status || "active"}
                                        onChange={(e) => setForm({ ...form, status: e.target.value })}
                                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-400/30"
                                    >
                                        <option value="active">🟢 เปิดรับสมัคร</option>
                                        <option value="inactive">🔴 ปิดรับสมัคร</option>
                                    </select>
                                </div>
                            </div>

                            <div className="flex gap-3 mt-6 pt-4 border-t border-slate-100">
                                <button onClick={() => setModalOpen(false)} className="flex-1 py-2.5 rounded-2xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition-all">
                                    ยกเลิก
                                </button>
                                <button onClick={handleSave} disabled={saving} className="flex-1 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-all disabled:opacity-50 shadow-md shadow-indigo-500/20 active:scale-95">
                                    {saving ? "กำลังบันทึก..." : "💾 บันทึกข้อมูลสาขาทดสอบ"}
                                </button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Interactive Map Picker Modal */}
            <MapLocationPickerModal
                isOpen={mapPickerOpen}
                initialCoords={form.LocationGPS}
                onClose={() => setMapPickerOpen(false)}
                onSelectCoords={(coords) => setForm((prev: any) => ({ ...prev, LocationGPS: coords }))}
            />

            {/* Applicant List Modal */}
            <ApplicantListModal
                isOpen={!!applicantModalTarget}
                onClose={() => setApplicantModalTarget(null)}
                itemId={applicantModalTarget?.id || ""}
                itemName={applicantModalTarget?.name || ""}
                itemType="test"
                fromDate={applicantModalTarget?.fromDate}
                toDate={applicantModalTarget?.toDate}
                locationName={applicantModalTarget?.locationName}
                levels={applicantModalTarget?.levels}
            />

            {/* Payment Config Modal */}
            <TestingPaymentConfigModal
                isOpen={paymentConfigOpen}
                onClose={() => setPaymentConfigOpen(false)}
            />
        </div>
    );
}
