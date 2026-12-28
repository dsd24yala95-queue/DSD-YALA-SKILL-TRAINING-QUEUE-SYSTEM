export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkStaffAuth } from "@/lib/auth-guard";
import { pushMessage } from "@/lib/services/line-service";

export async function POST(req: Request) {
    try {
        const { errorResponse } = await checkStaffAuth();
        if (errorResponse) return errorResponse;

        const { queueId, appointedDate, appointedLocation } = await req.json();

        if (!queueId || !appointedDate) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
        }

        const booking = await prisma.queueBooking.update({
            where: { id: queueId },
            data: {
                status: "approved",
                appointedDate: new Date(appointedDate),
                isAcknowledged: false,
            },
            include: { user: true },
        });

        const formattedDate = new Date(appointedDate).toLocaleDateString("th-TH", {
            year: "numeric",
            month: "long",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        });

        const locationText = appointedLocation || "สถาบันพัฒนาฝีมือแรงงาน 24 ยะลา";

        // 1. Create In-App Notification
        await prisma.notification.create({
            data: {
                userId: booking.userId,
                title: "นัดหมายเข้ารับบริการ",
                message: `ท่านได้รับการนัดหมายสำหรับ ${booking.itemName} วันที่ ${formattedDate} น. กรุณากดยืนยัน`,
                type: "appointment",
                metadata: JSON.stringify({
                    queueId: booking.id,
                    bookingType: booking.bookingType,
                    itemName: booking.itemName,
                    appointedDate: appointedDate,
                    location: locationText,
                }),
            },
        });

        // 2. Send Unified LINE Flex Card
        if (booking.user.lineUserId) {
            await pushMessage(booking.user.lineUserId, "appointment", {
                itemName: booking.itemName,
                appointedDate: `${formattedDate} น.`,
                location: locationText,
            }).catch((e) => console.error("Failed to send appointment LINE Flex:", e));
        }

        return NextResponse.json({ success: true, booking });
    } catch (error: any) {
        console.error(error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
