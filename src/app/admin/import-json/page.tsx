"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import {
    detectJsonImportKind,
    extractRawItems,
    ImportDuplicateMode,
    JsonImportKind,
} from "@/lib/dsd-json-import";

interface CourseOption {
    id: string;
    courseName: string;
    currentQueue?: number;
    maxSeats?: number;
    status?: string;
}

interface BranchOption {
    id: string;
    branchName: string;
    levels?: string;
    maxQueue?: number;
    status?: string;
}

interface MasterPreviewRow {
    index: number;
    type: "training" | "test";
    name: string;
    dateStart: string;
    dateEnd: string;
    durationDays: number;
    levels: string;
    maxSeats: number;
    locationName: string;
    action: "new" | "duplicate_skip" | "duplicate_update" | "invalid";
    reason?: string;
    error?: string;
}

interface MasterSummary {
    total: number;
    created: number;
    updated: number;
    skipped: number;
    invalid: number;
    failed: number;
}

interface ApplicantPreviewRow {
    index: number;
    fullName: string;
    phoneNumber: string | null;
    idCard: string | null;
    hasProfileImage: boolean;
    hasSignImage: boolean;
    userAction: "new" | "duplicate_skip" | "duplicate_update" | "invalid";
    bookingAction: "create" | "skipped_duplicate" | "none";
    queueNumber?: number;
    reason?: string;
    error?: string;
}

interface ApplicantSummary {
    total: number;
    usersCreated: number;
    usersUpdated: number;
    usersSkipped: number;
    bookingsCreated: number;
    bookingsSkipped: number;
    invalid: number;
    failed: number;
}

const MAX_RECOMMENDED_BYTES = 4 * 1024 * 1024; // 4 MB warning threshold
const APPLICANT_BATCH_SIZE = 20;

function stripImagesForPreview(
    items: Record<string, unknown>[]
): Record<string, unknown>[] {
    return items.map((item) => {
        const clone: Record<string, unknown> = { ...item };
        if (typeof clone.profileImage === "string" && clone.profileImage.length > 0) {
            clone.profileImage = "x";
        }
        if (typeof clone.sign_img === "string" && clone.sign_img.length > 0) {
            clone.sign_img = "x";
        }
        return clone;
    });
}

function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function maskCitizenId(id: string | null): string {
    if (!id) return "—";
    if (id.length !== 13) return id;
    return `${id[0]}-${id.slice(1, 5)}-${id.slice(5, 10)}-XX-${id[12]}`;
}

export default function AdminImportJsonPage() {
    const searchParams = useSearchParams();
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [activeTab, setActiveTab] = useState<"applicants" | "master">("applicants");
    const [courses, setCourses] = useState<CourseOption[]>([]);
    const [branches, setBranches] = useState<BranchOption[]>([]);
    const [loadingMaster, setLoadingMaster] = useState(true);

    // File state
    const [fileName, setFileName] = useState("");
    const [fileSize, setFileSize] = useState(0);
    const [detectedKind, setDetectedKind] = useState<JsonImportKind>("unknown");
    const [rawItems, setRawItems] = useState<Record<string, unknown>[]>([]);
    const [isDragging, setIsDragging] = useState(false);

    // Applicants tab options
    const [bookingType, setBookingType] = useState<"training" | "test">("training");
    const [selectedItemId, setSelectedItemId] = useState("");
    const [applicantDupMode, setApplicantDupMode] =
        useState<ImportDuplicateMode>("skip");
    const [initialStatus, setInitialStatus] = useState<
        "confirmed" | "pending" | "approved" | "checked_in"
    >("confirmed");

    // Master tab options
    const [masterFilterType, setMasterFilterType] = useState<
        "all" | "training" | "test"
    >("all");
    const [masterDupMode, setMasterDupMode] = useState<ImportDuplicateMode>("skip");
    const [defaultMaxSeats, setDefaultMaxSeats] = useState(20);
    const [defaultLocation, setDefaultLocation] = useState("");

    // Preview & import execution state
    const [previewing, setPreviewing] = useState(false);
    const [importing, setImporting] = useState(false);
    const [progress, setProgress] = useState<{ done: number; total: number } | null>(
        null
    );
    const [importCompleted, setImportCompleted] = useState(false);

    const [masterRows, setMasterRows] = useState<MasterPreviewRow[]>([]);
    const [masterSummary, setMasterSummary] = useState<MasterSummary | null>(null);

    const [applicantRows, setApplicantRows] = useState<ApplicantPreviewRow[]>([]);
    const [applicantSummary, setApplicantSummary] = useState<ApplicantSummary | null>(
        null
    );

    const resetPreview = useCallback(() => {
        setMasterRows([]);
        setMasterSummary(null);
        setApplicantRows([]);
        setApplicantSummary(null);
        setImportCompleted(false);
        setProgress(null);
    }, []);

    // Sync query params (?tab=master|applicants&type=training|test&itemId=...)
    useEffect(() => {
        const tabParam = searchParams.get("tab");
        if (tabParam === "master" || tabParam === "applicants") {
            setActiveTab(tabParam);
        }
        const typeParam = searchParams.get("type");
        if (typeParam === "training" || typeParam === "test") {
            setBookingType(typeParam);
            setMasterFilterType(typeParam);
            setInitialStatus(typeParam === "training" ? "confirmed" : "approved");
        }
        const itemIdParam = searchParams.get("itemId");
        if (itemIdParam) {
            setSelectedItemId(itemIdParam);
        }
    }, [searchParams]);

    const loadMasterLists = useCallback(async () => {
        setLoadingMaster(true);
        try {
            const [cRes, bRes] = await Promise.all([
                fetch("/api/master/courses"),
                fetch("/api/master/branches"),
            ]);
            if (cRes.ok) {
                const cData = await cRes.json();
                setCourses(Array.isArray(cData) ? cData : []);
            }
            if (bRes.ok) {
                const bData = await bRes.json();
                setBranches(Array.isArray(bData) ? bData : []);
            }
        } catch {
            toast.error("ไม่สามารถโหลดรายชื่อหลักสูตร/สาขาได้");
        } finally {
            setLoadingMaster(false);
        }
    }, []);

    useEffect(() => {
        loadMasterLists();
    }, [loadMasterLists]);

    // Update default initial status when switching bookingType
    const handleBookingTypeChange = (nextType: "training" | "test") => {
        setBookingType(nextType);
        setSelectedItemId("");
        setInitialStatus(nextType === "training" ? "confirmed" : "approved");
        resetPreview();
    };

    const handleTabChange = (nextTab: "applicants" | "master") => {
        setActiveTab(nextTab);
        resetPreview();
    };

    const handleFileParsed = async (file: File) => {
        if (!file.name.toLowerCase().endsWith(".json")) {
            toast.error("กรุณาเลือกไฟล์นามสกุล .json เท่านั้น");
            return;
        }

        try {
            const text = await file.text();
            const parsed = JSON.parse(text);
            const kind = detectJsonImportKind(parsed);
            const items = extractRawItems(parsed);

            if (items.length === 0) {
                toast.error("ไฟล์ JSON ไม่มีรายการข้อมูลที่รองรับ");
                return;
            }

            setFileName(file.name);
            setFileSize(file.size);
            setDetectedKind(kind);
            setRawItems(items);
            resetPreview();

            if (file.size > MAX_RECOMMENDED_BYTES) {
                toast.warning(
                    `ไฟล์มีขนาด ${formatBytes(file.size)} (เกิน 4 MB) ระบบจะแบ่งส่งทีละ ${APPLICANT_BATCH_SIZE} รายการอัตโนมัติ`
                );
            }

            if (kind === "master" && activeTab === "applicants") {
                setActiveTab("master");
                toast.info(
                    `ตรวจพบไฟล์หลักสูตร/สาขาทดสอบ (${items.length} รายการ) — สลับไปยังแท็บ "นำเข้าหลักสูตร/สาขา" ให้แล้ว`
                );
            } else if (kind === "applicants" && activeTab === "master") {
                setActiveTab("applicants");
                toast.info(
                    `ตรวจพบไฟล์รายชื่อผู้สมัคร 50 ฟิลด์ (${items.length} คน) — สลับไปยังแท็บ "นำเข้ารายชื่อผู้สมัคร" ให้แล้ว`
                );
            } else {
                toast.success(`อ่านไฟล์สำเร็จ พบ ${items.length} รายการ`);
            }
        } catch {
            toast.error("ไม่สามารถอ่านไฟล์ JSON ได้ กรุณาตรวจสอบรูปแบบไฟล์");
        }
    };

    const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const f = e.target.files?.[0];
        if (f) handleFileParsed(f);
        e.target.value = "";
    };

    const onDrop = (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setIsDragging(false);
        const f = e.dataTransfer.files?.[0];
        if (f) handleFileParsed(f);
    };

    const selectedTargetName =
        bookingType === "training"
            ? courses.find((c) => c.id === selectedItemId)?.courseName || ""
            : branches.find((b) => b.id === selectedItemId)?.branchName || "";

    const runPreview = async () => {
        if (rawItems.length === 0) {
            toast.error("กรุณาอัปโหลดไฟล์ JSON ก่อน");
            return;
        }

        if (activeTab === "master") {
            setPreviewing(true);
            setImportCompleted(false);
            try {
                const res = await fetch("/api/admin/import-json/master", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        items: rawItems.slice(0, 200),
                        dryRun: true,
                        duplicateMode: masterDupMode,
                        defaultMaxSeats,
                        defaultLocation,
                        filterType: masterFilterType,
                    }),
                });
                const data = await res.json();
                if (!res.ok) {
                    toast.error(data.error || "ตรวจสอบไฟล์ไม่สำเร็จ");
                    return;
                }
                setMasterRows(data.rows || []);
                setMasterSummary(data.summary || null);
                toast.success("ตรวจสอบข้อมูลเรียบร้อย กรุณาตรวจผลก่อนกดยืนยันนำเข้า");
            } catch {
                toast.error("เกิดข้อผิดพลาดในการตรวจสอบข้อมูล");
            } finally {
                setPreviewing(false);
            }
            return;
        }

        // Applicants preview
        if (!selectedItemId) {
            toast.error(
                bookingType === "training"
                    ? "กรุณาเลือกหลักสูตรฝึกอบรมปลายทางก่อน"
                    : "กรุณาเลือกสาขาทดสอบปลายทางก่อน"
            );
            return;
        }

        if (rawItems.length > 200) {
            toast.error("รองรับการตรวจสอบล่วงหน้าสูงสุด 200 คนต่อไฟล์ กรุณาแบ่งไฟล์");
            return;
        }

        setPreviewing(true);
        setImportCompleted(false);
        try {
            const res = await fetch("/api/admin/import-json/applicants", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    bookingType,
                    itemId: selectedItemId,
                    itemName: selectedTargetName,
                    items: stripImagesForPreview(rawItems),
                    dryRun: true,
                    duplicateMode: applicantDupMode,
                    initialStatus,
                }),
            });
            const data = await res.json();
            if (!res.ok) {
                toast.error(data.error || "ตรวจสอบรายชื่อไม่สำเร็จ");
                return;
            }
            setApplicantRows(data.rows || []);
            setApplicantSummary(data.summary || null);
            toast.success("ตรวจสอบรายชื่อเรียบร้อย กรุณาตรวจผลก่อนกดยืนยันนำเข้า");
        } catch {
            toast.error("เกิดข้อผิดพลาดในการตรวจสอบรายชื่อ");
        } finally {
            setPreviewing(false);
        }
    };

    const runImport = async () => {
        if (rawItems.length === 0) return;

        if (activeTab === "master") {
            setImporting(true);
            try {
                const res = await fetch("/api/admin/import-json/master", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        items: rawItems.slice(0, 200),
                        dryRun: false,
                        duplicateMode: masterDupMode,
                        defaultMaxSeats,
                        defaultLocation,
                        filterType: masterFilterType,
                    }),
                });
                const data = await res.json();
                if (!res.ok) {
                    toast.error(data.error || "นำเข้าหลักสูตร/สาขาไม่สำเร็จ");
                    return;
                }
                setMasterRows(data.rows || []);
                setMasterSummary(data.summary || null);
                setImportCompleted(true);
                await loadMasterLists();
                toast.success(
                    `นำเข้าเสร็จสิ้น: เพิ่มใหม่ ${data.summary?.created || 0}, อัปเดต ${data.summary?.updated || 0}, ข้าม ${data.summary?.skipped || 0}`
                );
            } catch {
                toast.error("เกิดข้อผิดพลาดในการนำเข้าข้อมูล");
            } finally {
                setImporting(false);
            }
            return;
        }

        // Applicants batched import (20 per batch)
        if (!selectedItemId) {
            toast.error("กรุณาเลือกหลักสูตร/สาขาปลายทาง");
            return;
        }

        setImporting(true);
        setProgress({ done: 0, total: rawItems.length });
        const aggregatedRows: ApplicantPreviewRow[] = [];
        const aggregatedSummary: ApplicantSummary = {
            total: 0,
            usersCreated: 0,
            usersUpdated: 0,
            usersSkipped: 0,
            bookingsCreated: 0,
            bookingsSkipped: 0,
            invalid: 0,
            failed: 0,
        };

        try {
            for (let offset = 0; offset < rawItems.length; offset += APPLICANT_BATCH_SIZE) {
                const chunk = rawItems.slice(offset, offset + APPLICANT_BATCH_SIZE);
                const res = await fetch("/api/admin/import-json/applicants", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        bookingType,
                        itemId: selectedItemId,
                        itemName: selectedTargetName,
                        items: chunk,
                        offset,
                        dryRun: false,
                        duplicateMode: applicantDupMode,
                        initialStatus,
                    }),
                });
                const data = await res.json();
                if (!res.ok) {
                    toast.error(
                        `Batch ${offset + 1}-${offset + chunk.length} ล้มเหลว: ${data.error || "ไม่ทราบสาเหตุ"}`
                    );
                    aggregatedSummary.failed += chunk.length;
                } else {
                    if (Array.isArray(data.rows)) {
                        aggregatedRows.push(...data.rows);
                    }
                    const s = data.summary;
                    if (s) {
                        aggregatedSummary.total += s.total || 0;
                        aggregatedSummary.usersCreated += s.usersCreated || 0;
                        aggregatedSummary.usersUpdated += s.usersUpdated || 0;
                        aggregatedSummary.usersSkipped += s.usersSkipped || 0;
                        aggregatedSummary.bookingsCreated += s.bookingsCreated || 0;
                        aggregatedSummary.bookingsSkipped += s.bookingsSkipped || 0;
                        aggregatedSummary.invalid += s.invalid || 0;
                        aggregatedSummary.failed += s.failed || 0;
                    }
                }
                setProgress({
                    done: Math.min(offset + chunk.length, rawItems.length),
                    total: rawItems.length,
                });
            }

            setApplicantRows(aggregatedRows);
            setApplicantSummary(aggregatedSummary);
            setImportCompleted(true);
            await loadMasterLists();
            toast.success(
                `นำเข้าเสร็จสิ้น: สมาชิกใหม่ ${aggregatedSummary.usersCreated} คน, ใบสมัครใหม่ ${aggregatedSummary.bookingsCreated} รายการ`
            );
        } catch {
            toast.error("เกิดข้อผิดพลาดระหว่างนำเข้าข้อมูล");
        } finally {
            setImporting(false);
        }
    };

    const masterActionableCount = masterSummary
        ? masterSummary.created + masterSummary.updated
        : 0;
    const applicantActionableCount = applicantSummary
        ? applicantSummary.bookingsCreated + applicantSummary.usersUpdated
        : 0;

    return (
        <div className="p-4 sm:p-6 bg-[#f8fafc] min-h-screen font-sans">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-6 gap-4">
                <div>
                    <h1 className="text-xl sm:text-2xl font-black text-slate-800 tracking-tight flex items-center gap-3">
                        <i className="fa-solid fa-file-import text-emerald-600"></i>
                        นำเข้าข้อมูล DSD JSON
                    </h1>
                    <p className="text-xs text-slate-500 mt-1">
                        เพิ่มข้อมูลหลักสูตรฝึกอบรม สาขาทดสอบ และรายชื่อผู้สมัคร 50 ฟิลด์แบบกลุ่ม พร้อมตรวจสอบข้อมูลก่อนบันทึกจริง (ไม่ส่ง LINE อัตโนมัติ)
                    </p>
                </div>

                <Link
                    href="/admin/export-json"
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-2xl text-xs sm:text-sm font-bold shadow-xs transition-all shrink-0"
                >
                    <i className="fa-solid fa-file-export text-amber-500"></i>
                    ไปหน้าส่งออก JSON
                </Link>
            </div>

            {/* Tabs */}
            <div className="inline-flex bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs mb-6">
                <button
                    onClick={() => handleTabChange("applicants")}
                    className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 ${
                        activeTab === "applicants"
                            ? "bg-gradient-to-r from-[#071B3A] to-[#123B70] text-white shadow-sm"
                            : "text-slate-600 hover:bg-slate-100"
                    }`}
                >
                    <i className="fa-solid fa-users"></i>
                    นำเข้ารายชื่อผู้สมัคร (50 ฟิลด์)
                </button>
                <button
                    onClick={() => handleTabChange("master")}
                    className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 ${
                        activeTab === "master"
                            ? "bg-gradient-to-r from-[#071B3A] to-[#123B70] text-white shadow-sm"
                            : "text-slate-600 hover:bg-slate-100"
                    }`}
                >
                    <i className="fa-solid fa-layer-group"></i>
                    นำเข้าหลักสูตร / สาขาทดสอบ
                </button>
            </div>

            {/* Main Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
                {/* Upload Zone */}
                <div className="lg:col-span-5">
                    <div
                        onDragOver={(e) => {
                            e.preventDefault();
                            setIsDragging(true);
                        }}
                        onDragLeave={() => setIsDragging(false)}
                        onDrop={onDrop}
                        onClick={() => fileInputRef.current?.click()}
                        className={`h-full min-h-[210px] rounded-2xl border-2 border-dashed p-6 flex flex-col items-center justify-center text-center cursor-pointer transition-all ${
                            isDragging
                                ? "border-emerald-500 bg-emerald-50"
                                : "border-slate-300 bg-white hover:border-indigo-400 hover:bg-indigo-50/30"
                        }`}
                    >
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept=".json,application/json"
                            className="hidden"
                            onChange={onFileChange}
                        />
                        <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center text-2xl mb-3">
                            <i className="fa-solid fa-cloud-arrow-up"></i>
                        </div>
                        {fileName ? (
                            <>
                                <p className="text-sm font-bold text-slate-800 break-all">
                                    {fileName}
                                </p>
                                <p className="text-xs text-slate-500 mt-1">
                                    {rawItems.length} รายการ • {formatBytes(fileSize)}
                                </p>
                                <span
                                    className={`mt-2 px-3 py-1 rounded-full text-[11px] font-bold ${
                                        detectedKind === "applicants"
                                            ? "bg-blue-100 text-blue-700"
                                            : detectedKind === "master"
                                              ? "bg-emerald-100 text-emerald-700"
                                              : "bg-amber-100 text-amber-700"
                                    }`}
                                >
                                    {detectedKind === "applicants"
                                        ? "ตรวจพบ: รายชื่อผู้สมัคร 50 ฟิลด์"
                                        : detectedKind === "master"
                                          ? "ตรวจพบ: หลักสูตร / สาขาทดสอบ"
                                          : "ไม่ทราบรูปแบบ (กรุณาเลือกแท็บเอง)"}
                                </span>
                                {fileSize > MAX_RECOMMENDED_BYTES && (
                                    <p className="text-[11px] text-amber-600 font-semibold mt-2">
                                        ⚠️ ไฟล์ใหญ่กว่า 4 MB — ระบบจะแบ่งส่งทีละ {APPLICANT_BATCH_SIZE} รายการ
                                    </p>
                                )}
                                <p className="text-[11px] text-indigo-600 font-semibold mt-3">
                                    คลิกเพื่อเปลี่ยนไฟล์ JSON
                                </p>
                            </>
                        ) : (
                            <>
                                <p className="text-sm font-bold text-slate-700">
                                    ลากวางไฟล์ .json ที่นี่ หรือคลิกเพื่อเลือกไฟล์
                                </p>
                                <p className="text-xs text-slate-400 mt-1.5">
                                    รองรับไฟล์รายชื่อผู้สมัคร 50 ฟิลด์ และ course_list_data / courseobj
                                </p>
                            </>
                        )}
                    </div>
                </div>

                {/* Options Panel */}
                <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
                    {activeTab === "applicants" ? (
                        <>
                            <h2 className="text-sm font-black text-slate-800 flex items-center gap-2">
                                <i className="fa-solid fa-sliders text-indigo-600"></i>
                                ตั้งค่าการนำเข้ารายชื่อผู้สมัคร
                            </h2>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-bold text-slate-600 mb-1.5">
                                        ประเภทการสมัคร
                                    </label>
                                    <select
                                        value={bookingType}
                                        onChange={(e) =>
                                            handleBookingTypeChange(
                                                e.target.value as "training" | "test"
                                            )
                                        }
                                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                                    >
                                        <option value="training">ฝึกอบรม (Training)</option>
                                        <option value="test">ทดสอบมาตรฐาน (Testing)</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-600 mb-1.5">
                                        {bookingType === "training"
                                            ? "เลือกหลักสูตรฝึกอบรมปลายทาง"
                                            : "เลือกสาขาทดสอบปลายทาง"}
                                    </label>
                                    <select
                                        value={selectedItemId}
                                        onChange={(e) => {
                                            setSelectedItemId(e.target.value);
                                            resetPreview();
                                        }}
                                        disabled={loadingMaster}
                                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                                    >
                                        <option value="">
                                            {loadingMaster
                                                ? "กำลังโหลด..."
                                                : "-- กรุณาเลือกรายการ --"}
                                        </option>
                                        {bookingType === "training"
                                            ? courses.map((c) => (
                                                  <option key={c.id} value={c.id}>
                                                      {c.courseName} ({c.currentQueue || 0}/
                                                      {c.maxSeats || 0})
                                                  </option>
                                              ))
                                            : branches.map((b) => (
                                                  <option key={b.id} value={b.id}>
                                                      {b.branchName} (ระดับ {b.levels || "1"})
                                                  </option>
                                              ))}
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-600 mb-1.5">
                                        กรณีพบสมาชิกเดิมในระบบ
                                    </label>
                                    <select
                                        value={applicantDupMode}
                                        onChange={(e) => {
                                            setApplicantDupMode(
                                                e.target.value as ImportDuplicateMode
                                            );
                                            resetPreview();
                                        }}
                                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                                    >
                                        <option value="skip">
                                            ข้ามการแก้โปรไฟล์สมาชิกเดิม (แนะนำ)
                                        </option>
                                        <option value="update">
                                            อัปเดตโปรไฟล์ทับสมาชิกเดิม
                                        </option>
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-600 mb-1.5">
                                        สถานะใบสมัครเริ่มต้น
                                    </label>
                                    <select
                                        value={initialStatus}
                                        onChange={(e) => {
                                            setInitialStatus(
                                                e.target.value as
                                                    | "confirmed"
                                                    | "pending"
                                                    | "approved"
                                                    | "checked_in"
                                            );
                                            resetPreview();
                                        }}
                                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                                    >
                                        {bookingType === "training" ? (
                                            <>
                                                <option value="confirmed">
                                                    confirmed — ยืนยันเข้าอบรม (ไม่มีคิวเรียก)
                                                </option>
                                                <option value="pending">
                                                    pending — รอตรวจสอบ
                                                </option>
                                            </>
                                        ) : (
                                            <>
                                                <option value="approved">
                                                    approved — อนุมัติแล้ว (รันเลขคิวต่อ)
                                                </option>
                                                <option value="checked_in">
                                                    checked_in — รายงานตัวแล้ว (เข้าคิวเรียก)
                                                </option>
                                                <option value="pending">
                                                    pending — รอตรวจสอบ
                                                </option>
                                            </>
                                        )}
                                    </select>
                                </div>
                            </div>

                            <div className="rounded-xl bg-blue-50/70 border border-blue-100 p-3 text-xs text-blue-800 leading-relaxed">
                                <strong>หมายเหตุ:</strong> เก็บรูปโปรไฟล์ (<code>profileImage</code>) และลายเซ็น (<code>sign_img</code>) ไว้ใน <code>profileJson</code> เพื่อรองรับการ Export กลับ 100%, ข้ามการจองซ้ำในหลักสูตร/สาขาเดียวกันเสมอ และไม่ส่งแจ้งเตือน LINE ระหว่างนำเข้า
                            </div>
                        </>
                    ) : (
                        <>
                            <h2 className="text-sm font-black text-slate-800 flex items-center gap-2">
                                <i className="fa-solid fa-sliders text-indigo-600"></i>
                                ตั้งค่าการนำเข้าหลักสูตร / สาขาทดสอบ
                            </h2>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-bold text-slate-600 mb-1.5">
                                        กรองประเภทที่ต้องการนำเข้า
                                    </label>
                                    <select
                                        value={masterFilterType}
                                        onChange={(e) => {
                                            setMasterFilterType(
                                                e.target.value as "all" | "training" | "test"
                                            );
                                            resetPreview();
                                        }}
                                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                                    >
                                        <option value="all">ทั้งหมด (ฝึกอบรม + ทดสอบ)</option>
                                        <option value="training">เฉพาะฝึกอบรม</option>
                                        <option value="test">เฉพาะทดสอบมาตรฐาน</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-600 mb-1.5">
                                        กรณีพบชื่อหลักสูตร/สาขาเดิม
                                    </label>
                                    <select
                                        value={masterDupMode}
                                        onChange={(e) => {
                                            setMasterDupMode(
                                                e.target.value as ImportDuplicateMode
                                            );
                                            resetPreview();
                                        }}
                                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                                    >
                                        <option value="skip">ข้ามรายการที่มีอยู่แล้ว (แนะนำ)</option>
                                        <option value="update">อัปเดตข้อมูลทับรายการเดิม</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-600 mb-1.5">
                                        จำนวนที่นั่ง / คิวเริ่มต้น (ถ้าไฟล์ไม่ระบุ)
                                    </label>
                                    <input
                                        type="number"
                                        min={1}
                                        max={500}
                                        value={defaultMaxSeats}
                                        onChange={(e) => {
                                            setDefaultMaxSeats(
                                                Math.max(1, Number(e.target.value) || 20)
                                            );
                                            resetPreview();
                                        }}
                                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-600 mb-1.5">
                                        สถานที่เริ่มต้น (ถ้าไฟล์ไม่ระบุ)
                                    </label>
                                    <input
                                        type="text"
                                        value={defaultLocation}
                                        onChange={(e) => {
                                            setDefaultLocation(e.target.value);
                                            resetPreview();
                                        }}
                                        placeholder="เช่น สถาบันพัฒนาฝีมือแรงงาน 24 ยะลา"
                                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                                    />
                                </div>
                            </div>
                        </>
                    )}

                    <div className="flex flex-wrap items-center gap-3 pt-2">
                        <button
                            onClick={runPreview}
                            disabled={previewing || importing || rawItems.length === 0}
                            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold shadow-sm transition-all flex items-center gap-2"
                        >
                            <i
                                className={`fa-solid ${
                                    previewing ? "fa-spinner fa-spin" : "fa-magnifying-glass"
                                }`}
                            ></i>
                            ตรวจสอบข้อมูล (Preview)
                        </button>

                        <button
                            onClick={runImport}
                            disabled={
                                importing ||
                                previewing ||
                                importCompleted ||
                                (activeTab === "master"
                                    ? !masterSummary || masterActionableCount === 0
                                    : !applicantSummary || applicantActionableCount === 0)
                            }
                            className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold shadow-sm transition-all flex items-center gap-2"
                        >
                            <i
                                className={`fa-solid ${
                                    importing ? "fa-spinner fa-spin" : "fa-check-double"
                                }`}
                            ></i>
                            {importing ? "กำลังนำเข้า..." : "ยืนยันนำเข้าข้อมูล"}
                        </button>
                    </div>

                    {progress && (
                        <div className="pt-1">
                            <div className="flex items-center justify-between text-xs font-bold text-slate-600 mb-1">
                                <span>กำลังนำเข้าเป็นชุด (Batch ละ {APPLICANT_BATCH_SIZE} คน)</span>
                                <span>
                                    {progress.done} / {progress.total}
                                </span>
                            </div>
                            <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden">
                                <div
                                    className="h-full bg-emerald-500 transition-all duration-300"
                                    style={{
                                        width: `${Math.round(
                                            (progress.done / Math.max(1, progress.total)) * 100
                                        )}%`,
                                    }}
                                />
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Summary KPI Cards & Preview Table: MASTER */}
            {activeTab === "master" && masterSummary && (
                <div className="space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                        <SummaryCard label="ทั้งหมด" value={masterSummary.total} color="slate" />
                        <SummaryCard
                            label={importCompleted ? "เพิ่มใหม่แล้ว" : "จะเพิ่มใหม่"}
                            value={masterSummary.created}
                            color="emerald"
                        />
                        <SummaryCard
                            label={
                                masterDupMode === "update"
                                    ? importCompleted
                                        ? "อัปเดตแล้ว"
                                        : "จะอัปเดต"
                                    : "ซ้ำ (ข้าม)"
                            }
                            value={
                                masterDupMode === "update"
                                    ? masterSummary.updated
                                    : masterSummary.skipped
                            }
                            color="amber"
                        />
                        <SummaryCard
                            label="ข้อมูลไม่ครบ/ผิดพลาด"
                            value={masterSummary.invalid + masterSummary.failed}
                            color="rose"
                        />
                    </div>

                    {importCompleted && (
                        <div className="flex flex-wrap gap-2">
                            <Link
                                href="/admin/training"
                                className="px-4 py-2 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-bold hover:bg-indigo-100"
                            >
                                เปิดหน้าการฝึกอบรม →
                            </Link>
                            <Link
                                href="/admin/testing"
                                className="px-4 py-2 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-bold hover:bg-emerald-100"
                            >
                                เปิดหน้าการทดสอบมาตรฐาน →
                            </Link>
                        </div>
                    )}

                    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                                    <tr>
                                        <th className="px-4 py-3">#</th>
                                        <th className="px-4 py-3">ประเภท</th>
                                        <th className="px-4 py-3">ชื่อหลักสูตร / สาขา</th>
                                        <th className="px-4 py-3">ช่วงวันที่</th>
                                        <th className="px-4 py-3">วัน / ระดับ</th>
                                        <th className="px-4 py-3">ที่นั่ง/คิว</th>
                                        <th className="px-4 py-3">สถานะ</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {masterRows.map((row) => (
                                        <tr key={row.index} className="hover:bg-slate-50/70">
                                            <td className="px-4 py-3 text-slate-400">
                                                {row.index + 1}
                                            </td>
                                            <td className="px-4 py-3">
                                                <span
                                                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                                        row.type === "training"
                                                            ? "bg-blue-100 text-blue-700"
                                                            : "bg-teal-100 text-teal-700"
                                                    }`}
                                                >
                                                    {row.type === "training"
                                                        ? "ฝึกอบรม"
                                                        : "ทดสอบ"}
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 font-semibold text-slate-800">
                                                {row.name || "—"}
                                                {(row.reason || row.error) && (
                                                    <div className="text-[11px] text-slate-400 font-normal mt-0.5">
                                                        {row.error || row.reason}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                                                {row.dateStart
                                                    ? row.dateEnd && row.dateEnd !== row.dateStart
                                                        ? `${row.dateStart} ถึง ${row.dateEnd}`
                                                        : row.dateStart
                                                    : "—"}
                                            </td>
                                            <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                                                {row.type === "training"
                                                    ? `${row.durationDays} วัน`
                                                    : `ระดับ ${row.levels}`}
                                            </td>
                                            <td className="px-4 py-3 text-slate-600">
                                                {row.maxSeats}
                                            </td>
                                            <td className="px-4 py-3 whitespace-nowrap">
                                                <ActionBadge action={row.action} />
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* Summary KPI Cards & Preview Table: APPLICANTS */}
            {activeTab === "applicants" && applicantSummary && (
                <div className="space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                        <SummaryCard
                            label="ทั้งหมดในไฟล์"
                            value={applicantSummary.total}
                            color="slate"
                        />
                        <SummaryCard
                            label={importCompleted ? "สมาชิกใหม่แล้ว" : "จะสร้างสมาชิกใหม่"}
                            value={applicantSummary.usersCreated}
                            color="emerald"
                        />
                        <SummaryCard
                            label={importCompleted ? "ใบสมัครใหม่แล้ว" : "จะสร้างใบสมัครใหม่"}
                            value={applicantSummary.bookingsCreated}
                            color="blue"
                        />
                        <SummaryCard
                            label="ข้ามซ้ำ / ไม่ครบ"
                            value={
                                applicantSummary.bookingsSkipped +
                                applicantSummary.invalid +
                                applicantSummary.failed
                            }
                            color="amber"
                        />
                    </div>

                    {importCompleted && (
                        <div className="flex flex-wrap gap-2">
                            <Link
                                href="/admin/queue"
                                className="px-4 py-2 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-bold hover:bg-indigo-100"
                            >
                                เปิดหน้าจัดการคิว →
                            </Link>
                            <Link
                                href="/admin/members"
                                className="px-4 py-2 rounded-xl bg-blue-50 text-blue-700 text-xs font-bold hover:bg-blue-100"
                            >
                                เปิดหน้าข้อมูลสมาชิก →
                            </Link>
                            <Link
                                href={`/admin/export-json?tab=${bookingType}`}
                                className="px-4 py-2 rounded-xl bg-amber-50 text-amber-700 text-xs font-bold hover:bg-amber-100"
                            >
                                ตรวจส่งออก DSD JSON กลับ →
                            </Link>
                        </div>
                    )}

                    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200">
                                    <tr>
                                        <th className="px-4 py-3">#</th>
                                        <th className="px-4 py-3">ชื่อ-นามสกุล</th>
                                        <th className="px-4 py-3">เบอร์โทร</th>
                                        <th className="px-4 py-3">เลขบัตรประชาชน</th>
                                        <th className="px-4 py-3">สื่อแนบ</th>
                                        <th className="px-4 py-3">สถานะสมาชิก</th>
                                        <th className="px-4 py-3">ใบสมัคร / คิว</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {applicantRows.map((row) => (
                                        <tr key={row.index} className="hover:bg-slate-50/70">
                                            <td className="px-4 py-3 text-slate-400">
                                                {row.index + 1}
                                            </td>
                                            <td className="px-4 py-3 font-semibold text-slate-800">
                                                {row.fullName || "—"}
                                                {(row.reason || row.error) && (
                                                    <div className="text-[11px] text-slate-400 font-normal mt-0.5">
                                                        {row.error || row.reason}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-slate-600 whitespace-nowrap">
                                                {row.phoneNumber || "—"}
                                            </td>
                                            <td className="px-4 py-3 text-slate-600 whitespace-nowrap font-mono text-[11px]">
                                                {maskCitizenId(row.idCard)}
                                            </td>
                                            <td className="px-4 py-3 whitespace-nowrap">
                                                <div className="flex gap-1">
                                                    {row.hasProfileImage && (
                                                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold">
                                                            รูป
                                                        </span>
                                                    )}
                                                    {row.hasSignImage && (
                                                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold">
                                                            ลายเซ็น
                                                        </span>
                                                    )}
                                                    {!row.hasProfileImage && !row.hasSignImage && (
                                                        <span className="text-slate-300">—</span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3 whitespace-nowrap">
                                                <ActionBadge action={row.userAction} />
                                            </td>
                                            <td className="px-4 py-3 whitespace-nowrap">
                                                {row.bookingAction === "create" ? (
                                                    <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-700 text-[11px] font-bold">
                                                        {bookingType === "test" && row.queueNumber
                                                            ? `คิว #${row.queueNumber}`
                                                            : "จองใหม่"}
                                                    </span>
                                                ) : row.bookingAction === "skipped_duplicate" ? (
                                                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 text-[11px] font-bold">
                                                        จองซ้ำ (ข้าม)
                                                    </span>
                                                ) : (
                                                    <span className="text-slate-300">—</span>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

function SummaryCard({
    label,
    value,
    color,
}: {
    label: string;
    value: number;
    color: "slate" | "emerald" | "blue" | "amber" | "rose";
}) {
    const map: Record<string, string> = {
        slate: "border-slate-200 text-slate-800",
        emerald: "border-emerald-200 bg-emerald-50/60 text-emerald-700",
        blue: "border-blue-200 bg-blue-50/60 text-blue-700",
        amber: "border-amber-200 bg-amber-50/60 text-amber-700",
        rose: "border-rose-200 bg-rose-50/60 text-rose-700",
    };
    return (
        <div className={`rounded-2xl border p-4 bg-white shadow-xs ${map[color]}`}>
            <p className="text-2xl font-black">{value}</p>
            <p className="text-[11px] font-bold opacity-80 mt-0.5">{label}</p>
        </div>
    );
}

function ActionBadge({
    action,
}: {
    action: "new" | "duplicate_skip" | "duplicate_update" | "invalid";
}) {
    switch (action) {
        case "new":
            return (
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-bold">
                    ใหม่
                </span>
            );
        case "duplicate_update":
            return (
                <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 text-[11px] font-bold">
                    ซ้ำ-อัปเดต
                </span>
            );
        case "duplicate_skip":
            return (
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 text-[11px] font-bold">
                    ซ้ำ-ข้าม
                </span>
            );
        default:
            return (
                <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[11px] font-bold">
                    ข้อมูลไม่ครบ
                </span>
            );
    }
}
