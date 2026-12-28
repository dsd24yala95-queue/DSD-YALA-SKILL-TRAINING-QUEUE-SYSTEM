import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { env } from "cloudflare:workers";

export const SESSION_COOKIE_NAME = "dsd.session-token";
export const MAX_SESSION_SECONDS = 1 * 60 * 60; // 1 hour (Staff/Admin)
export const MEMBER_SESSION_SECONDS = 24 * 60 * 60; // 24 hours (Member)
export const FORCE_RELOGIN_SECONDS = 24 * 60 * 60; // 24 hours max age

export interface SessionUser {
    id: string;
    role: string;
    department?: string | null;
    phoneNumber?: string;
    idCard?: string | null;
    email?: string | null;
    name?: string | null;
    memberId?: string | null;
    mustChangePassword?: boolean;
}

export interface SessionData {
    user: SessionUser;
    expires: string;
}

function getSecretKey(): Uint8Array {
    const cfEnv = env as unknown as { NEXTAUTH_SECRET?: string };
    const secret = cfEnv?.NEXTAUTH_SECRET || process.env.NEXTAUTH_SECRET || "dsd-yala-dev-fallback-secret-key";
    return new TextEncoder().encode(secret);
}

export async function signSessionToken(user: SessionUser): Promise<string> {
    const now = Math.floor(Date.now() / 1000);
    const ttl = user.role === "member" ? MEMBER_SESSION_SECONDS : MAX_SESSION_SECONDS;
    return new SignJWT({
        id: user.id,
        role: user.role,
        department: user.department ?? null,
        phoneNumber: user.phoneNumber ?? "",
        idCard: user.idCard ?? null,
        email: user.email ?? null,
        name: user.name ?? null,
        memberId: user.memberId ?? null,
        mustChangePassword: Boolean(user.mustChangePassword),
        loginAt: now,
    })
        .setProtectedHeader({ alg: "HS256" })
        .setIssuedAt(now)
        .setExpirationTime(now + ttl)
        .sign(getSecretKey());
}

export async function verifySessionToken(token?: string | null): Promise<(SessionUser & { loginAt?: number; expired?: boolean }) | null> {
    if (!token) return null;
    try {
        const { payload } = await jwtVerify(token, getSecretKey());
        const loginAt = typeof payload.loginAt === "number" ? payload.loginAt : undefined;
        if (loginAt) {
            const age = Math.floor(Date.now() / 1000) - loginAt;
            if (age > FORCE_RELOGIN_SECONDS) {
                return null;
            }
        }
        if (!payload.id || typeof payload.id !== "string") return null;
        return {
            id: payload.id,
            role: (payload.role as string) || "member",
            department: (payload.department as string | null) ?? null,
            phoneNumber: (payload.phoneNumber as string) || "",
            idCard: (payload.idCard as string | null) ?? null,
            email: (payload.email as string | null) ?? null,
            name: (payload.name as string | null) ?? null,
            memberId: (payload.memberId as string | null) ?? null,
            mustChangePassword: Boolean(payload.mustChangePassword),
            loginAt,
        };
    } catch {
        return null;
    }
}

export async function getServerSession(_authOptions?: unknown): Promise<SessionData | null> {
    try {
        const cookieStore = await cookies();
        const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
        const user = await verifySessionToken(token);
        if (!user) return null;
        return {
            user,
            expires: new Date(Date.now() + MAX_SESSION_SECONDS * 1000).toISOString(),
        };
    } catch {
        return null;
    }
}

export async function getTokenFromRequest(req: NextRequest) {
    const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
    return verifySessionToken(token);
}
