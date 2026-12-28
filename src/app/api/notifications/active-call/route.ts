export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth-session";
import { authOptions } from "@/lib/auth-options";
import { hasStaffPermission } from "@/lib/auth-guard";

const NO_STORE_HEADERS = {
    "Cache-Control": "no-store, no-cache, must-revalidate",
};

// GET /api/notifications/active-call?userId=xxx
// Returns the active unread queue_call notification for the authenticated member (or staff)
export async function GET(req: Request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            return NextResponse.json(
                { error: "Unauthorized" },
                { status: 401, headers: NO_STORE_HEADERS }
            );
        }

        const { searchParams } = new URL(req.url);
        const userId = searchParams.get("userId") || session.user.id;

        if (userId !== session.user.id && !hasStaffPermission(session.user.role)) {
            return NextResponse.json(
                { error: "Forbidden" },
                { status: 403, headers: NO_STORE_HEADERS }
            );
        }

        const notification = await prisma.notification.findFirst({
            where: {
                userId,
                type: "queue_call",
                read: false,
            },
            orderBy: { createdAt: "desc" },
        });

        if (!notification) {
            return NextResponse.json({ call: null }, { headers: NO_STORE_HEADERS });
        }

        let meta: any = {};
        try {
            meta = JSON.parse(notification.metadata || "{}");
        } catch {}

        let bookingType: string | undefined = meta.bookingType;
        if (!bookingType && typeof meta.queueId === "string" && meta.queueId) {
            const b = await prisma.queueBooking.findUnique({
                where: { id: meta.queueId },
                select: { bookingType: true },
            });
            bookingType = b?.bookingType;
        }

        return NextResponse.json(
            {
                call: {
                    id: notification.id,
                    queueId: meta.queueId || null,
                    queueNumber: meta.queueNumber,
                    itemName: meta.itemName,
                    bookingType: bookingType || "test",
                    callCount: meta.callCount || 1,
                    calledAt: meta.calledAt || notification.createdAt,
                },
            },
            { headers: NO_STORE_HEADERS }
        );
    } catch (error: any) {
        console.error("[Active Call GET Error]:", error);
        return NextResponse.json({ call: null }, { status: 500, headers: NO_STORE_HEADERS });
    }
}
