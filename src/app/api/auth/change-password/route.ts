import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { SESSION_COOKIE_NAME, getServerSession, signSessionToken } from "@/lib/auth-session";
import { authOptions } from "@/lib/auth-options";

export async function POST(req: Request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            return NextResponse.json({ error: "Unauthorized — กรุณาเข้าสู่ระบบก่อนดำเนินการ" }, { status: 401 });
        }

        const body = await req.json();
        const { currentPassword, newPassword } = body;

        if (!newPassword || typeof newPassword !== "string" || newPassword.length < 6) {
            return NextResponse.json({ error: "รหัสผ่านใหม่ต้องมีความยาวอย่างน้อย 6 ตัวอักษร" }, { status: 400 });
        }

        const userId = session.user.id;
        const user = await prisma.user.findUnique({ where: { id: userId } });

        if (!user) {
            return NextResponse.json({ error: "ไม่พบผู้ใช้งาน" }, { status: 404 });
        }

        // If currentPassword is provided, verify it (unless user was forced via mustChangePassword with default)
        if (currentPassword) {
            const isValid = await bcrypt.compare(currentPassword, user.passwordHash);
            if (!isValid) {
                return NextResponse.json({ error: "รหัสผ่านเดิมไม่ถูกต้อง" }, { status: 400 });
            }
        }

        const passwordHash = await bcrypt.hash(newPassword, 10);

        const updatedUser = await prisma.user.update({
            where: { id: userId },
            data: {
                passwordHash,
                mustChangePassword: false, // Password updated, clear flag!
            },
        });

        const newToken = await signSessionToken({
            id: updatedUser.id,
            phoneNumber: updatedUser.phoneNumber || "",
            email: updatedUser.email,
            name: updatedUser.fullName || updatedUser.phoneNumber,
            idCard: updatedUser.idCard,
            role: updatedUser.role,
            department: updatedUser.department,
            memberId: updatedUser.memberId,
            mustChangePassword: false,
        });

        const res = NextResponse.json({ success: true, message: "เปลี่ยนรหัสผ่านสำเร็จเรียบร้อย" });
        res.cookies.set(SESSION_COOKIE_NAME, newToken, {
            httpOnly: true,
            sameSite: "lax",
            path: "/",
            secure: process.env.NODE_ENV === "production",
        });
        return res;
    } catch (error: any) {
        console.error("[change-password POST] Error:", error);
        return NextResponse.json({ error: error.message || "Failed to change password" }, { status: 500 });
    }
}
