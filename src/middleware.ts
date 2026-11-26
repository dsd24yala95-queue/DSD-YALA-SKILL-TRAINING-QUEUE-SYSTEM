import { getToken } from "next-auth/jwt";
import { NextRequest, NextResponse } from "next/server";

const STAFF_ROLES = ["admin", "officer_training", "officer_test", "officer_registrar"];

function hasStaffRole(userRole?: string | null): boolean {
    if (!userRole) return false;
    return userRole
        .split(",")
        .map((r) => r.trim())
        .some((r) => STAFF_ROLES.includes(r));
}

export async function middleware(req: NextRequest) {
    try {
        const token = await getToken({
            req,
            secret: process.env.NEXTAUTH_SECRET || (process.env.NODE_ENV === "production" ? undefined : "your-secret-key-for-dev"),
        });

        if (!token || (token as { expired?: boolean }).expired) {
            const loginUrl = new URL("/login/admin", req.url);
            return NextResponse.redirect(loginUrl);
        }

        const role = (token.role as string | undefined) ?? null;
        if (!hasStaffRole(role)) {
            return NextResponse.redirect(new URL("/", req.url));
        }

        return NextResponse.next();
    } catch (error) {
        console.error("[Middleware Error]:", error);
        return NextResponse.redirect(new URL("/login/admin", req.url));
    }
}

export const config = {
    matcher: ["/admin/:path*"],
};
