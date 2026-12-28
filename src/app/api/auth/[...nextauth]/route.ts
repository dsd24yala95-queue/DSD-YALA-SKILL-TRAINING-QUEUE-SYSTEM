import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import {
    MAX_SESSION_SECONDS,
    MEMBER_SESSION_SECONDS,
    SESSION_COOKIE_NAME,
    getServerSession,
    signSessionToken,
} from "@/lib/auth-session";

function cookieOptions(maxAgeSeconds?: number) {
    return {
        httpOnly: true,
        sameSite: "lax" as const,
        path: "/",
        secure: process.env.NODE_ENV === "production",
        ...(maxAgeSeconds ? { maxAge: maxAgeSeconds } : {}),
    };
}

function normalizeIsoBirthDate(raw?: string | null): string {
    if (!raw) return "";
    const m = String(raw).trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (!m) return "";
    let y = parseInt(m[1], 10);
    if (y >= 2400) y -= 543;
    const month = String(parseInt(m[2], 10)).padStart(2, "0");
    const day = String(parseInt(m[3], 10)).padStart(2, "0");
    if (y < 1900 || y > 2100) return "";
    return `${y}-${month}-${day}`;
}

function extractStoredBirthDate(profileJson?: string | null): string {
    if (!profileJson) return "";
    try {
        const parsed = JSON.parse(profileJson) as Record<string, unknown>;
        return normalizeIsoBirthDate(typeof parsed.reg_birth === "string" ? parsed.reg_birth : "");
    } catch {
        return "";
    }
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

            const rawIdentifier = body.phoneNumber?.trim() || "";
            if (!rawIdentifier) {
                return NextResponse.json({ error: "กรุณากรอกชื่อผู้ใช้หรือเบอร์โทรศัพท์" }, { status: 400 });
            }
            const compactPhone = rawIdentifier.replace(/[\s-]/g, "");
            const lookupKey = /^\d+$/.test(compactPhone) ? compactPhone : rawIdentifier;

            const user = await prisma.user.findUnique({
                where: { phoneNumber: lookupKey },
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
            } else {
                if (!/^0\d{9}$/.test(lookupKey)) {
                    return NextResponse.json({ error: "กรุณากรอกเบอร์โทรศัพท์ 10 หลักให้ถูกต้อง" }, { status: 400 });
                }
                const inputBirth = normalizeIsoBirthDate(body.birthDate);
                const storedBirth = extractStoredBirthDate(user.profileJson);

                if (storedBirth) {
                    if (!inputBirth || inputBirth !== storedBirth) {
                        return NextResponse.json(
                            { error: "เบอร์โทรศัพท์หรือวันเดือนปีเกิดไม่ถูกต้อง" },
                            { status: 401 }
                        );
                    }
                } else if (body.password) {
                    const isValid = await bcrypt.compare(body.password, user.passwordHash);
                    if (!isValid) {
                        return NextResponse.json({ error: "รหัสผ่านไม่ถูกต้อง" }, { status: 401 });
                    }
                } else {
                    return NextResponse.json(
                        { error: "บัญชีเดิมนี้ยังไม่ได้บันทึกวันเกิด กรุณาติดต่อเจ้าหน้าที่หน้างานเพื่ออัปเดตข้อมูล" },
                        { status: 401 }
                    );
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

            const maxAge = user.role === "member" ? MEMBER_SESSION_SECONDS : MAX_SESSION_SECONDS;
            const res = NextResponse.json({ ok: true, error: null });
            res.cookies.set(SESSION_COOKIE_NAME, token, cookieOptions(maxAge));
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
