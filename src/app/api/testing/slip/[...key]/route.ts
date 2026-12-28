export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth-session";
import { authOptions } from "@/lib/auth-options";
import { hasStaffPermission } from "@/lib/auth-guard";
import { downloadFromSupabaseBucket } from "@/lib/supabase";
import { PAYMENT_SLIPS_BUCKET } from "@/lib/testing-payment";

export async function GET(
    _req: Request,
    context: { params: Promise<{ key: string[] }> }
) {
    try {
        const { key } = await context.params;
        if (!Array.isArray(key) || key.length < 2) {
            return NextResponse.json({ error: "Invalid file path" }, { status: 400 });
        }

        // Prevent path traversal
        if (key.some((segment) => !segment || segment.includes("..") || segment.includes("\\"))) {
            return NextResponse.json({ error: "Invalid file path" }, { status: 400 });
        }

        const category = key[0];
        const storagePath = key.join("/");

        if (category === "qr") {
            // Payment QR Code is readable by all applicants
            const file = await downloadFromSupabaseBucket(PAYMENT_SLIPS_BUCKET, storagePath);
            if (file.error || !file.data) {
                return NextResponse.json({ error: "ไม่พบรูป QR Code" }, { status: 404 });
            }
            return new NextResponse(file.data, {
                status: 200,
                headers: {
                    "Content-Type": file.contentType,
                    "Cache-Control": "public, max-age=3600",
                },
            });
        }

        if (category === "slips") {
            // Slips are strictly private: owner or staff only
            const session = await getServerSession(authOptions);
            if (!session || !session.user) {
                return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
            }

            const ownerUserId = key[1];
            const isStaff = hasStaffPermission(session.user.role);
            if (!isStaff && session.user.id !== ownerUserId) {
                return NextResponse.json(
                    { error: "Forbidden — คุณไม่มีสิทธิ์เข้าถึงหลักฐานสลิปนี้" },
                    { status: 403 }
                );
            }

            const file = await downloadFromSupabaseBucket(PAYMENT_SLIPS_BUCKET, storagePath);
            if (file.error || !file.data) {
                return NextResponse.json({ error: "ไม่พบไฟล์สลิปโอนเงิน" }, { status: 404 });
            }

            return new NextResponse(file.data, {
                status: 200,
                headers: {
                    "Content-Type": file.contentType,
                    "Cache-Control": "private, max-age=300",
                },
            });
        }

        return NextResponse.json({ error: "Unsupported path" }, { status: 403 });
    } catch (error: any) {
        console.error("[Slip Proxy GET Error]:", error);
        return NextResponse.json({ error: "ไม่สามารถโหลดรูปภาพได้" }, { status: 500 });
    }
}
