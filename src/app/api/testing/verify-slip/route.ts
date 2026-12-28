export const dynamic = "force-dynamic";

import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth-session";
import { authOptions } from "@/lib/auth-options";
import { prisma } from "@/lib/prisma";
import { uploadPrivateToSupabaseBucket } from "@/lib/supabase";
import {
    getTestingPaymentConfig,
    isPaymentConfigReady,
    matchesConfiguredReceiver,
    detectThirdPartyTransfer,
    signSlipVerificationToken,
    PAYMENT_SLIPS_BUCKET,
    SLIP_MAX_AGE_DAYS,
    SlipMeta,
} from "@/lib/testing-payment";

interface GeminiSlipResult {
    isPaymentSlip?: boolean;
    transRef?: string;
    amount?: number | string;
    dateTimeIso?: string;
    dateTimeDisplay?: string;
    bankName?: string;
    senderName?: string;
    receiverName?: string;
    receiverAccount?: string;
    reason?: string;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
}

function parseSlipDate(isoRaw?: string): Date | null {
    if (!isoRaw || typeof isoRaw !== "string") return null;
    const trimmed = isoRaw.trim();
    if (!trimmed) return null;

    // Normalize Buddhist Era year if AI accidentally returned >= 2400
    const yearMatch = trimmed.match(/^(\d{4})-(.+)$/);
    let normalized = trimmed;
    if (yearMatch) {
        let year = parseInt(yearMatch[1], 10);
        if (year >= 2400) {
            year -= 543;
            normalized = `${year}-${yearMatch[2]}`;
        }
    }

    // If no timezone offset specified, assume Thailand UTC+07:00
    if (!/[Zz]|[+-]\d{2}:?\d{2}$/.test(normalized)) {
        normalized = normalized.includes("T")
            ? `${normalized}+07:00`
            : `${normalized}T00:00:00+07:00`;
    }

    const d = new Date(normalized);
    return Number.isNaN(d.getTime()) ? null : d;
}

export async function POST(req: Request) {
    try {
        const session = await getServerSession(authOptions);
        if (!session || !session.user) {
            return NextResponse.json(
                { verified: false, error: "กรุณาเข้าสู่ระบบก่อนตรวจสอบสลิปโอนเงิน" },
                { status: 401 }
            );
        }

        const apiKey = process.env.GEMINI_API_KEY?.trim();
        if (!apiKey) {
            return NextResponse.json(
                { verified: false, error: "ยังไม่ได้ตั้งค่า GEMINI_API_KEY ในระบบ จึงไม่สามารถตรวจสอบสลิปอัตโนมัติได้" },
                { status: 503 }
            );
        }

        const formData = await req.formData();
        const file = formData.get("file") as File | null;
        const branchId = String(formData.get("branchId") || "").trim();

        if (!branchId) {
            return NextResponse.json(
                { verified: false, error: "ไม่พบรหัสสาขาทดสอบที่ต้องการสมัคร" },
                { status: 400 }
            );
        }

        if (!file || file.size === 0) {
            return NextResponse.json(
                { verified: false, error: "กรุณาอัปโหลดรูปภาพสลิปโอนเงิน" },
                { status: 400 }
            );
        }

        const validTypes = ["image/jpeg", "image/png", "image/webp"];
        if (!validTypes.includes(file.type)) {
            return NextResponse.json(
                { verified: false, error: "รองรับเฉพาะไฟล์รูปภาพ JPG, PNG หรือ WEBP เท่านั้น" },
                { status: 400 }
            );
        }

        if (file.size > 10 * 1024 * 1024) {
            return NextResponse.json(
                { verified: false, error: "ขนาดไฟล์รูปภาพต้องไม่เกิน 10MB" },
                { status: 400 }
            );
        }

        const config = await getTestingPaymentConfig();
        if (!isPaymentConfigReady(config)) {
            return NextResponse.json(
                { verified: false, error: "ระบบยังไม่ได้ตั้งค่าบัญชีรับโอนค่าสมัครทดสอบ กรุณาติดต่อเจ้าหน้าที่" },
                { status: 503 }
            );
        }

        const arrayBuffer = await file.arrayBuffer();
        const base64Data = arrayBufferToBase64(arrayBuffer);

        const prompt = `คุณคือระบบตรวจสอบสลิปโอนเงินธนาคารของประเทศไทย (Thai Bank Transfer / PromptPay Slip Verifier)
โปรดตรวจสอบรูปภาพนี้และตอบกลับเป็น JSON object เท่านั้น ตามโครงสร้างต่อไปนี้ (ห้ามใส่ markdown หรือข้อความอื่นนอก JSON):
{
  "isPaymentSlip": true หรือ false (เป็นสลิปยืนยันการโอนเงินสำเร็จจริงของธนาคารไทย/พร้อมเพย์หรือไม่ ถ้าเป็นรูปอื่น/หน้าจอรอยืนยันยังไม่โอน/รูปตัดต่อชัดเจน ให้ตอบ false),
  "transRef": "รหัสอ้างอิงธุรกรรม (Transaction ID / เลขที่รายการ / Ref No.) แบบไม่มีช่องว่าง ถ้าไม่มีให้ใส่ค่าว่าง",
  "amount": ตัวเลขจำนวนเงินที่โอน (เช่น 100 หรือ 100.00 ไม่ต้องมีคำว่าบาทหรือเครื่องหมายจุลภาค),
  "dateTimeIso": "วันเวลาที่โอนในรูปแบบ ค.ศ. ISO เช่น 2026-12-17T10:30:00+07:00 (แปลงปี พ.ศ. เช่น 69 หรือ 2569 เป็น ค.ศ. 2026 ให้ถูกต้อง)",
  "dateTimeDisplay": "วันเวลาที่โอนตามที่ปรากฏบนสลิป เช่น 17 ธ.ค. 2569 10:30 น.",
  "bankName": "ชื่อธนาคารต้นทางที่ออกสลิป เช่น กรุงไทย, กสิกรไทย, ไทยพาณิชย์, กรุงเทพ, ออมสิน, ttb, กรุงศรี",
  "senderName": "ชื่อผู้โอนตามที่ปรากฏบนสลิป",
  "receiverName": "ชื่อผู้รับโอน/บัญชีปลายทางตามที่ปรากฏบนสลิป",
  "receiverAccount": "เลขบัญชีหรือหมายเลขพร้อมเพย์ปลายทางตามที่ปรากฏบนสลิป (รวมเครื่องหมาย x ถ้าถูกปิดบัง)",
  "reason": "อธิบายสั้น ๆ ภาษาไทยกรณี isPaymentSlip เป็น false หรืออ่านข้อมูลสำคัญไม่ชัด"
}`;

        let modelsToTry = ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash"];
        try {
            const listRes = await fetch("https://generativelanguage.googleapis.com/v1beta/models", {
                headers: { "x-goog-api-key": apiKey },
            });
            if (listRes.ok) {
                const listData = await listRes.json();
                const available: string[] = (listData?.models || [])
                    .filter((m: any) =>
                        Array.isArray(m.supportedGenerationMethods) &&
                        m.supportedGenerationMethods.includes("generateContent") &&
                        typeof m.name === "string" &&
                        /flash/i.test(m.name) &&
                        !/tts|audio|live|image-generation/i.test(m.name)
                    )
                    .map((m: any) => String(m.name).replace(/^models\//, ""))
                    .sort((a: string, b: string) => b.localeCompare(a));
                if (available.length > 0) {
                    modelsToTry = available.slice(0, 4);
                }
            }
        } catch {
            // Keep default models
        }

        let geminiJson: any = null;
        let lastErrDetail = "";

        for (const model of modelsToTry) {
            const geminiRes = await fetch(
                `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "x-goog-api-key": apiKey,
                    },
                    body: JSON.stringify({
                        contents: [
                            {
                                parts: [
                                    { text: prompt },
                                    { inline_data: { mime_type: file.type, data: base64Data } },
                                ],
                            },
                        ],
                        generationConfig: {
                            temperature: 0.1,
                            responseMimeType: "application/json",
                        },
                    }),
                }
            );

            if (geminiRes.ok) {
                geminiJson = await geminiRes.json();
                break;
            }

            const errJson = await geminiRes.json().catch(() => null);
            const apiMsg = errJson?.error?.message || (await geminiRes.text().catch(() => ""));
            lastErrDetail = `${model} (${geminiRes.status}): ${String(apiMsg).slice(0, 140)}`;
            console.error("[Verify Slip] Gemini error:", lastErrDetail);

            if (geminiRes.status === 401 || geminiRes.status === 403) break;
        }

        if (!geminiJson) {
            return NextResponse.json(
                { verified: false, error: `ไม่สามารถเชื่อมต่อระบบตรวจสลิป AI ได้ชั่วคราว (${lastErrDetail || "Unknown error"})` },
                { status: 502 }
            );
        }

        const rawText = geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
        let extracted: GeminiSlipResult = {};
        try {
            extracted = JSON.parse(rawText);
        } catch {
            return NextResponse.json(
                { verified: false, error: "ไม่สามารถอ่านข้อมูลจากรูปสลิปได้ กรุณาอัปโหลดภาพที่คมชัดขึ้น" },
                { status: 422 }
            );
        }

        // 1. Validate that image is a real payment slip
        if (!extracted.isPaymentSlip) {
            return NextResponse.json(
                {
                    verified: false,
                    error: extracted.reason || "รูปภาพนี้ไม่ใช่สลิปยืนยันการโอนเงินที่สมบูรณ์ กรุณาอัปโหลดสลิปโอนเงินฉบับจริง",
                },
                { status: 422 }
            );
        }

        // 2. Validate amount matches configured fee
        const parsedAmount = Number(String(extracted.amount ?? "").replace(/,/g, ""));
        if (Number.isNaN(parsedAmount) || Math.abs(parsedAmount - config.feeAmount) > 0.01) {
            return NextResponse.json(
                {
                    verified: false,
                    error: `ยอดเงินในสลิป (${Number.isNaN(parsedAmount) ? "อ่านไม่ได้" : `${parsedAmount.toLocaleString()} บาท`}) ไม่ตรงกับค่าสมัครทดสอบ (${config.feeAmount.toLocaleString()} บาท) — กรุณาโอนแยก 1 สลิป ต่อ 1 ผู้สมัคร`,
                },
                { status: 422 }
            );
        }

        // 3. Validate receiver account / name matches configured account
        if (!matchesConfiguredReceiver(extracted.receiverName, extracted.receiverAccount, config)) {
            return NextResponse.json(
                {
                    verified: false,
                    error: `บัญชีปลายทางบนสลิป (${extracted.receiverName || extracted.receiverAccount || "ไม่พบข้อมูล"}) ไม่ตรงกับบัญชีรับโอนของ ${config.accountName || "หน่วยงาน"}`,
                },
                { status: 422 }
            );
        }

        // 4. Validate slip age (within last 7 days)
        const slipDate = parseSlipDate(extracted.dateTimeIso);
        if (!slipDate) {
            return NextResponse.json(
                {
                    verified: false,
                    error: "ไม่สามารถอ่านวัน-เวลาที่โอนจากสลิปได้ กรุณาอัปโหลดรูปสลิปเต็มใบที่เห็นวันเวลาชัดเจน",
                },
                { status: 422 }
            );
        }

        const nowMs = Date.now();
        const maxAgeMs = SLIP_MAX_AGE_DAYS * 24 * 60 * 60 * 1000;
        const futureGraceMs = 24 * 60 * 60 * 1000; // 1 day buffer for timezone/clock variance
        if (nowMs - slipDate.getTime() > maxAgeMs) {
            return NextResponse.json(
                {
                    verified: false,
                    error: `สลิปโอนเงินนี้เก่าเกิน ${SLIP_MAX_AGE_DAYS} วัน (${extracted.dateTimeDisplay || extracted.dateTimeIso}) กรุณาใช้สลิปที่โอนภายใน ${SLIP_MAX_AGE_DAYS} วันล่าสุด`,
                },
                { status: 422 }
            );
        }
        if (slipDate.getTime() - nowMs > futureGraceMs) {
            return NextResponse.json(
                {
                    verified: false,
                    error: "วันเวลาบนสลิปไม่ถูกต้อง (เป็นเวลาในอนาคต) กรุณาตรวจสอบสลิปอีกครั้ง",
                },
                { status: 422 }
            );
        }

        // 5. Validate transaction reference & check duplicate slip in DB
        const transRef = String(extracted.transRef || "").replace(/\s+/g, "").trim();
        if (!transRef || transRef.length < 6) {
            return NextResponse.json(
                {
                    verified: false,
                    error: "ไม่พบเลขอ้างอิงธุรกรรม (Ref No.) บนสลิป กรุณาอัปโหลดสลิปฉบับเต็มที่เห็นเลขอ้างอิงชัดเจน",
                },
                { status: 422 }
            );
        }

        const existingSlip = await prisma.queueBooking.findUnique({
            where: { slipTransRef: transRef },
            select: { id: true, itemName: true },
        });
        if (existingSlip) {
            return NextResponse.json(
                {
                    verified: false,
                    error: `สลิปเลขอ้างอิง "${transRef}" ถูกใช้งานในการสมัครไปแล้ว ไม่สามารถนำสลิปเดิมมาใช้ซ้ำได้`,
                },
                { status: 409 }
            );
        }

        // 6. Upload verified slip to Supabase PRIVATE bucket
        const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
        const randomId = crypto.randomUUID();
        const storagePath = `slips/${session.user.id}/${randomId}.${ext}`;
        const upload = await uploadPrivateToSupabaseBucket(
            new Uint8Array(arrayBuffer),
            PAYMENT_SLIPS_BUCKET,
            storagePath,
            file.type
        );

        if (upload.error || !upload.path) {
            return NextResponse.json(
                { verified: false, error: upload.error || "ไม่สามารถบันทึกไฟล์สลิปได้ กรุณาลองใหม่อีกครั้ง" },
                { status: 500 }
            );
        }

        const slipUrl = `/api/testing/slip/${upload.path}`;

        // 7. Check third-party transfer (informational only — NEVER blocks)
        const userRecord = await prisma.user.findUnique({
            where: { id: session.user.id },
            select: { fullName: true },
        });
        const applicantName = userRecord?.fullName || session.user.name || "";
        const isThirdPartyTransfer = detectThirdPartyTransfer(extracted.senderName, applicantName);

        const slipMeta: SlipMeta = {
            bankName: extracted.bankName || "",
            senderName: extracted.senderName || "",
            receiverName: extracted.receiverName || "",
            receiverAccount: extracted.receiverAccount || "",
            dateTimeIso: slipDate.toISOString(),
            dateTimeDisplay: extracted.dateTimeDisplay || "",
            isThirdPartyTransfer,
        };

        // 8. Sign short-lived verification token
        const verificationToken = await signSlipVerificationToken({
            userId: session.user.id,
            branchId,
            slipUrl,
            slipTransRef: transRef,
            slipAmount: parsedAmount,
            slipMeta,
        });

        return NextResponse.json({
            verified: true,
            verificationToken,
            slipUrl,
            slipSummary: {
                transRef,
                amount: parsedAmount,
                ...slipMeta,
            },
        });
    } catch (error: any) {
        console.error("[Verify Slip API Error]:", error);
        return NextResponse.json(
            { verified: false, error: error.message || "เกิดข้อผิดพลาดในการตรวจสอบสลิป" },
            { status: 500 }
        );
    }
}
