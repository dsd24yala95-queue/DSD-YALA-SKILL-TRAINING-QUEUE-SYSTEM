import { NextRequest, NextResponse } from "next/server";
import { getTokenFromRequest } from "@/lib/auth-session";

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
        const token = await getTokenFromRequest(req);
        if (!token) {
            return NextResponse.redirect(new URL("/login/admin", req.url));
        }
        if (!hasStaffRole(token.role)) {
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
