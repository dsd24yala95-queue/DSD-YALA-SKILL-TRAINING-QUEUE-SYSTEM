import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "@/lib/auth-session";
import { authOptions } from "@/lib/auth-options";
import { hasStaffPermission } from "@/lib/auth-guard";

// GET /api/users/line-status?userId=xxx
export async function GET(req: Request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const { searchParams } = new URL(req.url);
        const requestedUserId = searchParams.get("userId")?.trim();
        const sessionUserId = (session.user as { id?: string; role?: string }).id;
        const sessionRole = (session.user as { role?: string }).role;
        const targetUserId = requestedUserId || sessionUserId;

        if (!targetUserId) {
            return NextResponse.json({ error: "Missing userId parameter" }, { status: 400 });
        }

        if (targetUserId !== sessionUserId && !hasStaffPermission(sessionRole)) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        const user = await prisma.user.findUnique({
            where: { id: targetUserId },
            select: {
                id: true,
                phoneNumber: true,
                lineUserId: true,
                fullName: true,
            }
        });

        if (!user) {
            return NextResponse.json({ error: "User not found" }, { status: 404 });
        }

        return NextResponse.json({
            isLinked: Boolean(user.lineUserId && user.lineUserId.trim() !== ""),
            lineUserId: user.lineUserId || null,
            phoneNumber: user.phoneNumber,
        });
    } catch (error: any) {
        console.error("Error fetching LINE status:", error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

// DELETE /api/users/line-status (Unlink LINE Account)
export async function DELETE(req: Request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session?.user) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const { searchParams } = new URL(req.url);
        const requestedUserId = searchParams.get("userId")?.trim();
        const sessionUserId = (session.user as { id?: string; role?: string }).id;
        const sessionRole = (session.user as { role?: string }).role;
        const targetUserId = requestedUserId || sessionUserId;

        if (!targetUserId) {
            return NextResponse.json({ error: "Missing userId" }, { status: 400 });
        }

        if (targetUserId !== sessionUserId && !hasStaffPermission(sessionRole)) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        await prisma.user.update({
            where: { id: targetUserId },
            data: { lineUserId: null }
        });

        return NextResponse.json({ success: true, message: "ยกเลิกการเชื่อมต่อ LINE OA เรียบร้อยแล้ว" });
    } catch (error: any) {
        console.error("Error unlinking LINE status:", error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
