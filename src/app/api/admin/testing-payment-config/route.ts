export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { checkStaffAuth } from "@/lib/auth-guard";
import { uploadPrivateToSupabaseBucket } from "@/lib/supabase";
import {
    getTestingPaymentConfig,
    saveTestingPaymentConfig,
    PAYMENT_SLIPS_BUCKET,
} from "@/lib/testing-payment";

export async function GET() {
    try {
        const { errorResponse } = await checkStaffAuth();
        if (errorResponse) return errorResponse;

        const config = await getTestingPaymentConfig();
        return NextResponse.json(config);
    } catch (error: any) {
        console.error("[Admin Testing Payment Config GET Error]:", error);
        return NextResponse.json({ error: "ไม่สามารถโหลดการตั้งค่าการชำระเงินได้" }, { status: 500 });
    }
}

export async function POST(req: Request) {
    try {
        const { errorResponse } = await checkStaffAuth();
        if (errorResponse) return errorResponse;

        const contentType = req.headers.get("content-type") || "";
        const current = await getTestingPaymentConfig();

        let feeAmount = current.feeAmount;
        let bankName = current.bankName;
        let accountName = current.accountName;
        let accountNumber = current.accountNumber;
        let promptPayId = current.promptPayId;
        let qrImageUrl = current.qrImageUrl;
        let note = current.note;

        if (contentType.includes("multipart/form-data")) {
            const formData = await req.formData();
            const rawFee = formData.get("feeAmount");
            if (rawFee !== null) feeAmount = Math.max(0, Number(rawFee) || 0);
            if (formData.has("bankName")) bankName = String(formData.get("bankName") || "");
            if (formData.has("accountName")) accountName = String(formData.get("accountName") || "");
            if (formData.has("accountNumber")) accountNumber = String(formData.get("accountNumber") || "");
            if (formData.has("promptPayId")) promptPayId = String(formData.get("promptPayId") || "");
            if (formData.has("note")) note = String(formData.get("note") || "");
            if (formData.get("removeQr") === "true") {
                qrImageUrl = "";
            }

            const qrFile = formData.get("qrFile") as File | null;
            if (qrFile && qrFile.size > 0) {
                const validTypes = ["image/jpeg", "image/png", "image/webp"];
                if (!validTypes.includes(qrFile.type)) {
                    return NextResponse.json(
                        { error: "รองรับเฉพาะไฟล์รูปภาพ QR (JPG, PNG, WEBP)" },
                        { status: 400 }
                    );
                }
                if (qrFile.size > 5 * 1024 * 1024) {
                    return NextResponse.json(
                        { error: "ขนาดรูป QR Code ต้องไม่เกิน 5MB" },
                        { status: 400 }
                    );
                }

                const ext = qrFile.type === "image/png" ? "png" : qrFile.type === "image/webp" ? "webp" : "jpg";
                const filePath = `qr/testing_qr_${Date.now()}.${ext}`;
                const bytes = new Uint8Array(await qrFile.arrayBuffer());

                const upload = await uploadPrivateToSupabaseBucket(
                    bytes,
                    PAYMENT_SLIPS_BUCKET,
                    filePath,
                    qrFile.type
                );
                if (upload.error || !upload.path) {
                    return NextResponse.json(
                        { error: upload.error || "อัปโหลดรูป QR Code ไม่สำเร็จ" },
                        { status: 500 }
                    );
                }
                qrImageUrl = `/api/testing/slip/${upload.path}`;
            }
        } else {
            const body = await req.json();
            if (body.feeAmount !== undefined) feeAmount = Math.max(0, Number(body.feeAmount) || 0);
            if (typeof body.bankName === "string") bankName = body.bankName;
            if (typeof body.accountName === "string") accountName = body.accountName;
            if (typeof body.accountNumber === "string") accountNumber = body.accountNumber;
            if (typeof body.promptPayId === "string") promptPayId = body.promptPayId;
            if (typeof body.qrImageUrl === "string") qrImageUrl = body.qrImageUrl;
            if (typeof body.note === "string") note = body.note;
        }

        const saved = await saveTestingPaymentConfig({
            feeAmount,
            bankName,
            accountName,
            accountNumber,
            promptPayId,
            qrImageUrl,
            note,
        });

        return NextResponse.json({ success: true, config: saved });
    } catch (error: any) {
        console.error("[Admin Testing Payment Config POST Error]:", error);
        return NextResponse.json(
            { error: error.message || "ไม่สามารถบันทึกการตั้งค่าการชำระเงินได้" },
            { status: 500 }
        );
    }
}
