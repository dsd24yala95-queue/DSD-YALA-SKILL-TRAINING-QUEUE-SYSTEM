import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkStaffAuth } from "@/lib/auth-guard";
import { getBangkokDayRange } from "@/lib/date-utils";

export async function POST(req: Request) {
    try {
        const { errorResponse } = await checkStaffAuth();
        if (errorResponse) return errorResponse;

        const body = await req.json();
        const { idCard } = body;

        if (!idCard || typeof idCard !== "string" || !idCard.trim()) {
            return NextResponse.json({ error: "กรุณาระบุเลขบัตรประชาชนหรือเบอร์โทรศัพท์" }, { status: 400 });
        }

        const cleanSearchTerm = idCard.replace(/[^0-9]/g, "");
        if (!cleanSearchTerm) {
            return NextResponse.json({ error: "รูปแบบเลขบัตรประชาชนหรือเบอร์โทรศัพท์ไม่ถูกต้อง" }, { status: 400 });
        }

        // Find user directly by phoneNumber or idCard without full table scan
        const targetUser = await prisma.user.findFirst({
            where: {
                OR: [
                    { phoneNumber: cleanSearchTerm },
                    { idCard: cleanSearchTerm },
                ]
            }
        });

        if (!targetUser) {
            return NextResponse.json({ error: "ไม่พบผู้ใช้งานด้วยข้อมูลนี้" }, { status: 404 });
        }

        // Find today's bookings (Asia/Bangkok), prioritizing Standard Skill Testing ("test")
        const { startOfDay, endOfDay } = getBangkokDayRange();

        const booking =
            (await prisma.queueBooking.findFirst({
                where: {
                    userId: targetUser.id,
                    bookingType: "test",
                    status: { in: ["pending", "approved", "confirmed"] },
                    bookingDate: { gte: startOfDay, lt: endOfDay },
                },
                orderBy: { createdAt: "asc" },
            })) ||
            (await prisma.queueBooking.findFirst({
                where: {
                    userId: targetUser.id,
                    status: { in: ["pending", "approved", "confirmed"] },
                    bookingDate: { gte: startOfDay, lt: endOfDay },
                },
                orderBy: { createdAt: "asc" },
            }));

        if (!booking) {
            return NextResponse.json({ error: "ไม่พบคิวที่ทำการจองไว้สำหรับวันนี้" }, { status: 404 });
        }

        // Update status to checked_in
        const updatedBooking = await prisma.queueBooking.update({
            where: { id: booking.id },
            data: { status: "checked_in" }
        });

        // Add a notification for the user
        await prisma.notification.create({
            data: {
                userId: targetUser.id,
                title: "รายงานตัวสำเร็จ",
                message: `คุณได้รายงานตัวสำหรับ ${booking.itemName} แล้ว กรุณารอเรียกคิวที่หน้างาน`
            }
        });

        return NextResponse.json({ success: true, booking: updatedBooking, user: targetUser });
    } catch (error: any) {
        console.error("Check-in error:", error);
        return NextResponse.json({ error: "เกิดข้อผิดพลาดภายในระบบ" }, { status: 500 });
    }
}
