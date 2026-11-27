import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import {
    SESSION_COOKIE_NAME,
    getServerSession,
    signSessionToken,
} from "@/lib/auth-session";

function cookieOptions() {
    return {
        httpOnly: true,
        sameSite: "lax" as const,
        path: "/",
        secure: process.env.NODE_ENV === "production",
    };
}

export async function GET(req: NextRequest) {
    const { pathname } = new URL(req.url);

    if (pathname.endsWith("/session")) {
        const session = await getServerSession();
        return NextResponse.json(session || {});
    }

    if (pathname.endsWith("/providers")) {
        return NextResponse.json({
            credentials: {
                id: "credentials",
                name: "Credentials",
                type: "credentials",
            },
        });
    }

    if (pathname.endsWith("/csrf")) {
        return NextResponse.json({ csrfToken: "dsd-csrf" });
    }

    if (pathname.endsWith("/signout")) {
        const res = NextResponse.json({ ok: true });
        res.cookies.delete(SESSION_COOKIE_NAME);
        return res;
    }

    return NextResponse.json({ error: "Not found" }, { status: 404 });
}

export async function POST(req: NextRequest) {
    const { pathname } = new URL(req.url);

    if (pathname.endsWith("/signout")) {
        const res = NextResponse.json({ ok: true });
        res.cookies.delete(SESSION_COOKIE_NAME);
        return res;
    }

    if (pathname.endsWith("/callback/credentials") || pathname.endsWith("/login")) {
        try {
            const contentType = req.headers.get("content-type") || "";
            let body: Record<string, string> = {};
            if (contentType.includes("application/json")) {
                body = await req.json();
            } else {
                const form = await req.formData();
                form.forEach((v, k) => {
                    body[k] = String(v);
                });
            }

            if (body.isThaID === "true") {
                return NextResponse.json(
                    { error: "ระบบยืนยันตัวตน ThaID อยู่ระหว่างการเชื่อมต่อระบบจริง กรุณาเข้าสู่ระบบด้วยเบอร์โทรศัพท์" },
                    { status: 401 }
                );
            }

            const phoneNumber = body.phoneNumber?.trim();
            if (!phoneNumber) {
                return NextResponse.json({ error: "กรุณากรอกเบอร์โทรศัพท์" }, { status: 400 });
            }

            const user = await prisma.user.findUnique({
                where: { phoneNumber },
            });

            if (!user) {
                return NextResponse.json({ error: "ไม่พบประวัติผู้ใช้งานหรือเบอร์โทรศัพท์นี้" }, { status: 401 });
            }

            if (user.status === "inactive") {
                return NextResponse.json({ error: "บัญชีของคุณถูกระงับการใช้งาน กรุณาติดต่อ Super Admin" }, { status: 403 });
            }

            if (user.role !== "member") {
                if (!body.password) {
                    return NextResponse.json({ error: "กรุณากรอกรหัสผ่านสำหรับเจ้าหน้าที่/ผู้ดูแลระบบ" }, { status: 401 });
                }
                const isValid = await bcrypt.compare(body.password, user.passwordHash);
                if (!isValid) {
                    return NextResponse.json({ error: "รหัสผ่านไม่ถูกต้อง" }, { status: 401 });
                }
            }

            const token = await signSessionToken({
                id: user.id,
                phoneNumber: user.phoneNumber || "",
                email: user.email,
                name: user.fullName || user.phoneNumber,
                idCard: user.idCard,
                role: user.role,
                department: user.department,
                memberId: user.memberId,
                mustChangePassword: user.mustChangePassword,
            });

            const res = NextResponse.json({ ok: true, error: null });
            res.cookies.set(SESSION_COOKIE_NAME, token, cookieOptions());
            return res;
        } catch (error: unknown) {
            console.error("[Auth Login Error]:", error);
            return NextResponse.json(
                { error: error instanceof Error ? error.message : "Authentication error" },
                { status: 500 }
            );
        }
    }

    return NextResponse.json({ error: "Not found" }, { status: 404 });
}
