export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkStaffAuth } from "@/lib/auth-guard";
import { pushMessage } from "@/lib/services/line-service";

// POST /api/admin/queues/call — Admin calls a member's queue
export async function POST(req: Request) {
    try {
        const { errorResponse } = await checkStaffAuth();
        if (errorResponse) return errorResponse;

        const body = await req.json();
        const { queueId, userId, queueNumber, itemName } = body;

        if (!queueId || typeof queueId !== "string" || !userId || typeof userId !== "string") {
            return NextResponse.json({ error: "Missing or invalid queueId or userId" }, { status: 400 });
        }

        const targetBooking = await prisma.queueBooking.findUnique({
            where: { id: queueId },
            select: { id: true, itemId: true, itemName: true, bookingType: true, queueNumber: true },
        });
        if (!targetBooking) {
            return NextResponse.json({ error: "ไม่พบข้อมูลคิวในระบบ" }, { status: 404 });
        }
        if (targetBooking.bookingType !== "test") {
            const trainingToggle = await prisma.systemSetting.findUnique({
                where: { key: "enableTrainingQueueCall" },
                select: { value: true },
            });
            if (trainingToggle?.value !== "true") {
                return NextResponse.json(
                    { error: "ระบบเรียกคิวใช้เฉพาะการทดสอบมาตรฐาน (กรุณาเปิดสวิตช์ 'เรียกคิวฝึกอบรม' หากต้องการใช้งาน)" },
                    { status: 400 }
                );
            }
        }

        const resolvedQueueNumber =
            typeof queueNumber === "number" ? queueNumber : targetBooking.queueNumber;
        const resolvedItemName = itemName || targetBooking.itemName;

        // Check if there's already an unread queue_call notification for this queue
        const existing = await prisma.notification.findFirst({
            where: {
                userId,
                type: "queue_call",
                read: false,
                metadata: { contains: queueId },
            },
        });

        let callCount = 1;
        let finalNotification;
        const metaPayload = (count: number) =>
            JSON.stringify({
                queueId,
                queueNumber: resolvedQueueNumber,
                itemName: resolvedItemName,
                bookingType: targetBooking.bookingType,
                callCount: count,
                calledAt: new Date().toISOString(),
            });

        if (existing) {
            try {
                const meta = JSON.parse(existing.metadata || "{}");
                callCount = (meta.callCount || 1) + 1;
            } catch {}

            finalNotification = await prisma.notification.update({
                where: { id: existing.id },
                data: {
                    read: false,
                    createdAt: new Date(),
                    metadata: metaPayload(callCount),
                },
            });
        } else {
            finalNotification = await prisma.notification.create({
                data: {
                    userId,
                    title: "ถึงคิวของท่านแล้ว!",
                    message: `คิวที่ #${resolvedQueueNumber} (${resolvedItemName}) กรุณาติดต่อเจ้าหน้าที่ที่จุดให้บริการ`,
                    type: "queue_call",
                    read: false,
                    metadata: metaPayload(1),
                },
            });
        }

        // Send unified LINE Flex Card
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { lineUserId: true, fullName: true },
        });
        if (user?.lineUserId) {
            await pushMessage(user.lineUserId, "queue_call", {
                queueNumber: resolvedQueueNumber,
                itemName: resolvedItemName,
                callCount,
            }).catch((e) => console.error("Failed to send queue_call LINE Flex:", e));
        }

        // --- Near Queue Warning (+5 checked-in queues ahead, no bookingDate restriction) ---
        const nearQueueNumber = resolvedQueueNumber + 5;
        const nearBooking = await prisma.queueBooking.findFirst({
            where: {
                itemId: targetBooking.itemId,
                bookingType: targetBooking.bookingType,
                queueNumber: nearQueueNumber,
                status: "checked_in",
            },
            include: {
                user: { select: { id: true, lineUserId: true } },
            },
        });

        if (nearBooking) {
            const alreadyWarned = await prisma.notification.findFirst({
                where: {
                    userId: nearBooking.userId,
                    type: "near_queue",
                    metadata: { contains: nearBooking.id },
                },
            });

            if (!alreadyWarned) {
                await prisma.notification.create({
                    data: {
                        userId: nearBooking.userId,
                        title: "ใกล้ถึงคิวของท่านแล้ว!",
                        message: `อีกประมาณ 5 คิวจะถึงคิวที่ #${nearQueueNumber} (${nearBooking.itemName}) กรุณากลับมายังจุดรอรับบริการ`,
                        type: "near_queue",
                        read: false,
                        metadata: JSON.stringify({
                            queueId: nearBooking.id,
                            queueNumber: nearQueueNumber,
                            itemName: nearBooking.itemName,
                            bookingType: nearBooking.bookingType,
                            queuesAway: 5,
                        }),
                    },
                });

                if (nearBooking.user?.lineUserId) {
                    await pushMessage(nearBooking.user.lineUserId, "near_queue", {
                        queueNumber: nearQueueNumber,
                        itemName: nearBooking.itemName,
                        queuesAway: 5,
                    }).catch((e) => console.error("Failed to send near_queue LINE Flex:", e));
                }
            }
        }

        return NextResponse.json({ success: true, callCount, notification: finalNotification });
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
