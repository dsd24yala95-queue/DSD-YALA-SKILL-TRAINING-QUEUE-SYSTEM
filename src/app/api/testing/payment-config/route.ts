export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getTestingPaymentConfig, isPaymentConfigReady } from "@/lib/testing-payment";

export async function GET() {
    try {
        const config = await getTestingPaymentConfig();
        return NextResponse.json(
            {
                ...config,
                isConfigured: isPaymentConfigReady(config),
            },
            {
                headers: {
                    "Cache-Control": "no-store, no-cache, must-revalidate",
                },
            }
        );
    } catch (error: any) {
        console.error("[Testing Payment Config GET Error]:", error);
        return NextResponse.json(
            { error: "ไม่สามารถโหลดข้อมูลการชำระเงินค่าสมัครทดสอบได้" },
            { status: 500 }
        );
    }
}
