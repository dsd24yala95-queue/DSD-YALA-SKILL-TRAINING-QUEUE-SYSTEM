import { PDFDocument, PDFFont, PDFPage, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { PROVINCE_CODE_TO_NAME, resolveDopaAddressNames } from "@/lib/dopaAddressCodes";
import { parseProfileJson } from "@/lib/jsonEngine";

export interface PdfCourseInfo {
    formType?: "training" | "test";
    department?: string;
    coursename?: string;
    regist_training?: string | number;
    regist_testing?: string | number;
    regist_training_title?: string;
    regist_testing_title?: string;
    regist_testing_level?: string;
    regist_training_hours?: string;
    fromDate?: string | Date | null;
    toDate?: string | Date | null;
}

export interface PdfApplicantInput {
    fullName?: string;
    phoneNumber?: string;
    email?: string;
    idCard?: string;
    profileJson?: string | Record<string, unknown> | null;
}

const THAI_MONTHS = [
    "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
    "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
];

let cachedTemplateBytes: ArrayBuffer | null = null;
let cachedTestingTemplateBytes: ArrayBuffer | null = null;
let cachedFontBytes: ArrayBuffer | null = null;
let cachedQrBytes: ArrayBuffer | null = null;

export function resolveApplicationFormType(course?: PdfCourseInfo): "training" | "test" {
    if (course?.formType === "test") return "test";
    if (course?.formType === "training") return "training";
    const rt = str(course?.regist_testing);
    if (rt === "1" || rt.toLowerCase() === "true") return "test";
    if (str(course?.regist_testing_title) && !str(course?.regist_training_title)) return "test";
    return "training";
}

async function loadTemplateAndFont(formType: "training" | "test" = "training"): Promise<{
    templateBytes: ArrayBuffer;
    fontBytes: ArrayBuffer;
    qrBytes: ArrayBuffer | null;
}> {
    if (formType === "test") {
        if (!cachedTestingTemplateBytes) {
            const res = await fetch("/templates/testing-application-form.pdf");
            if (!res.ok) throw new Error("ไม่สามารถโหลดไฟล์เทมเพลตใบสมัครทดสอบ (F-SDD-01) ได้");
            cachedTestingTemplateBytes = await res.arrayBuffer();
        }
    } else if (!cachedTemplateBytes) {
        const res = await fetch("/templates/application-form.pdf");
        if (!res.ok) throw new Error("ไม่สามารถโหลดไฟล์เทมเพลตใบสมัคร PDF ได้");
        cachedTemplateBytes = await res.arrayBuffer();
    }
    if (!cachedFontBytes) {
        const res = await fetch("/templates/THSarabun.ttf");
        if (!res.ok) throw new Error("ไม่สามารถโหลดฟอนต์ภาษาไทย (THSarabun.ttf) ได้");
        cachedFontBytes = await res.arrayBuffer();
    }
    if (formType === "training" && !cachedQrBytes) {
        try {
            const res = await fetch("/qrcode.png");
            if (res.ok) {
                cachedQrBytes = await res.arrayBuffer();
            }
        } catch {
            // Optional QR image
        }
    }
    return {
        templateBytes: formType === "test" ? cachedTestingTemplateBytes! : cachedTemplateBytes!,
        fontBytes: cachedFontBytes,
        qrBytes: formType === "training" ? cachedQrBytes : null,
    };
}

function str(val: unknown): string {
    return val === null || val === undefined ? "" : String(val).trim();
}

function parseCode(val: unknown): number {
    const s = str(val);
    if (!s) return -1;
    const n = Number.parseInt(s, 10);
    return Number.isNaN(n) ? -1 : n;
}

function parseDateSafe(val: unknown): Date | null {
    if (!val) return null;
    if (val instanceof Date) return Number.isNaN(val.getTime()) ? null : val;
    const raw = String(val).trim();
    if (!raw || raw.startsWith("0001-")) return null;
    const dt = new Date(raw);
    return Number.isNaN(dt.getTime()) ? null : dt;
}

function toBuddhistYear(y: number): number {
    return y >= 2400 ? y : y + 543;
}

function formatThaiDateFull(val: unknown): string {
    const d = parseDateSafe(val);
    if (!d) return "";
    return `${d.getDate()} ${THAI_MONTHS[d.getMonth()]} ${toBuddhistYear(d.getFullYear())}`;
}

function formatCompactDate(val: unknown): string {
    const d = parseDateSafe(val);
    if (!d) return "";
    return `${d.getDate()}/${d.getMonth() + 1}/${toBuddhistYear(d.getFullYear())}`;
}

function getTitleName(code: string): string {
    switch (code) {
        case "001": return "นาย";
        case "002": return "นาง";
        case "003": return "นางสาว";
        case "004": return "เด็กชาย";
        case "005": return "เด็กหญิง";
        default: return code;
    }
}

function resolveCareerBranch(workGroup: string, industryDesc: string): number {
    if (industryDesc && industryDesc !== "00") {
        const map: Record<string, number> = {
            "41": 1, "42": 1, "43": 1, "68": 1,
            "01": 2, "02": 2, "03": 2,
            "69": 3, "70": 3, "71": 3, "73": 3, "74": 3, "77": 3, "78": 3, "80": 3, "81": 3, "82": 3, "84": 3,
            "19": 4, "20": 4, "21": 4, "22": 4,
            "85": 5,
            "17": 6, "18": 6, "58": 6, "59": 6, "60": 6,
            "72": 7,
            "28": 8, "32": 8, "33": 8,
            "75": 9, "86": 9, "87": 9, "88": 9,
            "55": 10, "79": 10, "90": 10, "91": 10, "92": 10, "93": 10,
            "61": 11, "62": 11, "63": 11,
            "64": 12, "65": 12, "66": 12,
            "46": 13, "47": 13, "56": 13, "94": 13, "95": 13, "96": 13, "97": 13, "98": 13, "99": 13,
            "29": 14, "30": 14, "45": 14,
            "10": 15, "11": 15, "12": 15,
            "35": 16, "36": 16, "37": 16, "38": 16, "39": 16,
            "16": 17, "31": 17,
            "13": 18, "14": 18, "15": 18,
            "26": 19, "27": 19,
            "49": 21, "50": 21, "51": 21, "52": 21, "53": 21,
            "23": 22, "24": 22, "25": 22,
            "05": 23, "06": 23, "07": 23, "08": 23, "09": 23,
        };
        if (map[industryDesc]) return map[industryDesc];
    }
    if (workGroup && workGroup !== "00") {
        const wgMap: Record<string, number> = {
            "01": 2, "02": 9, "03": 20, "04": 21, "05": 14,
            "06": 4, "07": 4, "08": 11, "09": 10, "10": 13,
        };
        if (wgMap[workGroup]) return wgMap[workGroup];
    }
    return 0;
}

function drawText(page: PDFPage, font: PDFFont, text: unknown, x: number, y: number, size = 14.5) {
    const clean = text === null || text === undefined ? "" : String(text).trim();
    if (!clean) return;
    page.drawText(clean, { x, y, size, font, color: rgb(0, 0, 0) });
}

function drawTextFit(
    page: PDFPage,
    font: PDFFont,
    text: unknown,
    x: number,
    y: number,
    maxWidth: number,
    defaultSize = 11.5,
    minSize = 7.5
) {
    const clean = text === null || text === undefined ? "" : String(text).trim();
    if (!clean) return;
    let size = defaultSize;
    while (size > minSize && font.widthOfTextAtSize(clean, size) > maxWidth) {
        size -= 0.5;
    }
    page.drawText(clean, { x, y, size, font, color: rgb(0, 0, 0) });
}

function drawCheck(page: PDFPage, x: number, y: number) {
    page.drawLine({ start: { x: x + 1, y: y + 3 }, end: { x: x + 4, y }, thickness: 1.2, color: rgb(0, 0, 0) });
    page.drawLine({ start: { x: x + 4, y }, end: { x: x + 10, y: y + 8 }, thickness: 1.2, color: rgb(0, 0, 0) });
}

function drawCheckCompact(page: PDFPage, x: number, y: number) {
    // Centered checkmark calibrated for F-SDD-01 Rev.01 checkbox glyph (❑)
    page.drawLine({ start: { x: x + 1.2, y: y + 3.2 }, end: { x: x + 3.4, y: y + 1.0 }, thickness: 1.15, color: rgb(0, 0, 0) });
    page.drawLine({ start: { x: x + 3.4, y: y + 1.0 }, end: { x: x + 7.8, y: y + 6.8 }, thickness: 1.15, color: rgb(0, 0, 0) });
}

function resolveGenderText(val: unknown): string {
    const s = str(val).toLowerCase();
    if (s === "1" || s === "male" || s === "m" || s === "ชาย") return "ชาย";
    if (s === "2" || s === "female" || s === "f" || s === "หญิง") return "หญิง";
    return str(val);
}

function resolveNationalityText(val: unknown): string {
    const s = str(val);
    if (!s || s === "099" || s === "99") return s ? "ไทย" : "";
    return s;
}

function resolveSalaryBucket(val: unknown): number {
    const raw = str(val).replace(/[–—]/g, "-").replace(/,/g, "").replace(/\s+/g, " ");
    if (!raw) return 0;
    if (raw.includes("1 - 5000") || raw.includes("1-5000")) return 1;
    if (raw.includes("5001 - 9000") || raw.includes("5001-9000")) return 2;
    if (raw.includes("9001 - 15000") || raw.includes("9001-15000")) return 3;
    if (raw.includes("15001 - 20000") || raw.includes("15001-20000")) return 4;
    if (raw.includes("20001 - 30000") || raw.includes("20001-30000")) return 5;
    if (raw.includes("30001 - 40000") || raw.includes("30001-40000")) return 6;
    if (raw.includes("40001")) return 7;
    const num = Number(raw.replace(/[^\d.]/g, ""));
    if (!Number.isFinite(num) || num <= 0) return 0;
    if (num <= 5000) return 1;
    if (num <= 9000) return 2;
    if (num <= 15000) return 3;
    if (num <= 20000) return 4;
    if (num <= 30000) return 5;
    if (num <= 40000) return 6;
    return 7;
}

function formatDayMonthYearParts(val: unknown): { d: string; m: string; y: string } | null {
    const dt = parseDateSafe(val);
    if (!dt) return null;
    return {
        d: String(dt.getDate()),
        m: THAI_MONTHS[dt.getMonth()],
        y: String(toBuddhistYear(dt.getFullYear())),
    };
}

function decodeBase64ToBytes(raw: string): Uint8Array {
    const clean = raw.replace(/^data:image\/\w+;base64,/, "").trim();
    const bin = atob(clean);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
        bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
}

function normalizeApplicant(input: PdfApplicantInput): Record<string, unknown> {
    const rawJson =
        typeof input.profileJson === "string"
            ? input.profileJson
            : input.profileJson
                ? JSON.stringify(input.profileJson)
                : "{}";
    const parsed = parseProfileJson(rawJson) as unknown as Record<string, unknown>;

    if (!parsed.reg_firstname && input.fullName) {
        const parts = String(input.fullName).trim().split(/\s+/);
        parsed.reg_firstname = parts[0] || "";
        parsed.reg_lastname = parts.slice(1).join(" ");
    }
    if (!parsed.reg_telephone && input.phoneNumber) {
        parsed.reg_telephone = input.phoneNumber;
    }
    if (!parsed.reg_citizenid && input.idCard) {
        parsed.reg_citizenid = input.idCard;
    }
    if (!parsed.reg_email && input.email) {
        parsed.reg_email = input.email;
    }
    return parsed;
}

/**
 * Fill official 1-page F-SDD-01 Rev.01 Date 30/12/63 (Standard Skill Testing form).
 * Exported with explicit buffer injection so automated visual calibration tests can run in Node.
 */
export async function fillTestingApplicationDocFromBytes(
    templateBytes: ArrayBuffer | Uint8Array,
    fontBytes: ArrayBuffer | Uint8Array,
    input: PdfApplicantInput,
    course?: PdfCourseInfo
): Promise<PDFDocument> {
    const pdfDoc = await PDFDocument.load(templateBytes);
    pdfDoc.registerFontkit(fontkit);
    const font = await pdfDoc.embedFont(fontBytes);
    const page = pdfDoc.getPages()[0];
    const jobj = normalizeApplicant(input);

    // Header: Department & Testing checkbox
    drawTextFit(
        page,
        font,
        course?.department || "สถาบันพัฒนาฝีมือแรงงาน 24 ยะลา",
        251,
        751.4,
        252,
        13.5
    );
    // Always tick "ทดสอบมาตรฐานฝีมือแรงงานแห่งชาติ"
    drawCheckCompact(page, 230.9, 709.6);

    // Branch name, level & date range (ประเภทผู้สมัครเว้นว่างให้ติ๊กเองหน้างานตามข้อตกลง)
    const branchTitle = str(course?.regist_testing_title) || str(course?.coursename);
    drawTextFit(page, font, branchTitle, 98, 672.7, 198, 13.5);
    drawTextFit(page, font, str(course?.regist_testing_level), 362, 672.7, 72, 13.5);

    const fromStr = formatCompactDate(course?.fromDate);
    const toStr = formatCompactDate(course?.toDate);
    if (fromStr || toStr) {
        const rangeText = fromStr && toStr && fromStr !== toStr ? `${fromStr} ถึง ${toStr}` : fromStr || toStr;
        drawTextFit(page, font, rangeText, 89, 633.5, 178, 13);
    }

    // 1. Personal information
    const titleText = getTitleName(str(jobj.reg_title));
    const fullNameTh = `${titleText} ${str(jobj.reg_firstname)} ${str(jobj.reg_lastname)}`.trim();
    drawTextFit(page, font, fullNameTh, 173, 594.3, 263, 13.5);
    drawTextFit(page, font, resolveGenderText(jobj.gender), 463, 594.3, 51, 13);

    const fullNameEn = `${str(jobj.reg_firstnameEng)} ${str(jobj.reg_lastnameEng)}`.trim();
    drawTextFit(page, font, fullNameEn, 117, 574.8, 394, 13);

    drawTextFit(page, font, str(jobj.reg_citizenid), 105, 555.2, 85, 12.5);
    drawTextFit(page, font, resolveNationalityText(jobj.nationality), 225, 555.2, 24, 12);
    drawTextFit(page, font, formatCompactDate(jobj.reg_birth), 309, 555.2, 60, 12);
    drawTextFit(page, font, str(jobj.reg_telephone), 405, 555.2, 60, 12);
    drawTextFit(page, font, str(jobj.reg_email), 511, 555.2, 54, 10.5, 6.5);

    // Address
    drawTextFit(page, font, str(jobj.reg_address_no), 213, 535.6, 48, 12.5);
    drawTextFit(page, font, str(jobj.reg_address_moo), 283, 535.6, 14, 12.5);
    drawTextFit(page, font, str(jobj.reg_address_street), 321, 535.6, 75, 12.5);
    drawTextFit(page, font, str(jobj.reg_address_soi), 419, 535.6, 67, 12.5);

    const addrNames = resolveDopaAddressNames(
        jobj.reg_address_province,
        jobj.reg_address_district,
        jobj.reg_address_subdistrict
    );
    const provName = PROVINCE_CODE_TO_NAME[addrNames.provinceCode] || str(jobj.reg_address_province);
    drawTextFit(page, font, addrNames.subdistrictName, 88, 516.1, 95, 12.5);
    drawTextFit(page, font, addrNames.districtName, 232, 516.1, 87, 12.5);
    drawTextFit(page, font, provName, 354, 516.1, 87, 12.5);
    drawTextFit(page, font, str(jobj.postcode), 494, 516.1, 54, 12.5);

    // Education
    switch (parseCode(jobj.reg_education)) {
        case 1: drawCheckCompact(page, 103.7, 494.0); break;
        case 2: drawCheckCompact(page, 163.1, 494.0); break;
        case 3: drawCheckCompact(page, 206.9, 494.0); break;
        case 6: drawCheckCompact(page, 259.0, 494.0); break;
        case 7: drawCheckCompact(page, 309.8, 494.0); break;
        case 9: drawCheckCompact(page, 341.4, 494.0); break;
        case 10: drawCheckCompact(page, 394.9, 494.0); break;
        case 0: drawCheckCompact(page, 462.3, 494.0); break;
    }
    drawTextFit(page, font, str(jobj.reg_education_section), 67, 476.7, 189, 12.5);

    // Body state / disability
    const bodyState = parseCode(jobj.reg_body_state);
    if (bodyState === 0) {
        drawCheckCompact(page, 98.7, 454.6);
    } else if (bodyState === 1) {
        drawCheckCompact(page, 131.5, 454.6);
        switch (parseCode(jobj.reg_body_state_detail)) {
            case 1: drawCheckCompact(page, 170.0, 454.6); break;
            case 2: drawCheckCompact(page, 213.4, 454.6); break;
            case 3: drawCheckCompact(page, 319.8, 454.6); break;
            case 4: drawCheckCompact(page, 434.3, 454.6); break;
            case 5: drawCheckCompact(page, 168.9, 434.9); break;
            case 6: drawCheckCompact(page, 230.6, 434.9); break;
            case 7: drawCheckCompact(page, 281.0, 434.9); break;
        }
    }

    // 2. Employment status
    const workStateRaw = str(jobj.work_state);
    const workState = workStateRaw === "" ? -1 : parseCode(workStateRaw);
    if (workState === 1) {
        drawCheckCompact(page, 116.7, 415.0);

        const ws = parseCode(jobj.work_section);
        switch (ws) {
            case 4: drawCheckCompact(page, 108.5, 395.3); break; // ภาคเอกชน
            case 5: drawCheckCompact(page, 164.6, 395.3); break; // รัฐวิสาหกิจ
            case 6: drawCheckCompact(page, 222.8, 395.3); break; // ภาครัฐ
            case 2: drawCheckCompact(page, 108.0, 375.5); break; // ธุรกิจส่วนตัว/อาชีพอิสระ
        }

        const workSecDetail = str(jobj.work_section_detail).padStart(2, "0");
        if (ws === 6) {
            switch (workSecDetail) {
                case "01": drawText(page, font, "/", 268.2, 395.2, 11.5); break; // ข้าราชการพลเรือน
                case "02": drawText(page, font, "/", 341.8, 395.2, 11.5); break; // ข้าราชการตำรวจ
                case "03": drawText(page, font, "/", 410.4, 395.2, 11.5); break; // ข้าราชการทหาร
                case "04": drawText(page, font, "/", 476.1, 395.2, 11.5); break; // ข้าราชการครู
            }
        } else if (ws === 2) {
            switch (workSecDetail) {
                case "11": drawText(page, font, "/", 267.9, 375.4, 11.5); break; // วิสาหกิจชุมชน
                case "13": drawText(page, font, "/", 328.4, 375.4, 11.5); break; // เกษตรกร
                case "12": drawText(page, font, "/", 372.7, 375.4, 11.5); break; // ผู้รับจ้างทั่วไป
            }
        }

        // Salary bucket
        switch (resolveSalaryBucket(jobj.work_salary)) {
            case 1: drawCheckCompact(page, 121.5, 355.6); break;
            case 2: drawCheckCompact(page, 186.6, 355.6); break;
            case 3: drawCheckCompact(page, 272.7, 355.6); break;
            case 4: drawCheckCompact(page, 363.0, 355.6); break;
            case 5: drawCheckCompact(page, 454.9, 355.6); break;
            case 6: drawCheckCompact(page, 120.6, 335.8); break;
            case 7: drawCheckCompact(page, 215.3, 335.8); break;
        }

        drawTextFit(page, font, str(jobj.work_occupation), 82, 318.5, 135, 12.5);
        drawTextFit(page, font, str(jobj.work_position), 261, 318.5, 130, 12.5);
        drawTextFit(page, font, str(jobj.work_experience), 432, 318.5, 34, 12.5);

        drawTextFit(page, font, str(jobj.work_place), 151, 299.0, 99, 12.5);
        const workProv = PROVINCE_CODE_TO_NAME[str(jobj.work_province)] || str(jobj.work_province);
        drawTextFit(page, font, workProv, 285, 299.0, 86, 12.5);
        drawTextFit(page, font, str(jobj.work_telephone), 412, 299.0, 84, 12.5);

        // S-Curve industry checkboxes
        const wg = str(jobj.work_group);
        if (wg.includes("แปรรูปอาหาร")) drawCheckCompact(page, 142.6, 276.9);
        else if (wg.includes("เกษตรและเทคโนโลยี")) drawCheckCompact(page, 214.5, 276.9);
        else if (wg.includes("ท่องเที่ยว")) drawCheckCompact(page, 331.9, 276.9);
        else if (wg.includes("อิเล็กทรอนิกส์")) drawCheckCompact(page, 56.8, 257.2);
        else if (wg.includes("ยานยนต์")) drawCheckCompact(page, 143.2, 257.2);
        else if (wg.includes("ดิจิตอล") || wg.includes("ดิจิทัล")) drawCheckCompact(page, 213.3, 257.2);
        else if (wg.includes("เชื้อเพลิง") || wg.includes("เคมี")) drawCheckCompact(page, 249.6, 257.2);
        else if (wg.includes("ขนส่ง") || wg.includes("การบิน")) drawCheckCompact(page, 328.5, 257.2);
        else if (wg.includes("แพทย์")) drawCheckCompact(page, 397.9, 257.2);
        else if (wg.includes("หุ่นยนต์")) drawCheckCompact(page, 472.7, 257.2);
    } else if (workState === 0) {
        drawCheckCompact(page, 214.2, 415.0);
        switch (str(jobj.unwork_type)) {
            case "15": case "1": drawCheckCompact(page, 121.8, 237.4); break; // อยู่ระหว่างหางาน
            case "16": case "2": drawCheckCompact(page, 192.6, 237.4); break; // นักเรียน/นักศึกษา
            case "20": case "3": drawCheckCompact(page, 262.9, 237.4); break; // ผู้ประกันตนที่ถูกเลิกจ้าง
            case "19": drawCheckCompact(page, 356.2, 237.4); break;           // ผู้ต้องขัง
            case "17": drawCheckCompact(page, 397.7, 237.4); break;           // ทหารก่อนปลด
            case "8":
                drawCheckCompact(page, 460.3, 237.4);
                drawTextFit(page, font, str(jobj.unwork_other), 511, 239.6, 46, 11.5);
                break;
            default:
                if (str(jobj.unwork_other)) {
                    drawCheckCompact(page, 460.3, 237.4);
                    drawTextFit(page, font, str(jobj.unwork_other), 511, 239.6, 46, 11.5);
                }
                break;
        }
    }

    // 3. Information source (only tick when matching F-SDD-01's 4 explicit checkboxes)
    switch (str(jobj.info_type)) {
        case "05": // วิทยุ / โทรทัศน์
            drawCheckCompact(page, 119.5, 217.6);
            drawCheckCompact(page, 162.0, 217.6);
            break;
        case "1":
            drawCheckCompact(page, 119.5, 217.6);
            break;
        case "2":
            drawCheckCompact(page, 162.0, 217.6);
            break;
        case "3":
            drawCheckCompact(page, 191.7, 217.6);
            break;
        case "03": // อินเทอร์เน็ต / โซเชียล
            drawCheckCompact(page, 246.1, 217.6);
            break;
    }

    // 4. PDPA consent (leave blank if empty/unspecified)
    const agreeRaw = str(jobj.info_agree);
    if (agreeRaw === "1") {
        drawCheckCompact(page, 78.6, 178.2); // ยินยอม
    } else if (agreeRaw === "2") {
        drawCheckCompact(page, 78.6, 158.4); // ไม่ยินยอม
    }

    // Job placement request
    const findJobRaw = str(jobj.info_findjob);
    if (findJobRaw === "0") {
        drawCheckCompact(page, 78.6, 119.1);
    } else if (findJobRaw === "1") {
        drawCheckCompact(page, 132.7, 119.1);
        drawTextFit(page, font, str(jobj.info_findjob_detail), 272, 121.3, 103, 12);
        drawTextFit(page, font, str(jobj.info_findjob_detail_industry), 439, 121.3, 98, 12);
    } else if (findJobRaw === "2") {
        drawCheckCompact(page, 78.6, 99.3);
        drawTextFit(page, font, str(jobj.info_findjob_country), 270, 101.5, 162, 12);
    }

    // Signatures & dates
    drawTextFit(page, font, str(jobj.official), 114, 40.9, 152, 12.5);
    const regParts = formatDayMonthYearParts(jobj.regist_date || new Date());
    if (regParts) {
        // Officer date (left)
        drawTextFit(page, font, regParts.d, 108, 23.4, 26, 12);
        drawTextFit(page, font, regParts.m, 156, 23.4, 48, 12);
        drawTextFit(page, font, regParts.y, 224, 23.4, 40, 12);
        // Applicant date (right)
        drawTextFit(page, font, regParts.d, 330, 28.0, 28, 12);
        drawTextFit(page, font, regParts.m, 380, 28.0, 44, 12);
        drawTextFit(page, font, regParts.y, 444, 28.0, 40, 12);
    }

    const signImg = str(jobj.sign_img);
    if (signImg) {
        try {
            const imgBytes = decodeBase64ToBytes(signImg);
            const embedded = signImg.includes("image/png")
                ? await pdfDoc.embedPng(imgBytes)
                : await pdfDoc.embedJpg(imgBytes);
            const dims = embedded.scaleToFit(120, 28);
            page.drawImage(embedded, {
                x: 335,
                y: 42,
                width: dims.width,
                height: dims.height,
            });
        } catch {
            // Ignore invalid signature image
        }
    }

    return pdfDoc;
}

async function fillApplicationDoc(
    input: PdfApplicantInput,
    course?: PdfCourseInfo
): Promise<PDFDocument> {
    const formType = resolveApplicationFormType(course);
    const { templateBytes, fontBytes, qrBytes } = await loadTemplateAndFont(formType);
    if (formType === "test") {
        return fillTestingApplicationDocFromBytes(templateBytes, fontBytes, input, course);
    }
    const pdfDoc = await PDFDocument.load(templateBytes);
    pdfDoc.registerFontkit(fontkit);
    const font = await pdfDoc.embedFont(fontBytes);

    const pages = pdfDoc.getPages();
    const page1 = pages[0];
    const page2 = pages[1];
    const jobj = normalizeApplicant(input);

    // ── PAGE 1 ────────────────────────────────────────────────────────
    drawText(page1, font, course?.department || "สถาบันพัฒนาฝีมือแรงงาน 24 ยะลา", 275, 785);

    if (course) {
        switch (parseCode(course.regist_training)) {
            case 1: drawCheck(page1, 276.1, 768.6); break;
            case 2: drawCheck(page1, 366.4, 768.6); break;
            case 3: drawCheck(page1, 443.7, 768.6); break;
        }
        const courseTitle = str(course.regist_training_title)
            || (str(course.regist_testing_title)
                ? `${str(course.regist_testing_title)}${str(course.regist_testing_level) ? ` ระดับ ${str(course.regist_testing_level)}` : ""}`
                : str(course.coursename));
        drawText(page1, font, courseTitle, 115, 753);
        drawText(page1, font, str(course.regist_training_hours), 355, 753);
        const fromStr = formatCompactDate(course.fromDate);
        const toStr = formatCompactDate(course.toDate);
        if (fromStr || toStr) {
            drawText(page1, font, `${fromStr} ถึง ${toStr}`, 452, 753, 13);
        }
    }

    const titleText = getTitleName(str(jobj.reg_title));
    const fullNameTh = `${titleText} ${str(jobj.reg_firstname)} ${str(jobj.reg_lastname)}`.trim();
    drawText(page1, font, fullNameTh, 270, 721.3);
    drawText(page1, font, `${str(jobj.reg_firstnameEng)} ${str(jobj.reg_lastnameEng)}`.trim(), 160, 705.5);
    drawText(page1, font, str(jobj.reg_citizenid), 100, 689.6);
    drawText(page1, font, formatThaiDateFull(jobj.reg_birth), 140, 673.8);
    drawText(page1, font, str(jobj.reg_telephone), 340, 673.8);
    drawText(page1, font, str(jobj.reg_address_no), 265, 657.9);
    if (str(jobj.reg_address_moo)) {
        drawText(page1, font, str(jobj.reg_address_moo), 325, 657.9);
    }
    drawText(page1, font, str(jobj.reg_address_street), 480, 657.9);
    drawText(page1, font, str(jobj.reg_address_soi), 92, 642.1);

    const addrNames = resolveDopaAddressNames(
        jobj.reg_address_province,
        jobj.reg_address_district,
        jobj.reg_address_subdistrict
    );
    const provName = PROVINCE_CODE_TO_NAME[addrNames.provinceCode] || str(jobj.reg_address_province);
    drawText(page1, font, addrNames.subdistrictName, 250, 642.1);
    drawText(page1, font, addrNames.districtName, 435, 642.1);
    drawText(page1, font, provName, 105, 626.4);
    drawText(page1, font, str(jobj.postcode), 245, 626.4);

    switch (parseCode(jobj.reg_education)) {
        case 1: drawCheck(page1, 141.9, 610.2); break;
        case 2: drawCheck(page1, 207.2, 610.2); break;
        case 3: drawCheck(page1, 257.4, 610.2); break;
        case 6: drawCheck(page1, 317.1, 610.2); break;
        case 7: drawCheck(page1, 372.7, 610.2); break;
        case 9: drawCheck(page1, 405.8, 610.2); break;
        case 10: drawCheck(page1, 467, 610.2); break;
        case 0: drawCheck(page1, 141.9, 594.1); break;
    }

    const bodyState = parseCode(jobj.reg_body_state);
    if (bodyState === 0) {
        drawCheck(page1, 125.9, 578);
    } else if (bodyState === 1) {
        drawCheck(page1, 161.8, 578);
        switch (parseCode(jobj.reg_body_state_detail)) {
            case 1: drawCheck(page1, 211.1, 578); break;
            case 2: drawCheck(page1, 272.1, 578); break;
            case 3: drawCheck(page1, 403.1, 578); break;
            case 5: drawCheck(page1, 203.2, 561.9); break;
            case 4: drawCheck(page1, 308.3, 561.9); break;
            case 7: drawCheck(page1, 377.1, 561.9); break;
            case 6: drawCheck(page1, 447.7, 561.9); break;
        }
    }

    const workState = parseCode(jobj.work_state);
    const workSecDetail = str(jobj.work_section_detail).padStart(2, "0");
    if (workState === 1) {
        switch (workSecDetail) {
            case "01": drawCheck(page1, 200.7, 513.9); break;
            case "02": drawCheck(page1, 281.2, 513.9); break;
            case "03": drawCheck(page1, 356.1, 513.9); break;
            case "04": drawCheck(page1, 427.8, 513.9); break;
            case "11": drawCheck(page1, 330.6, 497.8); break;
            case "13": drawCheck(page1, 437.7, 497.8); break;
            case "12": drawCheck(page1, 171.1, 482.1); break;
        }
        const occPos = [str(jobj.work_occupation), str(jobj.work_position)].filter(Boolean).join(" / ");
        drawText(page1, font, occPos, 144.5, 466.3);
        drawText(page1, font, str(jobj.work_experience), 455.3, 466.3);
        drawText(page1, font, str(jobj.work_place), 190, 450.4);
        const workProv = PROVINCE_CODE_TO_NAME[str(jobj.work_province)] || str(jobj.work_province);
        drawText(page1, font, workProv, 386.9, 450.4);
        drawText(page1, font, str(jobj.work_telephone), 479.4, 450.4);

        const branchNo = resolveCareerBranch(str(jobj.work_group), str(jobj.industry_desc));
        if (branchNo >= 1 && branchNo <= 23) {
            const yRows = [418.4, 402.3, 386.2, 370.1, 354.1, 338, 321.9, 305.8, 289.7, 273.6, 257.6, 241.5, 225.4];
            const x = branchNo <= 12 ? 85.1 : 359;
            const rowIdx = branchNo <= 4 ? branchNo - 1 : branchNo <= 12 ? branchNo : branchNo - 13;
            drawCheck(page1, x, yRows[rowIdx]);
        }

        switch (parseCode(jobj.work_section)) {
            case 6: drawCheck(page1, 156, 530); break;
            case 5: drawCheck(page1, 215.1, 530); break;
            case 4: drawCheck(page1, 156, 513.9); break;
            case 2: drawCheck(page1, 156, 497.8); break;
        }
    } else if (workState === 0) {
        switch (str(jobj.unwork_type)) {
            case "15": case "1": drawCheck(page1, 178.9, 203.3); break;
            case "16": case "2": drawCheck(page1, 257.6, 203.3); break;
            case "20": case "3": drawCheck(page1, 338.9, 203.3); break;
            case "19":
                drawCheck(page1, 178.9, 171.1);
                drawText(page1, font, "ผู้ต้องขัง", 280, 171.1);
                break;
            case "17":
                drawCheck(page1, 178.9, 171.1);
                drawText(page1, font, "ทหารก่อนปลดประจำการ", 280, 171.1);
                break;
            case "4": drawCheck(page1, 440.7, 203.3); break;
            case "5": drawCheck(page1, 178.9, 187.2); break;
            case "6": drawCheck(page1, 304.2, 187.2); break;
            case "7": drawCheck(page1, 369.1, 187.2); break;
            case "8":
                drawCheck(page1, 178.9, 171.1);
                drawText(page1, font, str(jobj.unwork_other), 280, 171.1);
                break;
        }
    }

    switch (str(jobj.info_type)) {
        case "02": case "1": drawCheck(page1, 178.9, 149.1); break;
        case "01": case "2": drawCheck(page1, 226.6, 149.1); break;
        case "03": case "3": drawCheck(page1, 259.9, 149.1); break;
        case "04": case "4": drawCheck(page1, 321.2, 149.1); break;
        case "5": drawCheck(page1, 410.6, 149.1); break;
        case "6": drawCheck(page1, 178.9, 133); break;
        case "7": drawCheck(page1, 318.1, 133); break;
        case "8": drawCheck(page1, 363.6, 133); break;
        case "9": drawCheck(page1, 419.8, 133); break;
        case "10": drawCheck(page1, 178.9, 116.8); break;
        case "11": drawCheck(page1, 308.7, 116.8); break;
        case "12": drawCheck(page1, 369.6, 116.8); break;
        case "13": drawCheck(page1, 429.9, 116.8); break;
        case "14": drawCheck(page1, 235.8, 100.7); break;
        case "15": drawCheck(page1, 269.9, 100.7); break;
        case "16": drawCheck(page1, 329.2, 100.7); break;
        case "17": drawCheck(page1, 387.9, 100.7); break;
        case "18": drawCheck(page1, 431.6, 100.7); break;
        case "19": drawCheck(page1, 239.1, 84.6); break;
    }

    // ── PAGE 2 ────────────────────────────────────────────────────────
    if (page2) {
        switch (parseCode(jobj.info_findjob)) {
            case 0: drawCheck(page2, 70.9, 692.6); break;
            case 1:
                drawCheck(page2, 130.9, 692.6);
                drawText(page2, font, str(jobj.info_findjob_detail), 200, 692.6);
                break;
            case 2:
                drawCheck(page2, 70.9, 676.5);
                drawText(page2, font, str(jobj.info_findjob_country), 220, 676.5);
                break;
        }

        const signImg = str(jobj.sign_img);
        if (signImg) {
            try {
                const imgBytes = decodeBase64ToBytes(signImg);
                const embedded = signImg.includes("image/png")
                    ? await pdfDoc.embedPng(imgBytes)
                    : await pdfDoc.embedJpg(imgBytes);
                const dims = embedded.scaleToFit(120, 35);
                page2.drawImage(embedded, {
                    x: 365,
                    y: 485,
                    width: dims.width,
                    height: dims.height,
                });
            } catch {
                // Ignore invalid signature image
            }
        }

        const regDate = formatThaiDateFull(jobj.regist_date || new Date());
        drawText(page2, font, regDate, 362, 455.5);
        drawText(page2, font, regDate, 352, 326.1);
        drawText(page2, font, str(jobj.official), 365, 349.6);

        if (qrBytes) {
            try {
                const qrImage = await pdfDoc.embedPng(qrBytes);
                const boxX = 459.0;
                const boxY = 606.44;
                const boxW = 73.5;
                const boxH = 51.0;
                page2.drawRectangle({
                    x: boxX + 1.5,
                    y: boxY + 1.5,
                    width: boxW - 3,
                    height: boxH - 3,
                    color: rgb(1, 1, 1),
                });
                const dims = qrImage.scaleToFit(boxW - 6, boxH - 5);
                page2.drawImage(qrImage, {
                    x: boxX + (boxW - dims.width) / 2,
                    y: boxY + (boxH - dims.height) / 2,
                    width: dims.width,
                    height: dims.height,
                });
            } catch {
                // Ignore invalid QR image
            }
        }
    }

    return pdfDoc;
}

function triggerPdfDownload(bytes: Uint8Array, filename: string, openInTab = false) {
    const blob = new Blob([bytes as unknown as BlobPart], { type: "application/pdf" });
    const url = URL.createObjectURL(blob);
    if (openInTab) {
        window.open(url, "_blank", "noopener,noreferrer");
    } else {
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    }
    setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export async function exportSingleApplicationPdf(
    applicant: PdfApplicantInput,
    course?: PdfCourseInfo,
    openInTab = true
): Promise<void> {
    const formType = resolveApplicationFormType(course);
    const doc = await fillApplicationDoc(applicant, course);
    const bytes = await doc.save();
    const jobj = normalizeApplicant(applicant);
    const name = `${str(jobj.reg_firstname)}_${str(jobj.reg_lastname)}`.replace(/^_+|_+$/g, "") || "ใบสมัคร";
    const prefix = formType === "test" ? "ใบสมัครทดสอบ_" : "";
    triggerPdfDownload(bytes, `${prefix}${name}.pdf`, openInTab);
}

export async function exportBatchApplicationPdf(
    applicants: PdfApplicantInput[],
    course?: PdfCourseInfo,
    mode: "combined" | "page1" | "page2" = "combined"
): Promise<void> {
    if (applicants.length === 0) {
        throw new Error("ไม่มีรายชื่อผู้สมัครสำหรับสร้าง PDF");
    }

    const formType = resolveApplicationFormType(course);
    const merged = await PDFDocument.create();
    for (const applicant of applicants) {
        const single = await fillApplicationDoc(applicant, course);
        const pageIndices =
            formType === "test"
                ? [0]
                : mode === "page1"
                  ? [0]
                  : mode === "page2"
                    ? [1]
                    : single.getPageIndices();
        const copied = await merged.copyPages(single, pageIndices);
        copied.forEach((p) => merged.addPage(p));
    }

    const bytes = await merged.save();
    const prefix =
        formType === "test"
            ? "ใบสมัครทดสอบรวม_"
            : mode === "page1"
              ? "00_1_เฉพาะหน้า1_"
              : mode === "page2"
                ? "00_2_เฉพาะหน้า2_"
                : "ใบสมัครรวม_";
    const safeCourse = str(
        course?.regist_testing_title || course?.coursename || course?.regist_training_title || "ผู้สมัคร"
    ).replace(/[/\\?%*:|"<>]/g, "_");
    triggerPdfDownload(bytes, `${prefix}${safeCourse}.pdf`, false);
}
