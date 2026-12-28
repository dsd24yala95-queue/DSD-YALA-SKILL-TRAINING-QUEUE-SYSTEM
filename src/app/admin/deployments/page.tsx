"use client";

import React, { useEffect, useState, useMemo, useCallback } from "react";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import ThailandAdoptionMap, { type ProvinceMapItem } from "@/components/admin/ThailandAdoptionMap";

interface DeploymentItem {
    id: string;
    instanceId: string;
    orgCode: string | null;
    instituteName: string;
    instituteShortName: string | null;
    province: string;
    region: string | null;
    siteUrl: string;
    workerName: string | null;
    appVersion: string | null;
    enableTraining: boolean;
    enableTesting: boolean;
    totalMembers: number;
    totalBookings: number;
    completedTests: number;
    activeCourses: number;
    activeBranches: number;
    isPrototype: boolean;
    installedAt: string;
    lastHeartbeatAt: string;
    heartbeatCount: number;
    health: "prototype" | "online" | "idle" | "offline";
}

interface Catalog96Item {
    orgCode: string;
    name: string;
    shortName: string;
    province: string;
    region: string;
    installed: boolean;
    deployment: DeploymentItem | null;
}

interface RegionStat {
    region: string;
    total: number;
    installed: number;
    percent: number;
}

interface DeploymentsResponse {
    summary: {
        installedCount: number;
        totalInstitutes: number;
        coveredProvinces: number;
        totalProvinces: number;
        onlineCount: number;
        newLast7DaysCount: number;
        totalBookings: number;
        totalMembers: number;
        completedTests: number;
    };
    deployments: DeploymentItem[];
    catalog96: Catalog96Item[];
    provinceStats: ProvinceMapItem[];
    regionStats: RegionStat[];
    notifyLineTo: string;
    hasLineToken: boolean;
}

const HEALTH_BADGE: Record<
    DeploymentItem["health"],
    { label: string; dot: string; cls: string }
> = {
    prototype: {
        label: "หน่วยงานต้นแบบ",
        dot: "bg-amber-500",
        cls: "bg-amber-50 text-amber-800 border-amber-200",
    },
    online: {
        label: "ออนไลน์ (≤ 7 วัน)",
        dot: "bg-emerald-500",
        cls: "bg-emerald-50 text-emerald-700 border-emerald-200",
    },
    idle: {
        label: "เคลื่อนไหวปานกลาง",
        dot: "bg-blue-500",
        cls: "bg-blue-50 text-blue-700 border-blue-200",
    },
    offline: {
        label: "ไม่เคลื่อนไหว > 30 วัน",
        dot: "bg-orange-500",
        cls: "bg-orange-50 text-orange-700 border-orange-200",
    },
};

function formatThaiDateTime(iso: string) {
    try {
        return new Date(iso).toLocaleString("th-TH", {
            dateStyle: "medium",
            timeStyle: "short",
        });
    } catch {
        return iso;
    }
}

export default function AdminDeploymentsPage() {
    const { user, loading: authLoading } = useAuth();
    const isSuperAdmin = Boolean(user?.role?.split(",").map((r: string) => r.trim()).includes("admin"));

    const [data, setData] = useState<DeploymentsResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [syncing, setSyncing] = useState(false);

    // Filters
    const [activeTab, setActiveTab] = useState<"installed" | "catalog96">("installed");
    const [search, setSearch] = useState("");
    const [regionFilter, setRegionFilter] = useState("all");
    const [statusFilter, setStatusFilter] = useState("all");
    const [selectedProvince, setSelectedProvince] = useState<string | null>(null);

    // LINE notification config
    const [notifyLineTo, setNotifyLineTo] = useState("");
    const [savingNotify, setSavingNotify] = useState(false);
    const [testingNotify, setTestingNotify] = useState(false);

    const fetchDeployments = useCallback(async () => {
        try {
            setLoading(true);
            const res = await fetch("/api/admin/deployments", { cache: "no-store" });
            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                throw new Error(err.error || "ไม่สามารถโหลดข้อมูลได้");
            }
            const json: DeploymentsResponse = await res.json();
            setData(json);
            setNotifyLineTo(json.notifyLineTo || "");
        } catch (err: any) {
            toast.error(err.message || "โหลดข้อมูลเครือข่ายไม่สำเร็จ");
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        if (!authLoading && isSuperAdmin) {
            fetchDeployments();
        } else if (!authLoading) {
            setLoading(false);
        }
    }, [authLoading, isSuperAdmin, fetchDeployments]);

    const handleSyncPrototype = async () => {
        setSyncing(true);
        const toastId = toast.loading("กำลังซิงก์ข้อมูลต้นแบบ สพร.24 ยะลา...");
        try {
            const res = await fetch("/api/admin/deployments", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "sync_prototype" }),
            });
            const json = await res.json();
            if (!res.ok) throw new Error(json.error || "ซิงก์ไม่สำเร็จ");
            toast.success("อัปเดตข้อมูลต้นแบบ สพร.24 ยะลา เรียบร้อยแล้ว", { id: toastId });
            await fetchDeployments();
        } catch (err: any) {
            toast.error(err.message || "เกิดข้อผิดพลาด", { id: toastId });
        } finally {
            setSyncing(false);
        }
    };

    const handleSaveNotifyLine = async () => {
        setSavingNotify(true);
        try {
            const res = await fetch("/api/admin/deployments", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "save_notify_line", notifyLineTo }),
            });
            const json = await res.json();
            if (!res.ok) throw new Error(json.error || "บันทึกไม่สำเร็จ");
            toast.success("บันทึกปลายทางแจ้งเตือน LINE เรียบร้อยแล้ว");
        } catch (err: any) {
            toast.error(err.message || "เกิดข้อผิดพลาด");
        } finally {
            setSavingNotify(false);
        }
    };

    const handleTestNotifyLine = async () => {
        setTestingNotify(true);
        const toastId = toast.loading("กำลังส่งข้อความทดสอบไปยัง LINE...");
        try {
            const res = await fetch("/api/admin/deployments", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "test_notify_line", notifyLineTo }),
            });
            const json = await res.json();
            if (!res.ok) throw new Error(json.error || "ส่งข้อความทดสอบไม่สำเร็จ");
            toast.success("ส่งข้อความทดสอบไปยัง LINE สำเร็จแล้ว!", { id: toastId });
        } catch (err: any) {
            toast.error(err.message || "ส่งข้อความทดสอบไม่สำเร็จ", { id: toastId });
        } finally {
            setTestingNotify(false);
        }
    };

    const handleDeleteDeployment = async (item: DeploymentItem) => {
        if (!window.confirm(`ต้องการลบรายการ "${item.instituteShortName || item.instituteName}" ออกจากระบบติดตามใช่หรือไม่?`)) {
            return;
        }
        try {
            const res = await fetch(`/api/admin/deployments?id=${encodeURIComponent(item.id)}`, {
                method: "DELETE",
            });
            if (!res.ok) throw new Error("ลบรายการไม่สำเร็จ");
            toast.success("ลบรายการเรียบร้อยแล้ว");
            await fetchDeployments();
        } catch (err: any) {
            toast.error(err.message || "ลบรายการไม่สำเร็จ");
        }
    };

    const filteredDeployments = useMemo(() => {
        if (!data) return [];
        const q = search.trim().toLowerCase();
        return data.deployments.filter((d) => {
            if (selectedProvince && d.province !== selectedProvince) return false;
            if (regionFilter !== "all" && d.region !== regionFilter) return false;
            if (statusFilter !== "all" && d.health !== statusFilter) return false;
            if (q) {
                const hay = `${d.instituteName} ${d.instituteShortName || ""} ${d.province} ${d.siteUrl} ${d.orgCode || ""}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [data, search, regionFilter, statusFilter, selectedProvince]);

    const filteredCatalog96 = useMemo(() => {
        if (!data) return [];
        const q = search.trim().toLowerCase();
        return data.catalog96.filter((c) => {
            if (selectedProvince && c.province !== selectedProvince) return false;
            if (regionFilter !== "all" && c.region !== regionFilter) return false;
            if (statusFilter === "installed" && !c.installed) return false;
            if (statusFilter === "not_installed" && c.installed) return false;
            if (q) {
                const hay = `${c.name} ${c.shortName} ${c.province} ${c.orgCode}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [data, search, regionFilter, statusFilter, selectedProvince]);

    const handleExportExcel = () => {
        if (!data) return;
        const wb = XLSX.utils.book_new();

        const installedRows = data.deployments.map((d, idx) => ({
            "ลำดับ": idx + 1,
            "รหัสหน่วยงาน": d.orgCode || "-",
            "ชื่อหน่วยงาน": d.instituteName,
            "ชื่อย่อ": d.instituteShortName || "-",
            "จังหวัด": d.province,
            "ภูมิภาค": d.region || "-",
            "สถานะ": HEALTH_BADGE[d.health].label,
            "URL เว็บไซต์": d.siteUrl,
            "เวอร์ชัน": d.appVersion || "-",
            "สมาชิกรวม (คน)": d.totalMembers,
            "จองคิวสะสม (ครั้ง)": d.totalBookings,
            "ทดสอบสำเร็จ (ครั้ง)": d.completedTests,
            "หลักสูตรเปิดอยู่": d.activeCourses,
            "สาขาทดสอบเปิดอยู่": d.activeBranches,
            "วันที่ติดตั้ง": formatThaiDateTime(d.installedAt),
            "อัปเดตล่าสุด": formatThaiDateTime(d.lastHeartbeatAt),
        }));

        const catalogRows = data.catalog96.map((c, idx) => ({
            "ลำดับ": idx + 1,
            "รหัสหน่วยงาน": c.orgCode,
            "ชื่อหน่วยงาน": c.name,
            "ชื่อย่อ": c.shortName,
            "จังหวัด": c.province,
            "ภูมิภาค": c.region,
            "สถานะการติดตั้ง": c.installed ? "ติดตั้งแล้ว" : "ยังไม่ติดตั้ง",
            "URL เว็บไซต์": c.deployment?.siteUrl || "-",
            "จองคิวสะสม": c.deployment?.totalBookings ?? 0,
            "สมาชิกรวม": c.deployment?.totalMembers ?? 0,
        }));

        const ws1 = XLSX.utils.json_to_sheet(installedRows.length > 0 ? installedRows : [{ "หมายเหตุ": "ยังไม่มีข้อมูลการติดตั้ง" }]);
        const ws2 = XLSX.utils.json_to_sheet(catalogRows);

        XLSX.utils.book_append_sheet(wb, ws1, "หน่วยงานที่ติดตั้งแล้ว");
        XLSX.utils.book_append_sheet(wb, ws2, "สถานะครบ 96 หน่วยงาน");

        const dateTag = new Date().toISOString().slice(0, 10);
        XLSX.writeFile(wb, `DSD-Skill-Queue-Nationwide-Report-${dateTag}.xlsx`);
        toast.success("ส่งออกไฟล์ Excel เรียบร้อยแล้ว");
    };

    const handlePrintPdf = () => {
        window.print();
    };

    if (!authLoading && !isSuperAdmin) {
        return (
            <div className="p-8 max-w-2xl mx-auto">
                <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center shadow-sm">
                    <div className="w-14 h-14 mx-auto rounded-full bg-rose-50 text-rose-600 flex items-center justify-center mb-4">
                        <i className="fa-solid fa-shield-halved text-2xl"></i>
                    </div>
                    <h1 className="text-xl font-bold text-slate-800">จำกัดสิทธิ์เฉพาะ Super Admin</h1>
                    <p className="text-sm text-slate-500 mt-2">
                        หน้าติดตามเครือข่ายการติดตั้ง DSD Skill Queue ทั่วประเทศ สงวนสิทธิ์เฉพาะผู้ดูแลระบบหลัก (Super Admin) เท่านั้นครับ
                    </p>
                </div>
            </div>
        );
    }

    const summary = data?.summary;
    const adoptionPct = summary
        ? Math.round((summary.installedCount / Math.max(1, summary.totalInstitutes)) * 100)
        : 0;

    return (
        <div className="p-4 sm:p-6 lg:p-8 max-w-[1440px] mx-auto space-y-6">
            {/* Print-Only Official DSD Header */}
            <div className="hidden print:block border-b-2 border-[#071B3A] pb-4 mb-6">
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-xl font-bold text-[#071B3A]">
                            รายงานสรุปผลการขยายผลระบบ DSD Skill Queue ทั่วประเทศ
                        </h1>
                        <p className="text-sm text-slate-600">
                            กรมพัฒนาฝีมือแรงงาน กระทรวงแรงงาน • ศูนย์ต้นแบบ สถาบันพัฒนาฝีมือแรงงาน 24 ยะลา
                        </p>
                    </div>
                    <div className="text-right text-xs text-slate-500">
                        <p>วันที่ออกรายงาน: {new Date().toLocaleDateString("th-TH", { dateStyle: "long" })}</p>
                        <p>ข้อมูลสถิติระดับหน่วยงาน (Zero-PII / PDPA Compliant)</p>
                    </div>
                </div>
            </div>

            {/* Hero Banner Header */}
            <div className="rounded-2xl bg-gradient-to-r from-[#071B3A] via-[#123B70] to-[#0D2B54] text-white p-6 shadow-lg border border-[#D9A62E]/30 print:hidden">
                <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                    <div>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#F5C451]/15 border border-[#F5C451]/40 text-[#F5C451] text-xs font-bold mb-2">
                            <i className="fa-solid fa-earth-asia"></i>
                            NATIONWIDE ADOPTION TRACKER • 96 หน่วยงาน / 77 จังหวัด
                        </div>
                        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                            เครือข่ายการติดตั้ง DSD Skill Queue ทั่วประเทศ
                        </h1>
                        <p className="text-sm text-blue-100/85 mt-1">
                            ติดตามหน่วยงานที่นำระบบต้นแบบ สพร.24 ยะลา ไปติดตั้งและใช้งานจริงแบบเรียลไทม์ (เก็บเฉพาะสถิติรวม ไม่เก็บข้อมูลส่วนบุคคล)
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                        <button
                            type="button"
                            onClick={handleSyncPrototype}
                            disabled={syncing}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F5C451] hover:bg-[#eab308] text-[#071B3A] text-sm font-bold shadow-sm transition-all disabled:opacity-60 cursor-pointer"
                        >
                            <i className={`fa-solid fa-rotate ${syncing ? "fa-spin" : ""}`}></i>
                            ซิงก์ต้นแบบ สพร.24 ยะลา
                        </button>
                        <button
                            type="button"
                            onClick={handleExportExcel}
                            disabled={!data}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm font-bold shadow-sm transition-all disabled:opacity-50 cursor-pointer"
                        >
                            <i className="fa-solid fa-file-excel"></i>
                            Export Excel
                        </button>
                        <button
                            type="button"
                            onClick={handlePrintPdf}
                            disabled={!data}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-sm font-semibold transition-all disabled:opacity-50 cursor-pointer"
                        >
                            <i className="fa-solid fa-print"></i>
                            พิมพ์ / PDF
                        </button>
                    </div>
                </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500">หน่วยงานที่ติดตั้งแล้ว</span>
                        <span className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center">
                            <i className="fa-solid fa-building-columns text-sm"></i>
                        </span>
                    </div>
                    <div className="mt-3 flex items-baseline gap-1.5">
                        <span className="text-3xl font-extrabold text-[#071B3A] tabular-nums">
                            {summary?.installedCount ?? 0}
                        </span>
                        <span className="text-sm font-semibold text-slate-400">
                            / {summary?.totalInstitutes ?? 96}
                        </span>
                    </div>
                    <p className="text-xs text-blue-600 font-medium mt-1">ครอบคลุม {adoptionPct}% ของกรมฯ</p>
                </div>

                <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500">จังหวัดที่เปิดใช้งาน</span>
                        <span className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                            <i className="fa-solid fa-map-location-dot text-sm"></i>
                        </span>
                    </div>
                    <div className="mt-3 flex items-baseline gap-1.5">
                        <span className="text-3xl font-extrabold text-[#071B3A] tabular-nums">
                            {summary?.coveredProvinces ?? 0}
                        </span>
                        <span className="text-sm font-semibold text-slate-400">
                            / {summary?.totalProvinces ?? 77} จว.
                        </span>
                    </div>
                    <p className="text-xs text-amber-600 font-medium mt-1">
                        ใหม่ใน 7 วัน: +{summary?.newLast7DaysCount ?? 0} แห่ง
                    </p>
                </div>

                <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500">สถานะออนไลน์ (≤ 7 วัน)</span>
                        <span className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                            <i className="fa-solid fa-signal text-sm"></i>
                        </span>
                    </div>
                    <div className="mt-3 flex items-baseline gap-1.5">
                        <span className="text-3xl font-extrabold text-emerald-700 tabular-nums">
                            {summary?.onlineCount ?? 0}
                        </span>
                        <span className="text-sm font-semibold text-slate-400">แห่ง</span>
                    </div>
                    <p className="text-xs text-emerald-600 font-medium mt-1">ส่ง Heartbeat ปกติ</p>
                </div>

                <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500">ยอดจองคิวสะสมทั่วประเทศ</span>
                        <span className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                            <i className="fa-solid fa-ticket text-sm"></i>
                        </span>
                    </div>
                    <div className="mt-3">
                        <span className="text-3xl font-extrabold text-[#071B3A] tabular-nums">
                            {(summary?.totalBookings ?? 0).toLocaleString()}
                        </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                        ทดสอบสำเร็จ {(summary?.completedTests ?? 0).toLocaleString()} รายการ
                    </p>
                </div>

                <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-sm col-span-2 lg:col-span-1">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-500">สมาชิกรวมทั่วประเทศ</span>
                        <span className="w-8 h-8 rounded-lg bg-sky-50 text-sky-600 flex items-center justify-center">
                            <i className="fa-solid fa-users text-sm"></i>
                        </span>
                    </div>
                    <div className="mt-3">
                        <span className="text-3xl font-extrabold text-[#071B3A] tabular-nums">
                            {(summary?.totalMembers ?? 0).toLocaleString()}
                        </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">ผู้รับบริการทุกจังหวัดรวมกัน</p>
                </div>
            </div>

            {/* Map + Regional Progress & LINE Notification Settings */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Thailand Map Card */}
                <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
                    <div className="flex items-center justify-between mb-3">
                        <div>
                            <h2 className="text-base font-bold text-[#071B3A]">
                                แผนที่การขยายผลรายจังหวัด (77 จังหวัด)
                            </h2>
                            <p className="text-xs text-slate-500">
                                แสดงตำแหน่งและสถานะความเคลื่อนไหวของแต่ละจังหวัด
                            </p>
                        </div>
                        {selectedProvince && (
                            <button
                                type="button"
                                onClick={() => setSelectedProvince(null)}
                                className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-amber-100 text-amber-800 hover:bg-amber-200 cursor-pointer"
                            >
                                กรอง: จ.{selectedProvince} ✕
                            </button>
                        )}
                    </div>

                    {loading ? (
                        <div className="h-[520px] flex items-center justify-center text-slate-400 text-sm">
                            <i className="fa-solid fa-spinner fa-spin mr-2"></i> กำลังโหลดแผนที่ประเทศไทย...
                        </div>
                    ) : (
                        <ThailandAdoptionMap
                            provinces={data?.provinceStats || []}
                            selectedProvince={selectedProvince}
                            onSelectProvince={setSelectedProvince}
                        />
                    )}
                </div>

                {/* Right Column: Regional Breakdown + LINE Alert Config */}
                <div className="lg:col-span-6 flex flex-col gap-6">
                    {/* Region Breakdown */}
                    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 flex-1">
                        <h2 className="text-base font-bold text-[#071B3A] mb-1">
                            ความคืบหน้าแยกตามภูมิภาค (96 หน่วยงาน)
                        </h2>
                        <p className="text-xs text-slate-500 mb-4">
                            เปรียบเทียบจำนวนหน่วยงานที่ติดตั้งแล้วกับหน่วยงานทั้งหมดในสังกัด กพร.
                        </p>

                        <div className="space-y-3.5">
                            {(data?.regionStats || []).map((r) => (
                                <div key={r.region}>
                                    <div className="flex items-center justify-between text-xs mb-1">
                                        <span className="font-bold text-slate-700">
                                            {r.region === "ส่วนกลาง" ? "ส่วนกลาง / สถาบันเฉพาะทาง" : `ภาค${r.region}`}
                                        </span>
                                        <span className="font-semibold text-slate-600 tabular-nums">
                                            {r.installed} / {r.total} แห่ง ({r.percent}%)
                                        </span>
                                    </div>
                                    <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                                        <div
                                            className="h-full rounded-full bg-gradient-to-r from-[#123B70] to-[#10B981] transition-all duration-500"
                                            style={{ width: `${Math.min(100, r.percent)}%` }}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* LINE OA New-Install Notification Box */}
                    <div className="bg-white rounded-2xl border border-emerald-200/80 shadow-sm p-5 print:hidden">
                        <div className="flex items-start justify-between gap-3 mb-3">
                            <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                                    <i className="fa-brands fa-line text-xl"></i>
                                </div>
                                <div>
                                    <h3 className="text-sm font-bold text-slate-800">
                                        แจ้งเตือน LINE OA เมื่อมีหน่วยงานใหม่ติดตั้ง
                                    </h3>
                                    <p className="text-xs text-slate-500">
                                        ส่งเฉพาะครั้งแรกที่จังหวัดใหม่ Deploy สำเร็จ (ไม่เด้งซ้ำตอน Heartbeat)
                                    </p>
                                </div>
                            </div>
                            <span
                                className={`text-[11px] font-bold px-2.5 py-1 rounded-full shrink-0 ${
                                    data?.hasLineToken
                                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                        : "bg-rose-50 text-rose-700 border border-rose-200"
                                }`}
                            >
                                {data?.hasLineToken ? "LINE OA พร้อมใช้" : "ยังไม่มี LINE Token"}
                            </span>
                        </div>

                        <div className="space-y-2.5">
                            <label className="block text-xs font-semibold text-slate-600">
                                LINE User ID หรือ Group ID ปลายทาง (คั่นด้วยลูกน้ำได้ / เว้นว่าง = ส่งหา Super Admin ที่ผูก LINE ไว้)
                            </label>
                            <div className="flex flex-col sm:flex-row gap-2">
                                <input
                                    type="text"
                                    value={notifyLineTo}
                                    onChange={(e) => setNotifyLineTo(e.target.value)}
                                    placeholder="เช่น U1234567890abcdef... หรือ C987654321..."
                                    className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                />
                                <button
                                    type="button"
                                    onClick={handleSaveNotifyLine}
                                    disabled={savingNotify}
                                    className="px-3.5 py-2 rounded-xl bg-[#071B3A] hover:bg-[#123B70] text-white text-xs font-bold transition-all disabled:opacity-50 cursor-pointer"
                                >
                                    {savingNotify ? "กำลังบันทึก..." : "บันทึก"}
                                </button>
                                <button
                                    type="button"
                                    onClick={handleTestNotifyLine}
                                    disabled={testingNotify || !data?.hasLineToken}
                                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-all disabled:opacity-50 cursor-pointer"
                                >
                                    {testingNotify ? "กำลังส่ง..." : "ทดสอบส่ง"}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Tabbed Table Section */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                    {/* Tabs */}
                    <div className="inline-flex p-1 rounded-xl bg-slate-100 self-start print:hidden">
                        <button
                            type="button"
                            onClick={() => {
                                setActiveTab("installed");
                                setStatusFilter("all");
                            }}
                            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                activeTab === "installed"
                                    ? "bg-[#071B3A] text-[#F5C451] shadow-sm"
                                    : "text-slate-600 hover:text-slate-900"
                            }`}
                        >
                            หน่วยงานที่ติดตั้งแล้ว ({data?.deployments.length ?? 0})
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                setActiveTab("catalog96");
                                setStatusFilter("all");
                            }}
                            className={`px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                                activeTab === "catalog96"
                                    ? "bg-[#071B3A] text-[#F5C451] shadow-sm"
                                    : "text-slate-600 hover:text-slate-900"
                            }`}
                        >
                            ตรวจสอบครบ 96 หน่วยงาน
                        </button>
                    </div>

                    {/* Search & Filters */}
                    <div className="flex flex-wrap items-center gap-2 print:hidden">
                        <div className="relative">
                            <i className="fa-solid fa-magnifying-glass text-slate-400 text-xs absolute left-3 top-1/2 -translate-y-1/2"></i>
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="ค้นหาชื่อหน่วยงาน / จังหวัด..."
                                className="pl-8 pr-3 py-2 rounded-xl border border-slate-200 text-xs w-56 focus:outline-none focus:ring-2 focus:ring-[#123B70]"
                            />
                        </div>

                        <select
                            value={regionFilter}
                            onChange={(e) => setRegionFilter(e.target.value)}
                            className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 bg-white"
                        >
                            <option value="all">ทุกภูมิภาค</option>
                            <option value="เหนือ">ภาคเหนือ</option>
                            <option value="อีสาน">ภาคอีสาน</option>
                            <option value="กลาง">ภาคกลาง</option>
                            <option value="ตะวันออก">ภาคตะวันออก</option>
                            <option value="ตะวันตก">ภาคตะวันตก</option>
                            <option value="ใต้">ภาคใต้</option>
                            <option value="ส่วนกลาง">ส่วนกลาง / เฉพาะทาง</option>
                        </select>

                        {activeTab === "installed" ? (
                            <select
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 bg-white"
                            >
                                <option value="all">ทุกสถานะ</option>
                                <option value="prototype">หน่วยงานต้นแบบ</option>
                                <option value="online">ออนไลน์ (≤ 7 วัน)</option>
                                <option value="idle">เคลื่อนไหวปานกลาง</option>
                                <option value="offline">ไม่เคลื่อนไหว &gt; 30 วัน</option>
                            </select>
                        ) : (
                            <select
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 bg-white"
                            >
                                <option value="all">ทั้งหมด 96 หน่วยงาน</option>
                                <option value="installed">ติดตั้งแล้ว</option>
                                <option value="not_installed">ยังไม่ติดตั้ง</option>
                            </select>
                        )}
                    </div>
                </div>

                {/* Table Content */}
                <div className="overflow-x-auto">
                    {loading ? (
                        <div className="p-12 text-center text-slate-400 text-sm">
                            <i className="fa-solid fa-spinner fa-spin mr-2"></i> กำลังโหลดข้อมูล...
                        </div>
                    ) : activeTab === "installed" ? (
                        filteredDeployments.length === 0 ? (
                            <div className="p-12 text-center">
                                <p className="text-slate-500 text-sm font-medium">
                                    ยังไม่มีรายการหน่วยงานที่ตรงกับเงื่อนไข
                                </p>
                                <p className="text-xs text-slate-400 mt-1">
                                    กดปุ่ม &ldquo;ซิงก์ต้นแบบ สพร.24 ยะลา&rdquo; ด้านบนเพื่อแสดงข้อมูลต้นแบบ หรือรอรายงานอัตโนมัติจากจังหวัดที่ติดตั้ง
                                </p>
                            </div>
                        ) : (
                            <table className="w-full text-left border-collapse text-xs">
                                <thead>
                                    <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                                        <th className="py-3 px-4 font-bold">หน่วยงาน / จังหวัด</th>
                                        <th className="py-3 px-3 font-bold">สถานะ</th>
                                        <th className="py-3 px-3 font-bold">เว็บไซต์</th>
                                        <th className="py-3 px-3 font-bold text-right">สมาชิก</th>
                                        <th className="py-3 px-3 font-bold text-right">จองคิว</th>
                                        <th className="py-3 px-3 font-bold text-right">ทดสอบสำเร็จ</th>
                                        <th className="py-3 px-3 font-bold">อัปเดตล่าสุด</th>
                                        <th className="py-3 px-3 font-bold text-center print:hidden">จัดการ</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filteredDeployments.map((item) => {
                                        const badge = HEALTH_BADGE[item.health];
                                        return (
                                            <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                                                <td className="py-3 px-4">
                                                    <div className="font-bold text-slate-800">
                                                        {item.instituteName}
                                                    </div>
                                                    <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2">
                                                        <span>จ.{item.province}</span>
                                                        <span>•</span>
                                                        <span>{item.region === "ส่วนกลาง" ? "ส่วนกลาง" : `ภาค${item.region}`}</span>
                                                        {item.appVersion && (
                                                            <>
                                                                <span>•</span>
                                                                <span className="font-mono text-slate-400">v{item.appVersion}</span>
                                                            </>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="py-3 px-3">
                                                    <span
                                                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border font-semibold text-[11px] ${badge.cls}`}
                                                    >
                                                        <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
                                                        {badge.label}
                                                    </span>
                                                </td>
                                                <td className="py-3 px-3">
                                                    <a
                                                        href={item.siteUrl}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="text-blue-700 hover:underline font-medium inline-flex items-center gap-1 max-w-[220px] truncate"
                                                    >
                                                        {item.siteUrl.replace(/^https?:\/\//, "")}
                                                        <i className="fa-solid fa-arrow-up-right-from-square text-[10px]"></i>
                                                    </a>
                                                </td>
                                                <td className="py-3 px-3 text-right font-bold text-slate-700 tabular-nums">
                                                    {item.totalMembers.toLocaleString()}
                                                </td>
                                                <td className="py-3 px-3 text-right font-bold text-indigo-700 tabular-nums">
                                                    {item.totalBookings.toLocaleString()}
                                                </td>
                                                <td className="py-3 px-3 text-right font-semibold text-emerald-700 tabular-nums">
                                                    {item.completedTests.toLocaleString()}
                                                </td>
                                                <td className="py-3 px-3 text-slate-500 whitespace-nowrap">
                                                    <div>{formatThaiDateTime(item.lastHeartbeatAt)}</div>
                                                    <div className="text-[10px] text-slate-400">
                                                        Heartbeat {item.heartbeatCount} ครั้ง
                                                    </div>
                                                </td>
                                                <td className="py-3 px-3 text-center print:hidden">
                                                    {!item.isPrototype && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleDeleteDeployment(item)}
                                                            className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50 transition-colors cursor-pointer"
                                                            title="ลบรายการนี้"
                                                        >
                                                            <i className="fa-solid fa-trash-can"></i>
                                                        </button>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        )
                    ) : (
                        <table className="w-full text-left border-collapse text-xs">
                            <thead>
                                <tr className="bg-slate-50 text-slate-600 border-b border-slate-200">
                                    <th className="py-3 px-4 font-bold w-12 text-center">#</th>
                                    <th className="py-3 px-3 font-bold">ชื่อหน่วยงาน</th>
                                    <th className="py-3 px-3 font-bold">จังหวัด / ภาค</th>
                                    <th className="py-3 px-3 font-bold">สถานะการติดตั้ง</th>
                                    <th className="py-3 px-3 font-bold">เว็บไซต์</th>
                                    <th className="py-3 px-3 font-bold text-right">จองคิวสะสม</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {filteredCatalog96.map((inst, idx) => (
                                    <tr key={inst.orgCode} className="hover:bg-slate-50/70">
                                        <td className="py-2.5 px-4 text-center text-slate-400 tabular-nums">
                                            {idx + 1}
                                        </td>
                                        <td className="py-2.5 px-3">
                                            <div className="font-semibold text-slate-800">{inst.name}</div>
                                            <div className="text-[10.5px] text-slate-400 font-mono">
                                                {inst.orgCode}
                                            </div>
                                        </td>
                                        <td className="py-2.5 px-3 text-slate-600">
                                            จ.{inst.province} • {inst.region === "ส่วนกลาง" ? "ส่วนกลาง" : `ภาค${inst.region}`}
                                        </td>
                                        <td className="py-2.5 px-3">
                                            {inst.installed ? (
                                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[11px]">
                                                    <i className="fa-solid fa-circle-check"></i> ติดตั้งแล้ว
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200 font-medium text-[11px]">
                                                    ยังไม่ติดตั้ง
                                                </span>
                                            )}
                                        </td>
                                        <td className="py-2.5 px-3">
                                            {inst.deployment?.siteUrl ? (
                                                <a
                                                    href={inst.deployment.siteUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="text-blue-700 hover:underline font-medium"
                                                >
                                                    {inst.deployment.siteUrl.replace(/^https?:\/\//, "")}
                                                </a>
                                            ) : (
                                                <span className="text-slate-300">-</span>
                                            )}
                                        </td>
                                        <td className="py-2.5 px-3 text-right font-bold tabular-nums text-slate-700">
                                            {inst.deployment ? inst.deployment.totalBookings.toLocaleString() : "-"}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>
            </div>
        </div>
    );
}
