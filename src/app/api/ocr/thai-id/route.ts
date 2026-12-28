import { NextResponse } from "next/server";
import { resolveDopaAddressNames } from "@/lib/dopaAddressCodes";

interface OcrExtractedFields {
    titleTh?: string;
    firstNameTh?: string;
    lastNameTh?: string;
    firstNameEn?: string;
    lastNameEn?: string;
    citizenId?: string;
    birthDateIso?: string;
    gender?: string;
    houseNo?: string;
    moo?: string;
    soi?: string;
    street?: string;
    subdistrict?: string;
    district?: string;
    province?: string;
}

function normalizeTitleCode(raw?: string): string {
    const s = (raw || "").trim();
    if (s === "นาย" || s === "Mr." || s === "001") return "001";
    if (s === "นาง" || s === "Mrs." || s === "002") return "002";
    if (s === "นางสาว" || s === "น.ส." || s === "Miss" || s === "Ms." || s === "003") return "003";
    if (s === "เด็กชาย" || s === "ด.ช." || s === "004") return "004";
    if (s === "เด็กหญิง" || s === "ด.ญ." || s === "005") return "005";
    return "001";
}

function normalizeBirthDate(raw?: string): string {
    if (!raw) return "";
    const m = raw.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (!m) return "";
    let y = parseInt(m[1], 10);
    if (y >= 2400) y -= 543;
    const month = String(parseInt(m[2], 10)).padStart(2, "0");
    const day = String(parseInt(m[3], 10)).padStart(2, "0");
    if (y < 1900 || y > 2100) return "";
    return `${y}-${month}-${day}`;
}

function cleanAddressToken(raw?: string): string {
    if (!raw) return "";
    return raw
        .trim()
        .replace(/^(จังหวัด|จ\.|อำเภอ|อ\.|เขต|ตำบล|ต\.|แขวง|หมู่ที่|หมู่|ม\.)\s*/g, "")
        .trim();
}

export async function POST(req: Request) {
    try {
        const apiKey = process.env.GEMINI_API_KEY?.trim();
        if (!apiKey) {
            return NextResponse.json(
                { error: "ยังไม่ได้ตั้งค่า GEMINI_API_KEY ในระบบ (Cloudflare Workers Secrets)" },
                { status: 503 }
            );
        }

        const body = await req.json();
        const rawImage = typeof body?.imageBase64 === "string" ? body.imageBase64.trim() : "";
        if (!rawImage) {
            return NextResponse.json({ error: "ไม่พบข้อมูลรูปภาพบัตรประชาชน" }, { status: 400 });
        }

        const match = rawImage.match(/^data:(image\/\w+);base64,(.+)$/);
        const mimeType = match ? match[1] : "image/jpeg";
        const base64Data = match ? match[2] : rawImage;

        if (base64Data.length > 5_500_000) {
            return NextResponse.json({ error: "ขนาดไฟล์รูปภาพใหญ่เกินไป" }, { status: 400 });
        }

        const prompt = `อ่านข้อมูลจากภาพบัตรประชาชนไทย (Thai National ID Card) นี้ และตอบกลับเป็น JSON object เท่านั้นตาม key ต่อไปนี้ (ถ้าอ่านไม่ออกให้ใส่ค่าว่าง ""):
{
  "titleTh": "คำนำหน้าชื่อภาษาไทย เช่น นาย, นาง, นางสาว",
  "firstNameTh": "ชื่อภาษาไทย (ไม่รวมคำนำหน้า)",
  "lastNameTh": "นามสกุลภาษาไทย",
  "firstNameEn": "ชื่อภาษาอังกฤษ (ไม่รวมคำนำหน้า)",
  "lastNameEn": "นามสกุลภาษาอังกฤษ",
  "citizenId": "เลขประจำตัวประชาชน 13 หลัก (ตัวเลขติดกันเท่านั้น)",
  "birthDateIso": "วันเกิดในรูปแบบ ค.ศ. YYYY-MM-DD (แปลงจาก พ.ศ. เป็น ค.ศ. ให้ถูกต้อง)",
  "gender": "1 ถ้าเป็นชาย (นาย/ด.ช./Mr.), 2 ถ้าเป็นหญิง (นาง/นางสาว/ด.ญ./Mrs./Miss)",
  "houseNo": "บ้านเลขที่",
  "moo": "หมู่ที่ (เฉพาะตัวเลข)",
  "soi": "ซอย (ถ้ามี)",
  "street": "ถนน (ถ้ามี)",
  "subdistrict": "ชื่อตำบลหรือแขวง (ไม่ต้องมีคำว่า ต./ตำบล/แขวง)",
  "district": "ชื่ออำเภอหรือเขต (ไม่ต้องมีคำว่า อ./อำเภอ/เขต)",
  "province": "ชื่อจังหวัด (ไม่ต้องมีคำว่า จ./จังหวัด)"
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
            // Keep default list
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
                                    { inline_data: { mime_type: mimeType, data: base64Data } },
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
            lastErrDetail = `${model} (${geminiRes.status}): ${String(apiMsg).slice(0, 160)}`;
            console.error("[OCR Thai ID] Gemini error:", lastErrDetail);

            // If key is invalid (400/401/403), no need to retry other models
            if (geminiRes.status === 401 || geminiRes.status === 403) break;
        }

        if (!geminiJson) {
            return NextResponse.json(
                { error: `ไม่สามารถประมวลผล OCR ได้ (${lastErrDetail || "Unknown error"})` },
                { status: 502 }
            );
        }
        const rawText = geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
        let extracted: OcrExtractedFields = {};
        try {
            extracted = JSON.parse(rawText);
        } catch {
            return NextResponse.json({ error: "ไม่สามารถตีความข้อมูลจากบัตรได้ กรุณาถ่ายภาพให้ชัดเจน" }, { status: 422 });
        }

        const cid = String(extracted.citizenId || "").replace(/\D/g, "").slice(0, 13);
        const titleCode = normalizeTitleCode(extracted.titleTh);
        const gender =
            extracted.gender === "1" || extracted.gender === "2"
                ? extracted.gender
                : titleCode === "001" || titleCode === "004"
                    ? "1"
                    : "2";

        const rawProv = cleanAddressToken(extracted.province);
        const rawDist = cleanAddressToken(extracted.district);
        const rawSub = cleanAddressToken(extracted.subdistrict);

        const resolvedAddr = resolveDopaAddressNames(rawProv, rawDist, rawSub);

        const draft = {
            reg_title: titleCode,
            reg_firstname: String(extracted.firstNameTh || "").trim(),
            reg_lastname: String(extracted.lastNameTh || "").trim(),
            reg_firstnameEng: String(extracted.firstNameEn || "").trim(),
            reg_lastnameEng: String(extracted.lastNameEn || "").trim(),
            reg_citizenid: cid,
            reg_birth: normalizeBirthDate(extracted.birthDateIso),
            gender,
            nationality: "099",
            reg_address_no: String(extracted.houseNo || "").trim(),
            reg_address_moo: cleanAddressToken(extracted.moo),
            reg_address_soi: String(extracted.soi || "").trim(),
            reg_address_street: String(extracted.street || "").trim(),
            reg_address_province: resolvedAddr.provinceCode || rawProv,
            reg_address_district: resolvedAddr.districtName || rawDist,
            reg_address_subdistrict: resolvedAddr.subdistrictName || rawSub,
        };

        return NextResponse.json({
            succeeded: Boolean(draft.reg_citizenid || draft.reg_firstname),
            message: draft.reg_firstname
                ? `สแกนบัตรสำเร็จ: ${draft.reg_firstname} ${draft.reg_lastname}`
                : "อ่านข้อมูลจากภาพได้ไม่ครบ กรุณาตรวจสอบและกรอกเพิ่มเติม",
            draft,
        });
    } catch (error: any) {
        console.error("[OCR Thai ID Error]:", error);
        return NextResponse.json({ error: error?.message || "เกิดข้อผิดพลาดในการสแกนบัตร" }, { status: 500 });
    }
}
