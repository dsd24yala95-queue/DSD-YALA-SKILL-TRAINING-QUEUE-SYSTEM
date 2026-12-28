import { PDFDocument, PDFFont, PDFPage, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { PROVINCE_CODE_TO_NAME, resolveDopaAddressNames } from "@/lib/dopaAddressCodes";
import { parseProfileJson } from "@/lib/jsonEngine";

export interface PdfCourseInfo {
    department?: string;
    coursename?: string;
    regist_training?: string | number;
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
let cachedFontBytes: ArrayBuffer | null = null;
let cachedQrBytes: ArrayBuffer | null = null;

async function loadTemplateAndFont(): Promise<{
    templateBytes: ArrayBuffer;
    fontBytes: ArrayBuffer;
    qrBytes: ArrayBuffer | null;
}> {
    if (!cachedTemplateBytes) {
        const res = await fetch("/templates/application-form.pdf");
        if (!res.ok) throw new Error("ไม่สามารถโหลดไฟล์เทมเพลตใบสมัคร PDF ได้");
        cachedTemplateBytes = await res.arrayBuffer();
    }
    if (!cachedFontBytes) {
        const res = await fetch("/templates/THSarabun.ttf");
        if (!res.ok) throw new Error("ไม่สามารถโหลดฟอนต์ภาษาไทย (THSarabun.ttf) ได้");
        cachedFontBytes = await res.arrayBuffer();
    }
    if (!cachedQrBytes) {
        try {
            const res = await fetch("/qrcode.png");
            if (res.ok) {
                cachedQrBytes = await res.arrayBuffer();
            }
        } catch {
            // Optional QR image
        }
    }
    return { templateBytes: cachedTemplateBytes, fontBytes: cachedFontBytes, qrBytes: cachedQrBytes };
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

function drawCheck(page: PDFPage, x: number, y: number) {
    page.drawLine({ start: { x: x + 1, y: y + 3 }, end: { x: x + 4, y }, thickness: 1.2, color: rgb(0, 0, 0) });
    page.drawLine({ start: { x: x + 4, y }, end: { x: x + 10, y: y + 8 }, thickness: 1.2, color: rgb(0, 0, 0) });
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

async function fillApplicationDoc(
    input: PdfApplicantInput,
    course?: PdfCourseInfo
): Promise<PDFDocument> {
    const { templateBytes, fontBytes, qrBytes } = await loadTemplateAndFont();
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
    const doc = await fillApplicationDoc(applicant, course);
    const bytes = await doc.save();
    const jobj = normalizeApplicant(applicant);
    const name = `${str(jobj.reg_firstname)}_${str(jobj.reg_lastname)}`.replace(/^_+|_+$/g, "") || "ใบสมัคร";
    triggerPdfDownload(bytes, `${name}.pdf`, openInTab);
}

export async function exportBatchApplicationPdf(
    applicants: PdfApplicantInput[],
    course?: PdfCourseInfo,
    mode: "combined" | "page1" | "page2" = "combined"
): Promise<void> {
    if (applicants.length === 0) {
        throw new Error("ไม่มีรายชื่อผู้สมัครสำหรับสร้าง PDF");
    }

    const merged = await PDFDocument.create();
    for (const applicant of applicants) {
        const single = await fillApplicationDoc(applicant, course);
        const pageIndices =
            mode === "page1" ? [0] : mode === "page2" ? [1] : single.getPageIndices();
        const copied = await merged.copyPages(single, pageIndices);
        copied.forEach((p) => merged.addPage(p));
    }

    const bytes = await merged.save();
    const prefix =
        mode === "page1" ? "00_1_เฉพาะหน้า1_" : mode === "page2" ? "00_2_เฉพาะหน้า2_" : "ใบสมัครรวม_";
    const safeCourse = str(course?.coursename || course?.regist_training_title || "ผู้สมัคร").replace(/[/\\?%*:|"<>]/g, "_");
    triggerPdfDownload(bytes, `${prefix}${safeCourse}.pdf`, false);
}
