import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkStaffAuth } from "@/lib/auth-guard";
import {
    ImportDuplicateMode,
    isPlainObject,
    normalizeMasterRecord,
    normalizeNameKey,
} from "@/lib/dsd-json-import";

export const dynamic = "force-dynamic";

type RowAction = "new" | "duplicate_skip" | "duplicate_update" | "invalid";

interface MasterImportRowResult {
    index: number;
    type: "training" | "test";
    name: string;
    dateStart: string;
    dateEnd: string;
    durationDays: number;
    levels: string;
    maxSeats: number;
    locationName: string;
    action: RowAction;
    reason?: string;
    id?: string;
    error?: string;
}

export async function POST(req: Request) {
    try {
        const { errorResponse } = await checkStaffAuth();
        if (errorResponse) return errorResponse;

        const body = await req.json();
        const rawItems = Array.isArray(body?.items) ? body.items : [];
        if (rawItems.length === 0) {
            return NextResponse.json(
                { error: "ไม่พบรายการข้อมูลหลักสูตร/สาขาในคำขอ" },
                { status: 400 }
            );
        }
        if (rawItems.length > 200) {
            return NextResponse.json(
                { error: "รองรับสูงสุด 200 รายการต่อครั้ง กรุณาแบ่งไฟล์นำเข้า" },
                { status: 400 }
            );
        }

        const dryRun = body?.dryRun !== false;
        const duplicateMode: ImportDuplicateMode =
            body?.duplicateMode === "update" ? "update" : "skip";
        const defaultMaxSeats =
            Number.isFinite(Number(body?.defaultMaxSeats)) && Number(body?.defaultMaxSeats) > 0
                ? Math.floor(Number(body.defaultMaxSeats))
                : 20;
        const defaultLocation =
            typeof body?.defaultLocation === "string" ? body.defaultLocation.trim() : "";
        const filterType: "all" | "training" | "test" =
            body?.filterType === "training" || body?.filterType === "test"
                ? body.filterType
                : "all";

        const [existingCourses, existingBranches] = await Promise.all([
            prisma.masterCourse.findMany({
                select: { id: true, courseName: true },
            }),
            prisma.masterBranch.findMany({
                select: { id: true, branchName: true },
            }),
        ]);

        const courseMap = new Map<string, string>();
        for (const c of existingCourses) {
            courseMap.set(normalizeNameKey(c.courseName), c.id);
        }

        const branchMap = new Map<string, string>();
        for (const b of existingBranches) {
            branchMap.set(normalizeNameKey(b.branchName), b.id);
        }

        const seenInFile = new Set<string>();
        const rows: MasterImportRowResult[] = [];

        const summary = {
            total: 0,
            created: 0,
            updated: 0,
            skipped: 0,
            invalid: 0,
            failed: 0,
        };

        for (let i = 0; i < rawItems.length; i++) {
            const raw = rawItems[i];
            if (!isPlainObject(raw)) {
                summary.total++;
                summary.invalid++;
                rows.push({
                    index: i,
                    type: "training",
                    name: "",
                    dateStart: "",
                    dateEnd: "",
                    durationDays: 1,
                    levels: "1",
                    maxSeats: defaultMaxSeats,
                    locationName: defaultLocation,
                    action: "invalid",
                    reason: "รูปแบบรายการไม่ใช่ Object",
                });
                continue;
            }

            const rec = normalizeMasterRecord(raw, i, {
                defaultMaxSeats,
                defaultLocation,
            });

            if (filterType !== "all" && rec.type !== filterType) {
                continue;
            }

            summary.total++;

            if (!rec.isValid) {
                summary.invalid++;
                rows.push({
                    index: i,
                    type: rec.type,
                    name: rec.name,
                    dateStart: rec.dateStart,
                    dateEnd: rec.dateEnd,
                    durationDays: rec.durationDays,
                    levels: rec.levels,
                    maxSeats: rec.maxSeats,
                    locationName: rec.locationName,
                    action: "invalid",
                    reason: rec.reason || "ข้อมูลไม่ครบถ้วน",
                });
                continue;
            }

            const key = normalizeNameKey(rec.name);
            const fileKey = `${rec.type}:${key}`;
            if (seenInFile.has(fileKey)) {
                summary.skipped++;
                rows.push({
                    index: i,
                    type: rec.type,
                    name: rec.name,
                    dateStart: rec.dateStart,
                    dateEnd: rec.dateEnd,
                    durationDays: rec.durationDays,
                    levels: rec.levels,
                    maxSeats: rec.maxSeats,
                    locationName: rec.locationName,
                    action: "duplicate_skip",
                    reason: "รายการซ้ำกันภายในไฟล์เดียวกัน",
                });
                continue;
            }
            seenInFile.add(fileKey);

            const targetMap = rec.type === "training" ? courseMap : branchMap;
            const existingId = targetMap.get(key);

            if (existingId) {
                if (duplicateMode === "skip") {
                    summary.skipped++;
                    rows.push({
                        index: i,
                        type: rec.type,
                        name: rec.name,
                        dateStart: rec.dateStart,
                        dateEnd: rec.dateEnd,
                        durationDays: rec.durationDays,
                        levels: rec.levels,
                        maxSeats: rec.maxSeats,
                        locationName: rec.locationName,
                        action: "duplicate_skip",
                        reason: "มีชื่อรายการนี้ในระบบแล้ว",
                        id: existingId,
                    });
                    continue;
                }

                // update mode
                if (dryRun) {
                    summary.updated++;
                    rows.push({
                        index: i,
                        type: rec.type,
                        name: rec.name,
                        dateStart: rec.dateStart,
                        dateEnd: rec.dateEnd,
                        durationDays: rec.durationDays,
                        levels: rec.levels,
                        maxSeats: rec.maxSeats,
                        locationName: rec.locationName,
                        action: "duplicate_update",
                        reason: "จะอัปเดตข้อมูลทับรายการเดิม",
                        id: existingId,
                    });
                    continue;
                }

                try {
                    if (rec.type === "training") {
                        await prisma.masterCourse.update({
                            where: { id: existingId },
                            data: {
                                durationDays: rec.durationDays,
                                maxSeats: rec.maxSeats,
                                ...(rec.dateStart ? { Date: rec.dateStart } : {}),
                                ...(rec.dateEnd ? { DateEnd: rec.dateEnd } : {}),
                                ...(rec.locationName ? { LocationName: rec.locationName } : {}),
                            },
                        });
                    } else {
                        await prisma.masterBranch.update({
                            where: { id: existingId },
                            data: {
                                levels: rec.levels,
                                maxQueue: rec.maxSeats,
                                ...(rec.dateStart ? { Date: rec.dateStart } : {}),
                                ...(rec.dateEnd ? { DateEnd: rec.dateEnd } : {}),
                                ...(rec.locationName ? { LocationName: rec.locationName } : {}),
                            },
                        });
                    }
                    summary.updated++;
                    rows.push({
                        index: i,
                        type: rec.type,
                        name: rec.name,
                        dateStart: rec.dateStart,
                        dateEnd: rec.dateEnd,
                        durationDays: rec.durationDays,
                        levels: rec.levels,
                        maxSeats: rec.maxSeats,
                        locationName: rec.locationName,
                        action: "duplicate_update",
                        reason: "อัปเดตข้อมูลเดิมสำเร็จ",
                        id: existingId,
                    });
                } catch {
                    summary.failed++;
                    rows.push({
                        index: i,
                        type: rec.type,
                        name: rec.name,
                        dateStart: rec.dateStart,
                        dateEnd: rec.dateEnd,
                        durationDays: rec.durationDays,
                        levels: rec.levels,
                        maxSeats: rec.maxSeats,
                        locationName: rec.locationName,
                        action: "invalid",
                        error: "อัปเดตฐานข้อมูลไม่สำเร็จ",
                        id: existingId,
                    });
                }
                continue;
            }

            // New record
            if (dryRun) {
                summary.created++;
                rows.push({
                    index: i,
                    type: rec.type,
                    name: rec.name,
                    dateStart: rec.dateStart,
                    dateEnd: rec.dateEnd,
                    durationDays: rec.durationDays,
                    levels: rec.levels,
                    maxSeats: rec.maxSeats,
                    locationName: rec.locationName,
                    action: "new",
                });
                continue;
            }

            try {
                if (rec.type === "training") {
                    const created = await prisma.masterCourse.create({
                        data: {
                            courseName: rec.name,
                            durationDays: rec.durationDays,
                            maxSeats: rec.maxSeats,
                            Date: rec.dateStart || null,
                            DateEnd: rec.dateEnd || null,
                            LocationName: rec.locationName || null,
                            status: "active",
                        },
                        select: { id: true },
                    });
                    courseMap.set(key, created.id);
                    summary.created++;
                    rows.push({
                        index: i,
                        type: rec.type,
                        name: rec.name,
                        dateStart: rec.dateStart,
                        dateEnd: rec.dateEnd,
                        durationDays: rec.durationDays,
                        levels: rec.levels,
                        maxSeats: rec.maxSeats,
                        locationName: rec.locationName,
                        action: "new",
                        reason: "เพิ่มหลักสูตรใหม่สำเร็จ",
                        id: created.id,
                    });
                } else {
                    const created = await prisma.masterBranch.create({
                        data: {
                            branchName: rec.name,
                            levels: rec.levels,
                            maxQueue: rec.maxSeats,
                            Date: rec.dateStart || null,
                            DateEnd: rec.dateEnd || null,
                            LocationName: rec.locationName || null,
                            status: "active",
                        },
                        select: { id: true },
                    });
                    branchMap.set(key, created.id);
                    summary.created++;
                    rows.push({
                        index: i,
                        type: rec.type,
                        name: rec.name,
                        dateStart: rec.dateStart,
                        dateEnd: rec.dateEnd,
                        durationDays: rec.durationDays,
                        levels: rec.levels,
                        maxSeats: rec.maxSeats,
                        locationName: rec.locationName,
                        action: "new",
                        reason: "เพิ่มสาขาทดสอบใหม่สำเร็จ",
                        id: created.id,
                    });
                }
            } catch {
                summary.failed++;
                rows.push({
                    index: i,
                    type: rec.type,
                    name: rec.name,
                    dateStart: rec.dateStart,
                    dateEnd: rec.dateEnd,
                    durationDays: rec.durationDays,
                    levels: rec.levels,
                    maxSeats: rec.maxSeats,
                    locationName: rec.locationName,
                    action: "invalid",
                    error: "บันทึกข้อมูลลงฐานข้อมูลไม่สำเร็จ",
                });
            }
        }

        console.log(
            `[import-json/master] dryRun=${dryRun} mode=${duplicateMode} total=${summary.total} created=${summary.created} updated=${summary.updated} skipped=${summary.skipped} invalid=${summary.invalid} failed=${summary.failed}`
        );

        return NextResponse.json({
            success: true,
            dryRun,
            summary,
            rows,
        });
    } catch (error) {
        console.error(
            "[import-json/master] Error:",
            error instanceof Error ? error.message : "unknown error"
        );
        return NextResponse.json(
            { error: "เกิดข้อผิดพลาดในการนำเข้าหลักสูตร/สาขา" },
            { status: 500 }
        );
    }
}
