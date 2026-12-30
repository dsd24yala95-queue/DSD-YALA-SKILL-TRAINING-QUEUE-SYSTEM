"use client";

import React, { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import FullMemberEditForm from "@/components/admin/FullMemberEditForm";
import Link from "next/link";
import { readSmartCardFromAgent, SmartCardDraft, toPhotoDataUrl } from "@/lib/smartcard-client";
import SmartCardSetupModal from "@/components/admin/SmartCardSetupModal";
import SmartCardStatusBadge from "@/components/admin/SmartCardStatusBadge";
import { exportSingleApplicationPdf } from "@/lib/pdfApplicationExporter";
import ThaiIdOcrButton from "@/components/shared/ThaiIdOcrButton";

interface MasterCourse {
    id: string;
    courseName: string;
    durationDays: number;
    maxSeats: number;
    currentQueue: number;
    Date?: string;
    DateEnd?: string;
    status: string;
}

interface MasterBranch {
    id: string;
    branchName: string;
    levels: string;
    maxQueue: number;
    Date?: string;
    DateEnd?: string;
    status: string;
}

interface UserSearchResult {
    id: string;
    fullName: string;
    phoneNumber: string;
    citizenId?: string;
    memberId?: string;
    profileImage?: string;
}

export default function AdminWalkInPage() {
    const [bookingType, setBookingType] = useState<"training" | "test">("training");
    
    // Master data
    const [courses, setCourses] = useState<MasterCourse[]>([]);
    const [branches, setBranches] = useState<MasterBranch[]>([]);
    const [loadingMaster, setLoadingMaster] = useState(true);

    // Selected item for queue booking
    const [selectedItemId, setSelectedItemId] = useState("");
    const [preselectItemId, setPreselectItemId] = useState<string | null>(null);

    useEffect(() => {
        if (typeof window === "undefined") return;
        const params = new URLSearchParams(window.location.search);
        const typeParam = params.get("type");
        const itemIdParam = params.get("itemId");
        if (typeParam === "test" || typeParam === "training") {
            setBookingType(typeParam);
        }
        if (itemIdParam) {
            setPreselectItemId(itemIdParam);
        }
    }, []);

    // Search existing user
    const [searchQuery, setSearchQuery] = useState("");
    const [searching, setSearching] = useState(false);
    const [selectedUser, setSelectedUser] = useState<UserSearchResult | null>(null);

    // Submitting state
    const [submitting, setSubmitting] = useState(false);
    const [readingCard, setReadingCard] = useState(false);
    const [showCardSetupModal, setShowCardSetupModal] = useState(false);
    const [cardDraft, setCardDraft] = useState<SmartCardDraft | null>(null);

    // Ticket result state
    const [issuedTicket, setIssuedTicket] = useState<{
        ticketCode: string;
        user: any;
        booking: any;
    } | null>(null);

    // Load master courses & branches
    const loadMasterData = useCallback(async () => {
        setLoadingMaster(true);
        try {
            const [cRes, bRes] = await Promise.all([
                fetch("/api/master/courses"),
                fetch("/api/master/branches"),
            ]);
            if (cRes.ok) {
                const cData = await cRes.json();
                const activeC = cData.filter((c: any) => c.status === "active");
                setCourses(activeC);
                if (activeC.length > 0 && bookingType === "training") {
                    setSelectedItemId(activeC[0].id);
                }
            }
            if (bRes.ok) {
                const bData = await bRes.json();
                const activeB = bData.filter((b: any) => b.status === "active");
                setBranches(activeB);
            }
        } catch (e) {
            toast.error("ไม่สามารถโหลดข้อมูลหลักสูตร/สาขาได้");
        } finally {
            setLoadingMaster(false);
        }
    }, [bookingType]);

    useEffect(() => {
        loadMasterData();
    }, [loadMasterData]);

    useEffect(() => {
        if (bookingType === "training" && courses.length > 0) {
            if (preselectItemId && courses.some((c) => c.id === preselectItemId)) {
                setSelectedItemId(preselectItemId);
                setPreselectItemId(null);
            } else {
                setSelectedItemId(courses[0].id);
            }
        } else if (bookingType === "test" && branches.length > 0) {
            if (preselectItemId && branches.some((b) => b.id === preselectItemId)) {
                setSelectedItemId(preselectItemId);
                setPreselectItemId(null);
            } else {
                setSelectedItemId(branches[0].id);
            }
        } else {
            setSelectedItemId("");
        }
    }, [bookingType, courses, branches, preselectItemId]);

    // Search user by phone or citizen ID
    const handleSearchUser = async () => {
        if (!searchQuery.trim()) {
            toast.error("กรุณากรอกเบอร์โทรศัพท์ หรือเลขบัตรประชาชน");
            return;
        }
        setSearching(true);
        try {
            const res = await fetch(`/api/users?role=member`);
            if (!res.ok) throw new Error("Search failed");
            const members: any[] = await res.json();
            const q = searchQuery.trim().toLowerCase();
            const found = members.find(
                (m) =>
                    (m.phoneNumber && m.phoneNumber.includes(q)) ||
                    (m.fullName && m.fullName.toLowerCase().includes(q)) ||
                    (m.idCard && m.idCard.includes(q)) ||
                    (m.profileJson && m.profileJson.includes(q))
            );

            if (found) {
                let parsedProfile: any = {};
                try { if (found.profileJson) parsedProfile = JSON.parse(found.profileJson); } catch (e) {}
                setSelectedUser({
                    id: found.id,
                    fullName: found.fullName || `${parsedProfile.reg_firstname || ''} ${parsedProfile.reg_lastname || ''}`.trim(),
                    phoneNumber: found.phoneNumber || parsedProfile.reg_telephone || "",
                    citizenId: parsedProfile.reg_citizenid || found.idCard || "",
                    memberId: found.memberId,
                    profileImage: found.profileImage || parsedProfile.profileImage,
                });
                toast.success(`พบบัญชีสมาชิก: ${found.fullName}`);
            } else {
                setSelectedUser(null);
                toast.info("ไม่พบบัญชีในระบบ สามารถกรอกข้อมูลเพื่อลงทะเบียนใหม่ได้ทันที");
            }
        } catch (e) {
            toast.error("เกิดข้อผิดพลาดในการค้นหาสมาชิก");
        } finally {
            setSearching(false);
        }
    };

    const applyCardDraft = async (draft: SmartCardDraft, toastId?: string | number) => {
        const cid = (draft.reg_citizenid || "").trim();
        const fullName = `${draft.reg_firstname || ""} ${draft.reg_lastname || ""}`.trim();

        setCardDraft(draft);
        if (cid) setSearchQuery(cid);

        if (cid) {
            const res = await fetch(`/api/users?role=member`);
            if (res.ok) {
                const members = (await res.json()) as any[];
                const found = members.find(
                    (m) =>
                        (m.idCard && m.idCard === cid) ||
                        (m.profileJson && m.profileJson.includes(cid))
                );
                if (found) {
                    let parsedProfile: any = {};
                    try { if (found.profileJson) parsedProfile = JSON.parse(found.profileJson); } catch {}
                    setSelectedUser({
                        id: found.id,
                        fullName: found.fullName || fullName,
                        phoneNumber: found.phoneNumber || parsedProfile.reg_telephone || "",
                        citizenId: parsedProfile.reg_citizenid || found.idCard || cid,
                        memberId: found.memberId,
                        profileImage: found.profileImage || parsedProfile.profileImage || draft.profileImage,
                    });
                    toast.success(`พบข้อมูลเดิมในระบบ: ${found.fullName || fullName}`, toastId ? { id: toastId } : undefined);
                    return;
                }
            }
        }

        setSelectedUser(null);
        toast.success(
            `อ่านข้อมูลสำเร็จ: ${fullName || cid} (กรอกเบอร์โทรเพื่อลงทะเบียนใหม่)`,
            toastId ? { id: toastId } : undefined
        );
    };

    // Read Thai National ID Smart Card via DSD Register Web local agent
    const handleReadSmartCard = async () => {
        setReadingCard(true);
        const tId = toast.loading("กำลังอ่านข้อมูลจากบัตรประชาชน...");
        try {
            const cardRes = await readSmartCardFromAgent();
            if (!cardRes.succeeded || !cardRes.draft) {
                if (cardRes.errorCode === "AGENT_NOT_RUNNING") {
                    toast.dismiss(tId);
                    setShowCardSetupModal(true);
                    return;
                }
                toast.error(cardRes.message || "ไม่สามารถอ่านบัตรประชาชนได้", { id: tId });
                return;
            }
            await applyCardDraft(cardRes.draft, tId);
        } finally {
            setReadingCard(false);
        }
    };

    // Existing User 1-Click Walk-in Submission
    const handleExistingUserSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedUser) return;

        let selectedItemName = "";
        if (bookingType === "training") {
            const c = courses.find((x) => x.id === selectedItemId);
            selectedItemName = c ? c.courseName : "";
        } else {
            const b = branches.find((x) => x.id === selectedItemId);
            selectedItemName = b ? b.branchName : "";
        }

        setSubmitting(true);
        const tId = toast.loading("กำลังออกบัตรคิว Walk-in...");

        try {
            const payload: Record<string, string> = {
                existingUserId: selectedUser.id,
            };
            if (selectedItemId && selectedItemName) {
                payload.type = bookingType;
                payload.itemId = selectedItemId;
                payload.itemName = selectedItemName;
            }

            const res = await fetch("/api/admin/walkin", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });

            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to process Walk-in");

            setIssuedTicket({
                ticketCode: data.ticketCode,
                user: data.user,
                booking: data.booking,
            });

            toast.success(
                data.ticketCode
                    ? `ออกบัตรคิว Walk-in สำเร็จ! (คิวที่: ${data.ticketCode})`
                    : `ลงทะเบียนสมาชิกสำเร็จ! (${data.user?.fullName || ""})`,
                { id: tId }
            );
        } catch (err: any) {
            toast.error(err.message || "เกิดข้อผิดพลาดในการลงทะเบียน Walk-in", { id: tId });
        } finally {
            setSubmitting(false);
        }
    };

    // Full 50-field Form Walk-in Submission
    const handleFullFormSave = async (profileJsonStr: string) => {
        let selectedItemName = "";
        if (bookingType === "training") {
            const c = courses.find((x) => x.id === selectedItemId);
            selectedItemName = c ? c.courseName : "";
        } else {
            const b = branches.find((x) => x.id === selectedItemId);
            selectedItemName = b ? b.branchName : "";
        }

        try {
            const parsed = JSON.parse(profileJsonStr);
            const resolveTitle = (code: string) => {
                if (code === "001") return "นาย";
                if (code === "002") return "นาง";
                if (code === "003") return "นางสาว";
                return "";
            };
            const fullName = `${resolveTitle(parsed.reg_title || "")}${parsed.reg_firstname || ""} ${parsed.reg_lastname || ""}`.trim();
            const phoneNumber = parsed.reg_telephone;

            if (!fullName || !phoneNumber) {
                toast.error("กรุณากรอกชื่อจริง นามสกุล และเบอร์โทรศัพท์ในฟอร์ม");
                return;
            }

            setSubmitting(true);
            const tId = toast.loading("กำลังออกบัตรคิว Walk-in (ข้อมูลเต็ม 50 ฟิลด์)...");

            const fullPayload: any = {
                title: parsed.reg_title || "001",
                fullName,
                phoneNumber,
                citizenId: parsed.reg_citizenid || "",
                email: parsed.reg_email || "",
                education: parsed.reg_education || "",
                profileJson: profileJsonStr,
            };
            if (selectedItemId && selectedItemName) {
                fullPayload.type = bookingType;
                fullPayload.itemId = selectedItemId;
                fullPayload.itemName = selectedItemName;
            }

            const res = await fetch("/api/admin/walkin", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(fullPayload),
            });

            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Failed to process Walk-in");

            setIssuedTicket({
                ticketCode: data.ticketCode,
                user: data.user,
                booking: data.booking,
            });

            toast.success(
                data.ticketCode
                    ? `ออกบัตรคิว Walk-in ข้อมูลเต็มสำเร็จ! (${data.ticketCode})`
                    : `บันทึกข้อมูลสมาชิก 50 ฟิลด์สำเร็จ! (${data.user?.fullName || fullName})`,
                { id: tId }
            );
        } catch (err: any) {
            toast.error(err.message || "เกิดข้อผิดพลาดในการลงทะเบียน Walk-in");
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="p-4 sm:p-6 bg-[#f8fafc] min-h-screen font-sans">
            {/* Top Bar Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-8 gap-4">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-black text-slate-800 tracking-tight flex items-center gap-3">
                        <i className="fa-solid fa-person-walking-arrow-right text-indigo-600"></i>
                        ระบบลงทะเบียน Walk-in หน้างาน (Reception Kiosk)
                    </h1>
                    <p className="text-sm font-semibold text-slate-500 mt-1">
                        ลงทะเบียนประชาชน ออกบัตรคิวอัตโนมัติ สพร.24 ยะลา
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                    <Link
                        href={`/admin/import-json?tab=applicants&type=${bookingType}${selectedItemId ? `&itemId=${encodeURIComponent(selectedItemId)}` : ""}`}
                        className="flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl text-xs sm:text-sm font-bold transition-all shadow-sm shadow-emerald-500/20"
                    >
                        <i className="fa-solid fa-file-import"></i> นำเข้า JSON
                    </Link>
                    <Link
                        href="/admin/queue"
                        className="flex items-center gap-2 px-4.5 py-2.5 bg-white border border-slate-200 rounded-2xl text-xs sm:text-sm font-bold text-slate-700 hover:bg-slate-50 transition-all shadow-sm"
                    >
                        <i className="fa-solid fa-list-check text-indigo-600"></i> จัดการลำดับคิว
                    </Link>
                </div>
            </div>

            {/* Main Content Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

                {/* LEFT COLUMN: Registration & Queue Issuance Form */}
                <div className="lg:col-span-8 space-y-6">

                    {/* Step 1: Booking Service Selection (Training vs Test) */}
                    <div className="bg-white rounded-3xl border border-slate-100 p-6 shadow-sm">
                        <h2 className="text-base font-black text-slate-800 mb-4 flex items-center gap-2">
                            <span className="w-7 h-7 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center text-xs font-black">1</span>
                            เลือกประเภทบริการที่ต้องการเข้ารับบริการ
                        </h2>

                        {/* Service Type Switcher */}
                        <div className="grid grid-cols-2 gap-3 mb-5">
                            <button
                                type="button"
                                onClick={() => setBookingType("training")}
                                className={`p-4 rounded-2xl border-2 flex items-center gap-3.5 transition-all text-left ${
                                    bookingType === "training"
                                        ? "border-blue-500 bg-blue-50/60 text-blue-900 shadow-sm"
                                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                                }`}
                            >
                                <div className={`w-11 h-11 rounded-xl flex items-center justify-center text-lg shrink-0 ${
                                    bookingType === "training" ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-500"
                                }`}>
                                    <i className="fa-solid fa-graduation-cap"></i>
                                </div>
                                <div>
                                    <p className="font-extrabold text-sm sm:text-base">ฝึกอบรมพัฒนาทักษะ</p>
                                    <p className="text-xs text-slate-500 mt-0.5">คอร์สฝึกอบรมฝีมือแรงงาน</p>
                                </div>
                            </button>

                            <button
                                type="button"
                                onClick={() => setBookingType("test")}
                                className={`p-4 rounded-2xl border-2 flex items-center gap-3.5 transition-all text-left ${
                                    bookingType === "test"
                                        ? "border-indigo-500 bg-indigo-50/60 text-indigo-900 shadow-sm"
                                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                                }`}
                            >
                                <div className={`w-11 h-11 rounded-xl flex items-center justify-center text-lg shrink-0 ${
                                    bookingType === "test" ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-500"
                                }`}>
                                    <i className="fa-solid fa-clipboard-check"></i>
                                </div>
                                <div>
                                    <p className="font-extrabold text-sm sm:text-base">ทดสอบมาตรฐานฝีมือ</p>
                                    <p className="text-xs text-slate-500 mt-0.5">การประเมินและทดสอบมาตรฐาน</p>
                                </div>
                            </button>
                        </div>

                        {/* Item Dropdown Selection */}
                        {loadingMaster ? (
                            <div className="py-4 text-center text-xs text-slate-400">
                                <span className="loading loading-spinner loading-xs mr-2"></span> กำลังโหลดรายการ...
                            </div>
                        ) : bookingType === "training" ? (
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1.5">เลือกหลักสูตรการฝึกอบรม</label>
                                <select
                                    value={selectedItemId}
                                    onChange={(e) => setSelectedItemId(e.target.value)}
                                    className="w-full px-4 py-3 rounded-2xl border border-slate-200 bg-slate-50 text-slate-800 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-blue-400/30"
                                >
                                    <option value="">
                                        {courses.length === 0
                                            ? "— ยังไม่มีหลักสูตรเปิดรับ (ลงทะเบียนสมาชิกอย่างเดียว) —"
                                            : "— ข้ามการจองคิว (ลงทะเบียนสมาชิกอย่างเดียว) —"}
                                    </option>
                                    {courses.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.courseName} ({c.durationDays} วัน | ว่าง {c.maxSeats - c.currentQueue}/{c.maxSeats} ที่นั่ง)
                                        </option>
                                    ))}
                                </select>
                            </div>
                        ) : (
                            <div>
                                <label className="block text-xs font-bold text-slate-700 mb-1.5">เลือกสาขาการทดสอบมาตรฐาน</label>
                                <select
                                    value={selectedItemId}
                                    onChange={(e) => setSelectedItemId(e.target.value)}
                                    className="w-full px-4 py-3 rounded-2xl border border-slate-200 bg-slate-50 text-slate-800 text-sm font-bold focus:outline-none focus:ring-2 focus:ring-indigo-400/30"
                                >
                                    <option value="">
                                        {branches.length === 0
                                            ? "— ยังไม่มีสาขาเปิดรับ (ลงทะเบียนสมาชิกอย่างเดียว) —"
                                            : "— ข้ามการจองคิว (ลงทะเบียนสมาชิกอย่างเดียว) —"}
                                    </option>
                                    {branches.map((b) => (
                                        <option key={b.id} value={b.id}>
                                            {b.branchName} ({b.levels})
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}
                    </div>

                    {/* Step 2: Member Search & Registration */}
                    <div className="bg-white rounded-3xl border border-slate-100 p-6 shadow-sm">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-4 gap-2">
                            <h2 className="text-base font-black text-slate-800 flex items-center gap-2">
                                <span className="w-7 h-7 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center text-xs font-black">2</span>
                                ข้อมูลผู้เข้ารับบริการ (ค้นหาบัญชีเก่า หรือ ลงทะเบียนใหม่)
                            </h2>
                        </div>

                        {/* Search Bar for Existing Member */}
                        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 mb-5">
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                                <label className="text-xs font-bold text-slate-700">🔍 ค้นหาผู้สมัครเดิมด้วย เบอร์โทร หรือ บัตรประชาชน</label>
                                <SmartCardStatusBadge
                                    onOpenSetup={() => setShowCardSetupModal(true)}
                                    refreshKey={showCardSetupModal}
                                />
                            </div>
                            <div className="flex flex-wrap gap-2">
                                <input
                                    type="text"
                                    placeholder="พิมพ์เบอร์โทร หรือ เลขบัตรประชาชน 13 หลัก..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    onKeyDown={(e) => e.key === "Enter" && handleSearchUser()}
                                    className="flex-1 min-w-[200px] px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-400/30 font-medium"
                                />
                                <button
                                    type="button"
                                    onClick={handleReadSmartCard}
                                    disabled={readingCard || searching}
                                    className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold transition-all shadow-sm flex items-center gap-1.5"
                                    title="อ่านข้อมูลจากเครื่องเสียบบัตร (Windows / Android OTG)"
                                >
                                    <i className={`fa-solid ${readingCard ? "fa-spinner fa-spin" : "fa-id-card-clip"}`}></i>
                                    <span>{readingCard ? "กำลังอ่าน..." : "เสียบบัตรประชาชน"}</span>
                                </button>
                                <ThaiIdOcrButton
                                    onScanned={(draft) => applyCardDraft(draft)}
                                    disabled={readingCard || searching}
                                />
                                <button
                                    type="button"
                                    onClick={handleSearchUser}
                                    disabled={searching || readingCard}
                                    className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition-all shadow-sm flex items-center gap-2"
                                >
                                    {searching ? <span className="loading loading-spinner loading-xs"></span> : <i className="fa-solid fa-magnifying-glass"></i>}
                                    ค้นหา
                                </button>
                            </div>

                            {/* Found User Banner */}
                            {selectedUser && (
                                <div className="mt-3 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        {toPhotoDataUrl(selectedUser.profileImage) ? (
                                            <img
                                                src={toPhotoDataUrl(selectedUser.profileImage)!}
                                                alt={selectedUser.fullName}
                                                className="w-12 h-14 rounded-xl object-cover border border-emerald-300 shadow-sm bg-white shrink-0"
                                            />
                                        ) : (
                                            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white font-bold flex items-center justify-center text-sm shadow-sm shrink-0">
                                                {selectedUser.fullName.charAt(0)}
                                            </div>
                                        )}
                                        <div>
                                            <p className="font-extrabold text-slate-900 text-sm">{selectedUser.fullName}</p>
                                            <p className="text-xs text-slate-600 font-medium">โทร: {selectedUser.phoneNumber} | บัตรประชาชน: {selectedUser.citizenId || "—"}</p>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setSelectedUser(null)}
                                        className="text-xs text-rose-600 font-bold hover:underline"
                                    >
                                        ล้างการเลือก
                                    </button>
                                </div>
                            )}

                            {/* Smart Card Photo Preview Banner (New Member from Card) */}
                            {!selectedUser && cardDraft && (
                                <div className="mt-3 p-3.5 rounded-xl bg-blue-50/80 border border-blue-200 flex items-center justify-between gap-3">
                                    <div className="flex items-center gap-3 min-w-0">
                                        {toPhotoDataUrl(cardDraft.profileImage) ? (
                                            <img
                                                src={toPhotoDataUrl(cardDraft.profileImage)!}
                                                alt="ภาพจากบัตรประชาชน"
                                                className="w-14 h-16 rounded-xl object-cover border border-blue-300 shadow-sm bg-white shrink-0"
                                            />
                                        ) : (
                                            <div className="w-12 h-14 rounded-xl bg-blue-600 text-white flex items-center justify-center text-lg shadow-sm shrink-0">
                                                <i className="fa-solid fa-id-card"></i>
                                            </div>
                                        )}
                                        <div className="min-w-0">
                                            <span className="inline-block px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-bold mb-1">
                                                อ่านข้อมูลจากบัตรประชาชนแล้ว
                                            </span>
                                            <p className="font-extrabold text-slate-900 text-sm truncate">
                                                {`${cardDraft.reg_firstname || ""} ${cardDraft.reg_lastname || ""}`.trim() || "—"}
                                            </p>
                                            <p className="text-xs text-slate-600 font-mono">
                                                {cardDraft.reg_citizenid || "—"}
                                            </p>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setCardDraft(null)}
                                        className="text-xs text-slate-500 hover:text-rose-600 font-bold shrink-0"
                                    >
                                        ล้างข้อมูลบัตร
                                    </button>
                                </div>
                            )}
                        </div>

                        {!selectedUser && (
                            <div className="border border-slate-200 rounded-2xl overflow-hidden">
                                <FullMemberEditForm
                                    key={cardDraft?.reg_citizenid || "empty"}
                                    initialData={cardDraft ? { profileJson: JSON.stringify(cardDraft) } : {}}
                                    onSave={handleFullFormSave}
                                    onCancel={() => {
                                        setCardDraft(null);
                                        setSearchQuery("");
                                    }}
                                    saving={submitting}
                                    autoHeight
                                    submitLabel={
                                        bookingType === "test" && selectedItemId
                                            ? "บันทึกและออกบัตรคิวทดสอบ (TST)"
                                            : selectedItemId
                                                ? "บันทึกและลงทะเบียนเข้าอบรม"
                                                : "บันทึกข้อมูลสมาชิกใหม่"
                                    }
                                />
                            </div>
                        )}

                        {selectedUser && (
                            <div className="mt-4">
                                <button
                                    type="button"
                                    onClick={handleExistingUserSubmit}
                                    disabled={submitting}
                                    className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 text-white text-sm font-black transition-all shadow-md shadow-emerald-500/20 active:scale-95 flex items-center justify-center gap-2"
                                >
                                    {submitting ? (
                                        <><span className="loading loading-spinner loading-sm"></span> กำลังบันทึกข้อมูล...</>
                                    ) : bookingType === "test" && selectedItemId ? (
                                        <><i className="fa-solid fa-ticket"></i> ออกบัตรคิวทดสอบ สำหรับสมาชิกนี้ ({selectedUser.fullName})</>
                                    ) : (
                                        <><i className="fa-solid fa-user-check"></i> ลงทะเบียนเข้าอบรม สำหรับสมาชิกนี้ ({selectedUser.fullName})</>
                                    )}
                                </button>
                            </div>
                        )}
                    </div>
                </div>

                {/* RIGHT COLUMN: Issued Ticket / Latest Enrollment Slip View */}
                <div className="lg:col-span-4">
                    <div className="bg-white rounded-3xl border border-slate-100 p-6 shadow-sm sticky top-6 text-center">
                        <h2 className="text-base font-black text-slate-800 mb-4 flex items-center justify-center gap-2">
                            <i className={`fa-solid ${bookingType === "training" ? "fa-user-check text-indigo-600" : "fa-receipt text-indigo-600"}`}></i>
                            {bookingType === "training" ? "ผลการลงทะเบียนล่าสุด" : "บัตรคิว Walk-in ที่ออกล่าสุด"}
                        </h2>

                        {issuedTicket ? (
                            <motion.div
                                initial={{ scale: 0.9, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                className="bg-gradient-to-br from-slate-900 to-slate-800 text-white rounded-3xl p-6 shadow-xl relative overflow-hidden text-left"
                            >
                                <div className="absolute top-0 right-0 p-4 opacity-10">
                                    <i className="fa-solid fa-qrcode text-8xl"></i>
                                </div>

                                <div className="text-center pb-4 border-b border-white/10 mb-4">
                                    <span className="inline-block px-3 py-1 bg-indigo-500/20 text-indigo-300 rounded-full text-xs font-bold border border-indigo-400/30 mb-2">
                                        สพร.24 ยะลา · Walk-in
                                    </span>
                                    <p className="text-xs text-slate-400">
                                        {issuedTicket.ticketCode ? "หมายเลขคิวของคุณ" : "รหัสสมาชิกที่ลงทะเบียน"}
                                    </p>
                                    <p className="text-3xl sm:text-4xl font-black text-amber-400 tracking-wider my-2 font-mono drop-shadow">
                                        {issuedTicket.ticketCode || issuedTicket.user?.memberId || "ลงทะเบียนสำเร็จ"}
                                    </p>
                                    <p className="text-xs text-indigo-200 font-semibold">
                                        {issuedTicket.booking?.itemName || "บันทึกข้อมูลสมาชิกเรียบร้อย (ยังไม่ได้เลือกหลักสูตร)"}
                                    </p>
                                </div>

                                <div className="space-y-2 text-xs mb-6 text-slate-300">
                                    <div className="flex justify-between">
                                        <span className="text-slate-400">ผู้สมัคร:</span>
                                        <span className="font-bold text-white">{issuedTicket.user?.fullName}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-slate-400">เบอร์โทรศัพท์:</span>
                                        <span className="font-mono text-white">{issuedTicket.user?.phoneNumber}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-slate-400">เวลาทำรายการ:</span>
                                        <span className="text-white">{new Date().toLocaleTimeString("th-TH")}</span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-slate-400">สถานะ:</span>
                                        <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                                            {issuedTicket.ticketCode ? "เช็กอินแล้ว" : "ลงทะเบียนแล้ว"}
                                        </span>
                                    </div>
                                </div>

                                <div className="flex gap-2">
                                    {bookingType === "training" || !issuedTicket.ticketCode ? (
                                        <button
                                            type="button"
                                            onClick={async () => {
                                                const tId = toast.loading("กำลังสร้างใบสมัคร PDF...");
                                                try {
                                                    const selectedCourse = courses.find((c) => c.id === (issuedTicket.booking?.itemId || selectedItemId));
                                                    await exportSingleApplicationPdf(
                                                        {
                                                            fullName: issuedTicket.user?.fullName,
                                                            phoneNumber: issuedTicket.user?.phoneNumber,
                                                            idCard: issuedTicket.user?.idCard,
                                                            email: issuedTicket.user?.email,
                                                            profileJson: issuedTicket.user?.profileJson,
                                                        },
                                                        {
                                                            formType: "training",
                                                            department: "สถาบันพัฒนาฝีมือแรงงาน 24 ยะลา",
                                                            coursename: issuedTicket.booking?.itemName || selectedCourse?.courseName || "",
                                                            regist_training: 1,
                                                            regist_training_hours: selectedCourse?.durationDays ? String(selectedCourse.durationDays * 6) : "30",
                                                            fromDate: selectedCourse?.Date || null,
                                                            toDate: selectedCourse?.DateEnd || selectedCourse?.Date || null,
                                                        }
                                                    );
                                                    toast.success("เปิดใบสมัคร PDF สำเร็จ!", { id: tId });
                                                } catch (err: unknown) {
                                                    toast.error(err instanceof Error ? err.message : "สร้าง PDF ไม่สำเร็จ", { id: tId });
                                                }
                                            }}
                                            className="flex-1 py-2.5 rounded-xl bg-rose-500/90 hover:bg-rose-600 text-white font-bold text-xs transition-all flex items-center justify-center gap-1.5 shadow-sm"
                                        >
                                            <i className="fa-solid fa-file-pdf"></i> พิมพ์ใบสมัคร PDF
                                        </button>
                                    ) : (
                                        <>
                                            <button
                                                type="button"
                                                onClick={async () => {
                                                    const tId = toast.loading("กำลังสร้างใบสมัครทดสอบ (F-SDD-01)...");
                                                    try {
                                                        const selectedBranch = branches.find((b) => b.id === (issuedTicket.booking?.itemId || selectedItemId));
                                                        await exportSingleApplicationPdf(
                                                            {
                                                                fullName: issuedTicket.user?.fullName,
                                                                phoneNumber: issuedTicket.user?.phoneNumber,
                                                                idCard: issuedTicket.user?.idCard,
                                                                email: issuedTicket.user?.email,
                                                                profileJson: issuedTicket.user?.profileJson,
                                                            },
                                                            {
                                                                formType: "test",
                                                                department: "สถาบันพัฒนาฝีมือแรงงาน 24 ยะลา",
                                                                coursename: issuedTicket.booking?.itemName || selectedBranch?.branchName || "",
                                                                regist_testing: 1,
                                                                regist_testing_title: issuedTicket.booking?.itemName || selectedBranch?.branchName || "",
                                                                regist_testing_level: selectedBranch?.levels || "",
                                                                fromDate: selectedBranch?.Date || null,
                                                                toDate: selectedBranch?.DateEnd || selectedBranch?.Date || null,
                                                            }
                                                        );
                                                        toast.success("เปิดใบสมัครทดสอบ (F-SDD-01) สำเร็จ!", { id: tId });
                                                    } catch (err: unknown) {
                                                        toast.error(err instanceof Error ? err.message : "สร้าง PDF ไม่สำเร็จ", { id: tId });
                                                    }
                                                }}
                                                className="flex-1 py-2.5 rounded-xl bg-rose-500/90 hover:bg-rose-600 text-white font-bold text-xs transition-all flex items-center justify-center gap-1.5 shadow-sm"
                                            >
                                                <i className="fa-solid fa-file-pdf"></i> ใบสมัคร (F-SDD-01)
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => window.print()}
                                                className="flex-1 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs border border-white/15 transition-all flex items-center justify-center gap-1.5"
                                            >
                                                <i className="fa-solid fa-print"></i> พิมพ์บัตรคิว
                                            </button>
                                        </>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => setIssuedTicket(null)}
                                        className="py-2.5 px-3 rounded-xl bg-white/10 text-slate-300 font-bold text-xs hover:bg-white/20 transition-all"
                                    >
                                        ปิด
                                    </button>
                                </div>
                            </motion.div>
                        ) : (
                            <div className="py-16 text-slate-300 border-2 border-dashed border-slate-200 rounded-3xl p-6">
                                <i className={`fa-solid ${bookingType === "training" ? "fa-file-signature" : "fa-ticket"} text-5xl mb-3 block opacity-30 text-indigo-400`}></i>
                                <p className="text-sm font-bold text-slate-600">
                                    {bookingType === "training" ? "ยังไม่มีการลงทะเบียนล่าสุด" : "ยังไม่มีการออกบัตรคิว"}
                                </p>
                                <p className="text-xs text-slate-400 mt-1">
                                    {bookingType === "training"
                                        ? "กรอกข้อมูลทางด้านซ้ายแล้วกดบันทึก เพื่อพิมพ์ใบสมัคร PDF ได้ทันที"
                                        : "เลือกประเภทบริการและกรอกข้อมูลทางด้านซ้ายเพื่อกดออกบัตรคิว Walk-in"}
                                </p>
                            </div>
                        )}
                    </div>
                </div>

            </div>
            <SmartCardSetupModal
                isOpen={showCardSetupModal}
                onClose={() => setShowCardSetupModal(false)}
                onConnectedAndRetry={handleReadSmartCard}
            />
        </div>
    );
}
