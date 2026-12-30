import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { checkStaffAuth } from "@/lib/auth-guard";
import {
    ImportDuplicateMode,
    isPlainObject,
    NormalizedApplicantRecord,
    normalizeApplicantRecord,
} from "@/lib/dsd-json-import";

export const dynamic = "force-dynamic";

type AllowedInitialStatus = "pending" | "confirmed" | "approved" | "checked_in";
type UserAction = "new" | "duplicate_skip" | "duplicate_update" | "invalid";
type BookingAction = "create" | "skipped_duplicate" | "none";

interface ApplicantRowResult {
    index: number;
    fullName: string;
    phoneNumber: string | null;
    idCard: string | null;
    hasProfileImage: boolean;
    hasSignImage: boolean;
    userAction: UserAction;
    bookingAction: BookingAction;
    queueNumber?: number;
    reason?: string;
    error?: string;
}

function generateRandomCode(length = 8): string {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let result = "";
    const arr = new Uint8Array(length);
    crypto.getRandomValues(arr);
    for (let i = 0; i < length; i++) {
        result += chars[arr[i] % chars.length];
    }
    return result;
}

function generateFallbackPassword(): string {
    return generateRandomCode(8);
}

function resolveBookingDate(isoStr: string): Date {
    if (isoStr) {
        const dt = new Date(isoStr.includes("Z") ? isoStr : `${isoStr}Z`);
        if (!isNaN(dt.getTime()) && dt.getUTCFullYear() >= 1990) {
            return dt;
        }
    }
    return new Date();
}

export async function POST(req: Request) {
    try {
        const { errorResponse } = await checkStaffAuth();
        if (errorResponse) return errorResponse;

        const body = await req.json();
        const bookingType: "training" | "test" | null =
            body?.bookingType === "training" || body?.bookingType === "test"
                ? body.bookingType
                : null;
        if (!bookingType) {
            return NextResponse.json(
                { error: "ประเภทการสมัครต้องเป็น training หรือ test" },
                { status: 400 }
            );
        }

        const itemId = typeof body?.itemId === "string" ? body.itemId.trim() : "";
        const itemNameInput = typeof body?.itemName === "string" ? body.itemName.trim() : "";
        if (!itemId) {
            return NextResponse.json(
                { error: "กรุณาเลือกหลักสูตรฝึกอบรมหรือสาขาทดสอบปลายทาง" },
                { status: 400 }
            );
        }

        const rawItems = Array.isArray(body?.items) ? body.items : [];
        if (rawItems.length === 0) {
            return NextResponse.json(
                { error: "ไม่พบรายชื่อผู้สมัครในคำขอ" },
                { status: 400 }
            );
        }
        const dryRun = body?.dryRun !== false;
        const maxItemsPerReq = dryRun ? 200 : 50;
        if (rawItems.length > maxItemsPerReq) {
            return NextResponse.json(
                {
                    error: dryRun
                        ? "รองรับการตรวจสอบล่วงหน้าสูงสุด 200 รายการต่อไฟล์"
                        : "รองรับสูงสุด 50 รายการต่อ 1 batch (แนะนำ 20 รายการ)",
                },
                { status: 400 }
            );
        }

        const duplicateMode: ImportDuplicateMode =
            body?.duplicateMode === "update" ? "update" : "skip";

        const allowedStatuses: AllowedInitialStatus[] =
            bookingType === "training"
                ? ["confirmed", "pending"]
                : ["approved", "checked_in", "pending"];
        const initialStatus: AllowedInitialStatus = allowedStatuses.includes(
            body?.initialStatus
        )
            ? body.initialStatus
            : allowedStatuses[0];

        // Verify target course / branch exists
        let verifiedItemName = itemNameInput;
        if (bookingType === "training") {
            const course = await prisma.masterCourse.findUnique({
                where: { id: itemId },
                select: { id: true, courseName: true },
            });
            if (!course) {
                return NextResponse.json(
                    { error: "ไม่พบหลักสูตรฝึกอบรมที่เลือกในระบบ" },
                    { status: 404 }
                );
            }
            verifiedItemName = course.courseName;
        } else {
            const branch = await prisma.masterBranch.findUnique({
                where: { id: itemId },
                select: { id: true, branchName: true },
            });
            if (!branch) {
                return NextResponse.json(
                    { error: "ไม่พบสาขาทดสอบที่เลือกในระบบ" },
                    { status: 404 }
                );
            }
            verifiedItemName = branch.branchName;
        }

        // Normalize all items (zero PII logged)
        const offset = Number.isInteger(body?.offset) ? Number(body.offset) : 0;
        const normalized: NormalizedApplicantRecord[] = rawItems.map((raw: unknown, i: number) => {
            if (!isPlainObject(raw)) {
                return {
                    index: offset + i,
                    fullName: "",
                    phoneNumber: null,
                    idCard: null,
                    email: null,
                    birthDateIso: "",
                    registDateIso: "",
                    profileJson: "{}",
                    hasProfileImage: false,
                    hasSignImage: false,
                    isValid: false,
                    reason: "รูปแบบรายการไม่ใช่ Object",
                };
            }
            return normalizeApplicantRecord(raw, offset + i);
        });

        // Batch query existing users by idCard / phoneNumber / email
        const idCards = Array.from(
            new Set(normalized.map((r) => r.idCard).filter((v): v is string => Boolean(v)))
        );
        const phones = Array.from(
            new Set(
                normalized.map((r) => r.phoneNumber).filter((v): v is string => Boolean(v))
            )
        );
        const emails = Array.from(
            new Set(normalized.map((r) => r.email).filter((v): v is string => Boolean(v)))
        );

        const orFilters: Array<Record<string, unknown>> = [];
        if (idCards.length > 0) orFilters.push({ idCard: { in: idCards } });
        if (phones.length > 0) orFilters.push({ phoneNumber: { in: phones } });
        if (emails.length > 0) orFilters.push({ email: { in: emails } });

        const [existingUsers, existingBookings] = await Promise.all([
            orFilters.length > 0
                ? prisma.user.findMany({
                      where: { OR: orFilters },
                      select: {
                          id: true,
                          fullName: true,
                          phoneNumber: true,
                          idCard: true,
                          email: true,
                      },
                  })
                : Promise.resolve([]),
            prisma.queueBooking.findMany({
                where: {
                    bookingType,
                    itemId,
                },
                select: {
                    userId: true,
                    status: true,
                    queueNumber: true,
                },
            }),
        ]);

        const byIdCard = new Map<string, (typeof existingUsers)[number]>();
        const byPhone = new Map<string, (typeof existingUsers)[number]>();
        const byEmailOwner = new Map<string, string>();

        for (const u of existingUsers) {
            if (u.idCard) byIdCard.set(u.idCard, u);
            if (u.phoneNumber) byPhone.set(u.phoneNumber, u);
            if (u.email) byEmailOwner.set(u.email.toLowerCase(), u.id);
        }

        const bookedUserIds = new Set<string>();
        let maxQueueNumber = 0;
        for (const b of existingBookings) {
            if (b.status !== "cancelled") {
                bookedUserIds.add(b.userId);
            }
            if (b.queueNumber > maxQueueNumber) {
                maxQueueNumber = b.queueNumber;
            }
        }

        const rows: ApplicantRowResult[] = [];
        const summary = {
            total: normalized.length,
            usersCreated: 0,
            usersUpdated: 0,
            usersSkipped: 0,
            bookingsCreated: 0,
            bookingsSkipped: 0,
            invalid: 0,
            failed: 0,
        };

        // Track unique keys created inside this batch (for dry-run accuracy too)
        const batchIdCardToUserId = new Map<string, string>();
        const batchPhoneToUserId = new Map<string, string>();

        for (const rec of normalized) {
            if (!rec.isValid) {
                summary.invalid++;
                rows.push({
                    index: rec.index,
                    fullName: rec.fullName,
                    phoneNumber: rec.phoneNumber,
                    idCard: rec.idCard,
                    hasProfileImage: rec.hasProfileImage,
                    hasSignImage: rec.hasSignImage,
                    userAction: "invalid",
                    bookingAction: "none",
                    reason: rec.reason || "ข้อมูลไม่ครบถ้วน",
                });
                continue;
            }

            // Match existing user: idCard takes precedence over phoneNumber
            const existingUser =
                (rec.idCard && byIdCard.get(rec.idCard)) ||
                (rec.phoneNumber && byPhone.get(rec.phoneNumber)) ||
                null;

            // Detect duplicates within the same batch
            const syntheticBatchKey =
                (rec.idCard && batchIdCardToUserId.get(rec.idCard)) ||
                (rec.phoneNumber && batchPhoneToUserId.get(rec.phoneNumber)) ||
                null;

            if (existingUser) {
                let userAction: UserAction = "duplicate_skip";
                let reason = "พบสมาชิกเดิมในระบบ (ข้ามการแก้โปรไฟล์)";
                const alreadyBooked = bookedUserIds.has(existingUser.id);
                let bookingAction: BookingAction = alreadyBooked
                    ? "skipped_duplicate"
                    : "create";
                let assignedQueueNumber: number | undefined;

                // Safe unique email check
                const emailKey = rec.email ? rec.email.toLowerCase() : null;
                const emailTakenByOther = Boolean(
                    emailKey &&
                        byEmailOwner.has(emailKey) &&
                        byEmailOwner.get(emailKey) !== existingUser.id
                );

                // Safe unique phone/idCard check when updating
                const safePhoneUpdate =
                    !existingUser.phoneNumber &&
                    rec.phoneNumber &&
                    !byPhone.has(rec.phoneNumber)
                        ? rec.phoneNumber
                        : undefined;
                const safeIdCardUpdate =
                    !existingUser.idCard &&
                    rec.idCard &&
                    !byIdCard.has(rec.idCard)
                        ? rec.idCard
                        : undefined;

                if (duplicateMode === "update") {
                    userAction = "duplicate_update";
                    reason = alreadyBooked
                        ? "อัปเดตโปรไฟล์เดิม (ข้ามการจองซ้ำ)"
                        : "อัปเดตโปรไฟล์เดิมและเพิ่มใบสมัคร";

                    if (!dryRun) {
                        try {
                            await prisma.user.update({
                                where: { id: existingUser.id },
                                data: {
                                    fullName: rec.fullName,
                                    profileJson: rec.profileJson,
                                    ...(safePhoneUpdate ? { phoneNumber: safePhoneUpdate } : {}),
                                    ...(safeIdCardUpdate ? { idCard: safeIdCardUpdate } : {}),
                                    ...(!existingUser.email && rec.email && !emailTakenByOther
                                        ? { email: rec.email }
                                        : {}),
                                },
                            });
                            if (safePhoneUpdate) byPhone.set(safePhoneUpdate, existingUser);
                            if (safeIdCardUpdate) byIdCard.set(safeIdCardUpdate, existingUser);
                            if (!existingUser.email && rec.email && !emailTakenByOther && emailKey) {
                                byEmailOwner.set(emailKey, existingUser.id);
                            }
                            summary.usersUpdated++;
                        } catch {
                            summary.failed++;
                            rows.push({
                                index: rec.index,
                                fullName: rec.fullName,
                                phoneNumber: rec.phoneNumber,
                                idCard: rec.idCard,
                                hasProfileImage: rec.hasProfileImage,
                                hasSignImage: rec.hasSignImage,
                                userAction: "invalid",
                                bookingAction: "none",
                                error: "อัปเดตข้อมูลสมาชิกเดิมไม่สำเร็จ",
                            });
                            continue;
                        }
                    } else {
                        summary.usersUpdated++;
                    }
                } else {
                    summary.usersSkipped++;
                    if (alreadyBooked) {
                        reason = "พบสมาชิกเดิมและมีการจองหลักสูตร/สาขานี้แล้ว";
                    }
                }

                if (alreadyBooked) {
                    summary.bookingsSkipped++;
                } else {
                    assignedQueueNumber = bookingType === "test" ? ++maxQueueNumber : 0;
                    if (!dryRun) {
                        try {
                            await prisma.queueBooking.create({
                                data: {
                                    userId: existingUser.id,
                                    bookingType,
                                    itemId,
                                    itemName: verifiedItemName,
                                    status: initialStatus,
                                    queueNumber: assignedQueueNumber,
                                    bookingDate: resolveBookingDate(rec.registDateIso),
                                },
                            });
                            bookedUserIds.add(existingUser.id);
                            summary.bookingsCreated++;
                        } catch {
                            bookingAction = "none";
                            assignedQueueNumber = undefined;
                            summary.failed++;
                        }
                    } else {
                        bookedUserIds.add(existingUser.id);
                        summary.bookingsCreated++;
                    }
                }

                rows.push({
                    index: rec.index,
                    fullName: rec.fullName,
                    phoneNumber: rec.phoneNumber,
                    idCard: rec.idCard,
                    hasProfileImage: rec.hasProfileImage,
                    hasSignImage: rec.hasSignImage,
                    userAction,
                    bookingAction,
                    queueNumber: assignedQueueNumber,
                    reason,
                });
                continue;
            }

            // Duplicate new person inside the same batch (dry-run protection)
            if (syntheticBatchKey) {
                summary.usersSkipped++;
                summary.bookingsSkipped++;
                rows.push({
                    index: rec.index,
                    fullName: rec.fullName,
                    phoneNumber: rec.phoneNumber,
                    idCard: rec.idCard,
                    hasProfileImage: rec.hasProfileImage,
                    hasSignImage: rec.hasSignImage,
                    userAction: "duplicate_skip",
                    bookingAction: "skipped_duplicate",
                    reason: "รายการซ้ำกับแถวก่อนหน้าในไฟล์เดียวกัน",
                });
                continue;
            }

            // Brand new user + new booking
            const emailKey = rec.email ? rec.email.toLowerCase() : null;
            const safeEmail = emailKey && !byEmailOwner.has(emailKey) ? rec.email : null;
            const assignedQueueNumber = bookingType === "test" ? ++maxQueueNumber : 0;
            const tempKey = `tmp-${rec.index}`;

            if (dryRun) {
                if (rec.idCard) batchIdCardToUserId.set(rec.idCard, tempKey);
                if (rec.phoneNumber) batchPhoneToUserId.set(rec.phoneNumber, tempKey);
                if (safeEmail && emailKey) byEmailOwner.set(emailKey, tempKey);
                summary.usersCreated++;
                summary.bookingsCreated++;
                rows.push({
                    index: rec.index,
                    fullName: rec.fullName,
                    phoneNumber: rec.phoneNumber,
                    idCard: rec.idCard,
                    hasProfileImage: rec.hasProfileImage,
                    hasSignImage: rec.hasSignImage,
                    userAction: "new",
                    bookingAction: "create",
                    queueNumber: assignedQueueNumber,
                    reason:
                        rec.email && !safeEmail
                            ? "เพิ่มสมาชิกใหม่ (ข้ามอีเมลที่ซ้ำกับผู้อื่น)"
                            : "เพิ่มสมาชิกใหม่และใบสมัคร",
                });
                continue;
            }

            try {
                const defaultPass =
                    rec.idCard && rec.idCard.length >= 6
                        ? rec.idCard.slice(-6)
                        : rec.phoneNumber && rec.phoneNumber.length >= 6
                          ? rec.phoneNumber.slice(-6)
                          : generateFallbackPassword();

                const passwordHash = await bcrypt.hash(defaultPass, 10);
                const memberId = `IMP-${generateRandomCode(8)}`;

                const createdUser = await prisma.user.create({
                    data: {
                        fullName: rec.fullName,
                        phoneNumber: rec.phoneNumber || null,
                        idCard: rec.idCard || null,
                        email: safeEmail || null,
                        passwordHash,
                        role: "member",
                        memberId,
                        profileJson: rec.profileJson,
                        status: "active",
                    },
                    select: {
                        id: true,
                        fullName: true,
                        phoneNumber: true,
                        idCard: true,
                        email: true,
                    },
                });

                if (createdUser.idCard) {
                    byIdCard.set(createdUser.idCard, createdUser);
                    batchIdCardToUserId.set(createdUser.idCard, createdUser.id);
                }
                if (createdUser.phoneNumber) {
                    byPhone.set(createdUser.phoneNumber, createdUser);
                    batchPhoneToUserId.set(createdUser.phoneNumber, createdUser.id);
                }
                if (createdUser.email) {
                    byEmailOwner.set(createdUser.email.toLowerCase(), createdUser.id);
                }

                await prisma.queueBooking.create({
                    data: {
                        userId: createdUser.id,
                        bookingType,
                        itemId,
                        itemName: verifiedItemName,
                        status: initialStatus,
                        queueNumber: assignedQueueNumber,
                        bookingDate: resolveBookingDate(rec.registDateIso),
                    },
                });
                bookedUserIds.add(createdUser.id);

                summary.usersCreated++;
                summary.bookingsCreated++;
                rows.push({
                    index: rec.index,
                    fullName: rec.fullName,
                    phoneNumber: rec.phoneNumber,
                    idCard: rec.idCard,
                    hasProfileImage: rec.hasProfileImage,
                    hasSignImage: rec.hasSignImage,
                    userAction: "new",
                    bookingAction: "create",
                    queueNumber: assignedQueueNumber,
                    reason:
                        rec.email && !safeEmail
                            ? "เพิ่มสมาชิกใหม่สำเร็จ (ข้ามอีเมลซ้ำ)"
                            : "เพิ่มสมาชิกใหม่และใบสมัครสำเร็จ",
                });
            } catch {
                summary.failed++;
                rows.push({
                    index: rec.index,
                    fullName: rec.fullName,
                    phoneNumber: rec.phoneNumber,
                    idCard: rec.idCard,
                    hasProfileImage: rec.hasProfileImage,
                    hasSignImage: rec.hasSignImage,
                    userAction: "invalid",
                    bookingAction: "none",
                    error: "บันทึกสมาชิกหรือใบสมัครไม่สำเร็จ (อาจมีข้อมูลซ้ำซ้อน)",
                });
            }
        }

        // Sync MasterCourse.currentQueue after real training import
        if (!dryRun && bookingType === "training" && summary.bookingsCreated > 0) {
            try {
                const activeCount = await prisma.queueBooking.count({
                    where: {
                        bookingType: "training",
                        itemId,
                        status: { not: "cancelled" },
                    },
                });
                await prisma.masterCourse.update({
                    where: { id: itemId },
                    data: { currentQueue: activeCount },
                });
            } catch {
                // Non-fatal counter sync warning
            }
        }

        console.log(
            `[import-json/applicants] dryRun=${dryRun} type=${bookingType} mode=${duplicateMode} total=${summary.total} usersCreated=${summary.usersCreated} usersUpdated=${summary.usersUpdated} bookingsCreated=${summary.bookingsCreated} bookingsSkipped=${summary.bookingsSkipped} invalid=${summary.invalid} failed=${summary.failed}`
        );

        return NextResponse.json({
            success: true,
            dryRun,
            itemName: verifiedItemName,
            summary,
            rows,
        });
    } catch (error) {
        console.error(
            "[import-json/applicants] Error:",
            error instanceof Error ? error.message : "unknown error"
        );
        return NextResponse.json(
            { error: "เกิดข้อผิดพลาดในการนำเข้ารายชื่อผู้สมัคร" },
            { status: 500 }
        );
    }
}
