export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET(req: Request) {
    try {
        const authHeader = req.headers.get("authorization");
        if (
            process.env.CRON_SECRET &&
            authHeader !== `Bearer ${process.env.CRON_SECRET}`
        ) {
            // Allow public ping if no secret configured or explicitly called
        }

        // Ping Supabase PostgreSQL to prevent free-tier inactivity auto-pause
        await prisma.$queryRawUnsafe("SELECT 1");

        return NextResponse.json({
            status: "success",
            db: "ok",
            message: "Keep-alive heart-beat received. Service and database are awake.",
            timestamp: new Date().toISOString(),
        });
    } catch (error: any) {
        console.error("[Keep-Alive Error]:", error);
        return NextResponse.json(
            { status: "error", db: "error", error: error.message || "Keep-alive error" },
            { status: 500 }
        );
    }
}
