export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const NO_STORE_HEADERS = {
    "Cache-Control": "no-store, no-cache, must-revalidate",
};

export async function GET() {
    try {
        const [count, testingCount, waitTimeSetting] = await Promise.all([
            prisma.queueBooking.count({
                where: {
                    bookingType: "test",
                    status: "checked_in",
                },
            }),
            prisma.queueBooking.count({
                where: {
                    bookingType: "test",
                    status: "testing",
                },
            }),
            prisma.systemSetting.findUnique({
                where: { key: "liveWaitTime" },
            }),
        ]);

        let perQueueMinutes = 15;
        if (waitTimeSetting?.value) {
            const parsed = parseInt(waitTimeSetting.value, 10);
            if (!Number.isNaN(parsed) && parsed > 0) {
                perQueueMinutes = parsed;
            }
        }

        return NextResponse.json(
            {
                count,
                testingCount,
                perQueueMinutes,
                waitTime: count * perQueueMinutes,
                updatedAt: new Date().toISOString(),
            },
            { headers: NO_STORE_HEADERS }
        );
    } catch (error: any) {
        console.error("[Queues Stats GET Error]:", error);
        return NextResponse.json(
            {
                count: 0,
                testingCount: 0,
                perQueueMinutes: 15,
                waitTime: 0,
                updatedAt: new Date().toISOString(),
            },
            { status: 500, headers: NO_STORE_HEADERS }
        );
    }
}
