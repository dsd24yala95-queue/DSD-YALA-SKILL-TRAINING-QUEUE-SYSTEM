export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth-session";
import { authOptions } from "@/lib/auth-options";
import { checkStaffAuth, hasStaffPermission } from "@/lib/auth-guard";

const NO_STORE_HEADERS = {
    "Cache-Control": "no-store, no-cache, must-revalidate",
};

const ALLOWED_TYPES = new Set([
    "general",
    "appointment",
    "queue_call",
    "near_queue",
    "result",
    "reminder_d3",
    "reminder_d1",
    "reminder_d0",
]);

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
        const limitParam = parseInt(searchParams.get("limit") || "50", 10);
        const limit = Number.isNaN(limitParam) ? 50 : Math.min(Math.max(limitParam, 1), 100);

        if (userId !== session.user.id && !hasStaffPermission(session.user.role)) {
            return NextResponse.json(
                { error: "Forbidden" },
                { status: 403, headers: NO_STORE_HEADERS }
            );
        }

        const notifications = await prisma.notification.findMany({
            where: { userId },
            orderBy: { createdAt: "desc" },
            take: limit,
        });

        return NextResponse.json(notifications, { headers: NO_STORE_HEADERS });
    } catch (error: any) {
        return NextResponse.json(
            { error: error.message || "Internal Server Error" },
            { status: 500, headers: NO_STORE_HEADERS }
        );
    }
}

export async function POST(req: Request) {
    try {
        const { errorResponse } = await checkStaffAuth();
        if (errorResponse) return errorResponse;

        const body = await req.json();
        const userId = typeof body?.userId === "string" ? body.userId.trim() : "";
        const title = typeof body?.title === "string" ? body.title.trim() : "";
        const message = typeof body?.message === "string" ? body.message.trim() : "";
        const rawType = typeof body?.type === "string" ? body.type.trim() : "general";
        const type = ALLOWED_TYPES.has(rawType) ? rawType : "general";
        const metadata =
            typeof body?.metadata === "string"
                ? body.metadata
                : body?.metadata != null
                    ? JSON.stringify(body.metadata)
                    : null;

        if (!userId || !title || !message) {
            return NextResponse.json(
                { error: "Missing required notification fields (userId, title, message)" },
                { status: 400, headers: NO_STORE_HEADERS }
            );
        }

        const notification = await prisma.notification.create({
            data: {
                userId,
                title,
                message,
                type,
                metadata,
                read: false,
            },
        });
        return NextResponse.json(notification, { headers: NO_STORE_HEADERS });
    } catch (error: any) {
        return NextResponse.json(
            { error: error.message || "Internal Server Error" },
            { status: 500, headers: NO_STORE_HEADERS }
        );
    }
}

export async function PUT(req: Request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            return NextResponse.json(
                { error: "Unauthorized" },
                { status: 401, headers: NO_STORE_HEADERS }
            );
        }

        const body = await req.json();

        // Batch action: Mark all notifications as read in a single DB query
        if (body?.markAllRead === true) {
            const targetUserId =
                typeof body?.userId === "string" && body.userId.trim()
                    ? body.userId.trim()
                    : session.user.id;

            if (targetUserId !== session.user.id && !hasStaffPermission(session.user.role)) {
                return NextResponse.json(
                    { error: "Forbidden" },
                    { status: 403, headers: NO_STORE_HEADERS }
                );
            }

            const result = await prisma.notification.updateMany({
                where: { userId: targetUserId, read: false },
                data: { read: true },
            });

            return NextResponse.json(
                { success: true, updatedCount: result.count },
                { headers: NO_STORE_HEADERS }
            );
        }

        const { id, read } = body || {};
        if (!id || typeof id !== "string") {
            return NextResponse.json(
                { error: "Missing notification id" },
                { status: 400, headers: NO_STORE_HEADERS }
            );
        }

        const existing = await prisma.notification.findUnique({ where: { id } });
        if (!existing) {
            return NextResponse.json(
                { error: "Notification not found" },
                { status: 404, headers: NO_STORE_HEADERS }
            );
        }
        if (existing.userId !== session.user.id && !hasStaffPermission(session.user.role)) {
            return NextResponse.json(
                { error: "Forbidden" },
                { status: 403, headers: NO_STORE_HEADERS }
            );
        }

        const updated = await prisma.notification.update({
            where: { id },
            data: { read: read === undefined ? true : Boolean(read) },
        });

        return NextResponse.json(updated, { headers: NO_STORE_HEADERS });
    } catch (error: any) {
        return NextResponse.json(
            { error: error.message || "Internal Server Error" },
            { status: 500, headers: NO_STORE_HEADERS }
        );
    }
}

export async function DELETE(req: Request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            return NextResponse.json(
                { error: "Unauthorized" },
                { status: 401, headers: NO_STORE_HEADERS }
            );
        }

        const { searchParams } = new URL(req.url);
        const id = searchParams.get("id");
        const clearRead = searchParams.get("clearRead") === "true";

        if (clearRead) {
            const targetUserId = searchParams.get("userId") || session.user.id;
            if (targetUserId !== session.user.id && !hasStaffPermission(session.user.role)) {
                return NextResponse.json(
                    { error: "Forbidden" },
                    { status: 403, headers: NO_STORE_HEADERS }
                );
            }
            const result = await prisma.notification.deleteMany({
                where: { userId: targetUserId, read: true },
            });
            return NextResponse.json(
                { success: true, deletedCount: result.count },
                { headers: NO_STORE_HEADERS }
            );
        }

        if (!id) {
            return NextResponse.json(
                { error: "Missing notification id" },
                { status: 400, headers: NO_STORE_HEADERS }
            );
        }

        const existing = await prisma.notification.findUnique({ where: { id } });
        if (!existing) {
            return NextResponse.json(
                { error: "Notification not found" },
                { status: 404, headers: NO_STORE_HEADERS }
            );
        }
        if (existing.userId !== session.user.id && !hasStaffPermission(session.user.role)) {
            return NextResponse.json(
                { error: "Forbidden" },
                { status: 403, headers: NO_STORE_HEADERS }
            );
        }

        await prisma.notification.delete({ where: { id } });
        return NextResponse.json({ success: true }, { headers: NO_STORE_HEADERS });
    } catch (error: any) {
        return NextResponse.json(
            { error: error.message || "Internal Server Error" },
            { status: 500, headers: NO_STORE_HEADERS }
        );
    }
}
