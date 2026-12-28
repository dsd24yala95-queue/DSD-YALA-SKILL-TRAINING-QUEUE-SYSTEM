import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth-session";
import { authOptions } from "@/lib/auth-options";
import { STAFF_ROLES, hasStaffPermission } from "@/lib/auth-guard";
import { getBangkokDayRange } from "@/lib/date-utils";
import { pushMessage } from "@/lib/services/line-service";
import {
    getTestingPaymentConfig,
    verifySlipVerificationToken,
    SlipTokenPayload,
} from "@/lib/testing-payment";

export async function GET(req: Request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            return NextResponse.json({ error: "Unauthorized — กรุณาเข้าสู่ระบบก่อนดำเนินการ" }, { status: 401 });
        }

        const isStaff = hasStaffPermission(session.user.role);
        const { searchParams } = new URL(req.url);
        const userId = searchParams.get("userId");

        if (!isStaff) {
            const bookings = await prisma.queueBooking.findMany({
                where: { userId: session.user.id },
                orderBy: { createdAt: "desc" }
            });
            return NextResponse.json(bookings);
        }

        const bookings = userId
            ? await prisma.queueBooking.findMany({
                where: { userId },
                orderBy: { createdAt: "desc" }
            })
            : await prisma.queueBooking.findMany({
                orderBy: { createdAt: "desc" }
            });
        
        return NextResponse.json(bookings);
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function POST(req: Request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            return NextResponse.json({ error: "Unauthorized — กรุณาเข้าสู่ระบบก่อนทำรายการจอง" }, { status: 401 });
        }

        const body = await req.json();
        const { userId, bookingType, itemId, itemName, slipVerificationToken } = body;

        // Input validation
        if (!userId || typeof userId !== "string") {
            return NextResponse.json({ error: "กรุณาระบุ ID ผู้ใช้งาน" }, { status: 400 });
        }
        if (!bookingType || !["training", "test"].includes(bookingType)) {
            return NextResponse.json({ error: "ประเภทการจองต้องเป็น training หรือ test" }, { status: 400 });
        }
        if (!itemId || typeof itemId !== "string" || !itemName || typeof itemName !== "string") {
            return NextResponse.json({ error: "กรุณาระบุข้อมูลหลักสูตร/สาขาให้ครบถ้วน" }, { status: 400 });
        }

        const isStaff = hasStaffPermission(session.user.role);
        if (!isStaff && session.user.id !== userId) {
            return NextResponse.json({ error: "Forbidden — คุณสามารถจองคิวได้เฉพาะบัญชีของคุณเองเท่านั้น" }, { status: 403 });
        }

        // Verify payment slip token for non-staff skill testing bookings when fee > 0
        let verifiedSlip: SlipTokenPayload | null = null;
        if (bookingType === "test") {
            const paymentConfig = await getTestingPaymentConfig();
            if (slipVerificationToken && typeof slipVerificationToken === "string") {
                const parsedToken = await verifySlipVerificationToken(slipVerificationToken);
                if (!parsedToken) {
                    return NextResponse.json(
                        { error: "ผลการตรวจสอบสลิปหมดอายุหรือไม่ถูกต้อง กรุณาตรวจสอบสลิปใหม่อีกครั้ง" },
                        { status: 400 }
                    );
                }
                if (parsedToken.userId !== userId || parsedToken.branchId !== itemId) {
                    return NextResponse.json(
                        { error: "ข้อมูลสลิปไม่ตรงกับผู้สมัครหรือสาขาที่เลือก กรุณาตรวจสอบสลิปใหม่อีกครั้ง" },
                        { status: 400 }
                    );
                }
                verifiedSlip = parsedToken;
            } else if (!isStaff && paymentConfig.feeAmount > 0) {
                return NextResponse.json(
                    { error: "กรุณาแนบและตรวจสอบสลิปโอนเงินค่าสมัครทดสอบให้ผ่านก่อนยืนยันการสมัคร" },
                    { status: 400 }
                );
            }
        }

        // Use a Prisma transaction for Concurrency Safety
        const booking = await prisma.$transaction(async (tx) => {
            // 1. Check for duplicate active bookings for this specific item
            const activeBooking = await tx.queueBooking.findFirst({
                where: {
                    userId: userId,
                    itemId: itemId,
                    status: {
                        in: ["pending", "approved", "confirmed", "checked_in", "testing", "training"]
                    }
                }
            });

            if (activeBooking) {
                throw new Error("ไม่สามารถจองซ้ำได้ เนื่องจากคุณมีคิวที่กำลังรอดำเนินการสำหรับบริการนี้อยู่แล้ว");
            }

            // 2. Check Quota and lock the row
            let queueNumber = 1;

            if (bookingType === "training") {
                const course = await tx.masterCourse.findUnique({ where: { id: itemId } });
                if (!course) throw new Error("ไม่พบหลักสูตรนี้");
                if (course.currentQueue >= course.maxSeats) {
                    throw new Error("เต็มโควต้าแล้ว ไม่สามารถจองได้");
                }
                
                // Increment currentQueue
                const updatedCourse = await tx.masterCourse.update({
                    where: { id: itemId },
                    data: { currentQueue: { increment: 1 } }
                });
                queueNumber = updatedCourse.currentQueue;
                
            } else if (bookingType === "test") {
                const branch = await tx.masterBranch.findUnique({ where: { id: itemId } });
                if (!branch) {
                    throw new Error("ไม่พบสาขาทดสอบนี้");
                }

                const { startOfDay, endOfDay } = getBangkokDayRange();

                const count = await tx.queueBooking.count({
                    where: {
                        itemId: itemId,
                        bookingDate: { gte: startOfDay, lt: endOfDay }
                    }
                });

                if (count >= branch.maxQueue) {
                    throw new Error("คิวทดสอบของวันนี้เต็มแล้ว");
                }
                queueNumber = count + 1;
            }

            // 2b. Re-verify slipTransRef uniqueness inside transaction to prevent race condition
            if (verifiedSlip?.slipTransRef) {
                const duplicateSlip = await tx.queueBooking.findUnique({
                    where: { slipTransRef: verifiedSlip.slipTransRef },
                    select: { id: true },
                });
                if (duplicateSlip) {
                    throw new Error("สลิปโอนเงินนี้ถูกใช้งานในการสมัครไปแล้ว ไม่สามารถใช้ซ้ำได้");
                }
            }

            // 3. Create the booking record
            const newBooking = await tx.queueBooking.create({
                data: {
                    userId: userId,
                    bookingType: bookingType,
                    itemId: itemId,
                    itemName: itemName.trim(),
                    queueNumber: queueNumber,
                    status: "pending",
                    ...(verifiedSlip
                        ? {
                            slipUrl: verifiedSlip.slipUrl,
                            slipTransRef: verifiedSlip.slipTransRef,
                            slipAmount: verifiedSlip.slipAmount,
                            slipVerifiedAt: new Date(),
                            slipMeta: JSON.stringify(verifiedSlip.slipMeta || {}),
                        }
                        : {}),
                },
                include: { user: true }
            });

            return newBooking;
        });

        // 3b. Create booking confirmation notification on the server
        try {
            await prisma.notification.create({
                data: {
                    userId,
                    title: bookingType === "training" ? "สมัครอบรมสำเร็จ" : "จองคิวทดสอบสำเร็จ",
                    message: `คุณได้ทำการ${bookingType === "training" ? "สมัครอบรม" : "จองคิวทดสอบ"} ${itemName.trim()} เรียบร้อยแล้ว โปรดรอการยืนยันจากเจ้าหน้าที่`,
                    type: "general",
                    metadata: JSON.stringify({
                        queueId: booking.id,
                        bookingType,
                        itemName: booking.itemName,
                        queueNumber: booking.queueNumber,
                    }),
                },
            });
        } catch (notifErr) {
            console.error("[Bookings] Failed to create notification:", notifErr);
        }

        // 4. Send unified LINE E-Ticket Flex Card if user has linked LINE
        if (booking.user?.lineUserId) {
            await pushMessage(booking.user.lineUserId, "booking_created", {
                queueNumber: booking.queueNumber,
                itemName: booking.itemName,
                bookingType,
                fullName: booking.user.fullName || "ผู้เข้ารับบริการ",
            }).catch((e) => console.error("Failed to send LINE E-Ticket:", e));
        }

        return NextResponse.json(booking, { status: 201 });
    } catch (error: any) {
        if (error.message && (error.message.includes("ไม่สามารถ") || error.message.includes("เต็ม"))) {
            return NextResponse.json({ error: error.message }, { status: 400 });
        }
        return NextResponse.json({ error: error.message || "Failed to create booking" }, { status: 500 });
    }
}

export async function PUT(req: Request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            return NextResponse.json({ error: "Unauthorized — กรุณาเข้าสู่ระบบก่อนทำรายการ" }, { status: 401 });
        }

        const body = await req.json();
        const { id, status, appointedDate, isAcknowledged } = body;
        
        if (!id || typeof id !== "string") {
            return NextResponse.json({ error: "Missing booking ID" }, { status: 400 });
        }

        const isStaff = hasStaffPermission(session.user.role);

        // Sanitize update data
        const updateData: any = {};
        if (status !== undefined) {
            const allowedStatuses = ["pending", "approved", "confirmed", "checked_in", "testing", "training", "completed", "cancelled", "passed", "rejected"];
            if (!allowedStatuses.includes(status)) {
                return NextResponse.json({ error: "สถานะคิวไม่ถูกต้อง" }, { status: 400 });
            }
            updateData.status = status;
        }
        if (appointedDate !== undefined) {
            updateData.appointedDate = appointedDate ? new Date(appointedDate) : null;
        }
        if (isAcknowledged !== undefined) {
            updateData.isAcknowledged = Boolean(isAcknowledged);
        }

        const booking = await prisma.$transaction(async (tx) => {
            const currentBooking = await tx.queueBooking.findUnique({ where: { id } });
            if (!currentBooking) throw new Error("Booking not found");

            // Non-staff members can only cancel their own booking or acknowledge appointment
            if (!isStaff && currentBooking.userId !== session.user.id) {
                throw new Error("Forbidden — คุณไม่มีสิทธิ์จัดการคิวนี้");
            }
            if (!isStaff && status !== undefined && status !== "cancelled") {
                throw new Error("Forbidden — สมาชิกทั่วไปสามารถทำได้เฉพาะการยกเลิกคิวเท่านั้น");
            }

            const updatedBooking = await tx.queueBooking.update({
                where: { id },
                data: updateData,
                include: { user: true }
            });

            // If cancelled, decrement currentQueue (guard against negative values)
            if (status === "cancelled" && currentBooking.status !== "cancelled") {
                if (currentBooking.bookingType === "training") {
                    const course = await tx.masterCourse.findUnique({
                        where: { id: currentBooking.itemId },
                        select: { currentQueue: true }
                    });
                    if (course && course.currentQueue > 0) {
                        await tx.masterCourse.update({
                            where: { id: currentBooking.itemId },
                            data: { currentQueue: { decrement: 1 } }
                        });
                    }
                }
            }

            return updatedBooking;
        });

        // Send LINE Notification for status changes (Cancelled or Approved)
        if (status && booking.user?.lineUserId && process.env.LINE_CHANNEL_ACCESS_TOKEN) {
            try {
                const url = "https://api.line.me/v2/bot/message/push";
                const headers = {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${process.env.LINE_CHANNEL_ACCESS_TOKEN}`
                };
                
                let title = "";
                let bgColor = "";
                let mainText = "";

                if (status === "cancelled") {
                    title = "การจองคิวถูกยกเลิก";
                    bgColor = "#EF4444"; // Red-500
                    mainText = "ระบบได้ทำการยกเลิกคิวของคุณแล้ว";
                } else if (status === "approved") {
                    title = "คิวของคุณได้รับการอนุมัติ";
                    bgColor = "#10B981"; // Emerald-500
                    mainText = "คุณสามารถมารับบริการตามวันเวลาที่กำหนดได้เลยครับ";
                }

                if (title !== "") {
                    const statusFlexMessage = {
                        type: "flex",
                        altText: `สถานะคิว: ${title}`,
                        contents: {
                            type: "bubble",
                            header: {
                                type: "box",
                                layout: "vertical",
                                backgroundColor: bgColor,
                                contents: [
                                    {
                                        type: "text",
                                        text: title,
                                        color: "#FFFFFF",
                                        weight: "bold",
                                        size: "lg",
                                        align: "center"
                                    }
                                ]
                            },
                            body: {
                                type: "box",
                                layout: "vertical",
                                spacing: "sm",
                                contents: [
                                    {
                                        type: "text",
                                        text: mainText,
                                        wrap: true,
                                        size: "sm",
                                        color: "#475569",
                                        align: "center"
                                    },
                                    {
                                        type: "text",
                                        text: `รายการ: ${booking.itemName}`,
                                        size: "xs",
                                        color: "#64748B",
                                        wrap: true,
                                        align: "center",
                                        margin: "md"
                                    }
                                ]
                            }
                        }
                    };

                    await fetch(url, { 
                        method: "POST", 
                        headers, 
                        body: JSON.stringify({
                            to: booking.user.lineUserId,
                            messages: [statusFlexMessage]
                        }) 
                    });
                }
            } catch (e) {
                console.error("Failed to send LINE status update", e);
            }
        }

        // ─── Auto-Trigger CSAT Survey when status → "completed" ──────────────
        if (status === "completed" && booking.user?.lineUserId) {
            try {
                const { sendCsatCard } = await import("@/lib/services/csat-service");
                await sendCsatCard({
                    bookingId: booking.id,
                    userId: booking.userId,
                    lineUserId: booking.user.lineUserId,
                    bookingType: booking.bookingType,
                    itemName: booking.itemName,
                });
            } catch (e) {
                console.error("[CSAT] Failed to send CSAT card:", e);
            }
        }

        return NextResponse.json(booking);
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function DELETE(req: Request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const { searchParams } = new URL(req.url);
        const id = searchParams.get("id");
        const isStaff = hasStaffPermission(session.user.role);

        if (!id) {
            // Bulk delete (staff only)
            if (!isStaff) {
                return NextResponse.json({ error: "Forbidden — เฉพาะเจ้าหน้าที่เท่านั้น" }, { status: 403 });
            }
            const body = (await req.json().catch(() => ({}))) as { ids?: unknown };
            const ids = Array.isArray(body.ids)
                ? body.ids.filter((x): x is string => typeof x === "string" && x.trim().length > 0)
                : [];
            if (ids.length === 0) {
                return NextResponse.json({ error: "Missing booking id or ids" }, { status: 400 });
            }
            const result = await prisma.queueBooking.deleteMany({
                where: { id: { in: ids } },
            });
            return NextResponse.json({ success: true, deletedCount: result.count });
        }

        const existing = await prisma.queueBooking.findUnique({ where: { id } });

        if (!existing) {
            return NextResponse.json({ error: "Booking not found" }, { status: 404 });
        }

        if (!isStaff && existing.userId !== session.user.id) {
            return NextResponse.json({ error: "Forbidden — คุณไม่มีสิทธิ์ลบคิวนี้" }, { status: 403 });
        }

        await prisma.queueBooking.delete({ where: { id } });
        return NextResponse.json({ success: true });
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
