import { withAuth } from "next-auth/middleware";
import { NextResponse } from "next/server";
import { hasStaffPermission } from "@/lib/auth-guard";

export default withAuth(
    function middleware(req) {
        const token = req.nextauth.token;
        if (!token || (token as { expired?: boolean }).expired) {
            return NextResponse.redirect(new URL("/login/admin", req.url));
        }

        const role = (token.role as string | undefined) ?? null;
        if (!hasStaffPermission(role)) {
            return NextResponse.redirect(new URL("/", req.url));
        }

        return NextResponse.next();
    },
    {
        callbacks: {
            authorized: ({ token }) => Boolean(token && !(token as { expired?: boolean }).expired),
        },
        pages: {
            signIn: "/login/admin",
        },
    }
);

export const config = {
    matcher: ["/admin/:path*"],
};
