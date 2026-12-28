import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { pushMessage } from "@/lib/services/line-service";
import {
    MEMBER_SESSION_SECONDS,
    SESSION_COOKIE_NAME,
    signSessionToken,
} from "@/lib/auth-session";

export async function POST(req: Request) {
    try {
        const body = await req.json();
        const { phoneNumber, password, fullName, profileJson, lineUserId } = body;

        if (!phoneNumber || !password) {
            return NextResponse.json({ error: "กรุณาระบุเบอร์โทรศัพท์และรหัสผ่าน" }, { status: 400 });
        }

        const cleanPhone = String(phoneNumber).replace(/\D/g, "");
        if (!/^0\d{9}$/.test(cleanPhone)) {
            return NextResponse.json({ error: "กรุณากรอกเบอร์โทรศัพท์ให้ถูกต้อง (10 หลัก ขึ้นต้นด้วย 0)" }, { status: 400 });
        }

        if (typeof password !== "string" || password.length < 6) {
            return NextResponse.json({ error: "รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร" }, { status: 400 });
        }

        const existingUser = await prisma.user.findUnique({
            where: { phoneNumber: cleanPhone }
        });

        if (existingUser) {
            return NextResponse.json({ error: "เบอร์โทรศัพท์นี้มีผู้ใช้งานแล้ว" }, { status: 400 });
        }

        const passwordHash = await bcrypt.hash(password, 10);
        
        // Generate a random Member ID
        const memberId = "MBR-" + Math.floor(10000000 + Math.random() * 90000000);

        const user = await prisma.user.create({
            data: {
                phoneNumber: cleanPhone,
                passwordHash,
                fullName,
                memberId,
                lineUserId: lineUserId || undefined,
                profileJson,
                role: "member"
            }
        });

        // Send LINE Flex Message Welcome Card if lineUserId is linked
        if (user.lineUserId) {
            pushMessage(user.lineUserId, "welcome", {
                fullName: user.fullName,
                memberId: user.memberId,
                phoneNumber: user.phoneNumber
            }).catch(e => console.error("Error pushing welcome LINE message:", e));
        }

        // Sign session cookie directly so newly registered members are logged in immediately
        const token = await signSessionToken({
            id: user.id,
            role: user.role,
            department: user.department ?? null,
            phoneNumber: user.phoneNumber || cleanPhone,
            idCard: user.idCard ?? null,
            email: user.email ?? null,
            name: user.fullName ?? null,
            memberId: user.memberId ?? null,
            mustChangePassword: false,
        });

        const response = NextResponse.json({
            success: true,
            authenticated: true,
            user: {
                id: user.id,
                phoneNumber: user.phoneNumber,
                memberId: user.memberId,
                fullName: user.fullName,
            },
        });
        response.cookies.set(SESSION_COOKIE_NAME, token, {
            httpOnly: true,
            sameSite: "lax",
            path: "/",
            secure: process.env.NODE_ENV === "production",
            maxAge: MEMBER_SESSION_SECONDS,
        });
        return response;
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
