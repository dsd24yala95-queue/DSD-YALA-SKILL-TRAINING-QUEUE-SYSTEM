import { parseProfileJson } from "@/lib/jsonEngine";

export type JsonImportKind = "master" | "applicants" | "unknown";
export type ImportDuplicateMode = "skip" | "update";
export type MasterItemType = "training" | "test";

export interface NormalizedMasterRecord {
    index: number;
    type: MasterItemType;
    name: string;
    durationDays: number;
    levels: string;
    maxSeats: number;
    dateStart: string; // YYYY-MM-DD or ""
    dateEnd: string;   // YYYY-MM-DD or ""
    locationName: string;
    generation: string;
    hoursRaw: string;
    isValid: boolean;
    reason?: string;
}

export interface NormalizedApplicantRecord {
    index: number;
    fullName: string;
    phoneNumber: string | null;
    idCard: string | null;
    email: string | null;
    birthDateIso: string; // YYYY-MM-DDT00:00:00 or ""
    registDateIso: string; // YYYY-MM-DDTHH:mm:ss or ""
    profileJson: string;
    hasProfileImage: boolean;
    hasSignImage: boolean;
    isValid: boolean;
    reason?: string;
}

const MASTER_HINT_KEYS = [
    "coursename",
    "regist_training_title",
    "regist_testing_title",
    "regist_training",
    "regist_testing",
    "courseName",
    "branchName",
];

const APPLICANT_HINT_KEYS = [
    "reg_citizenid",
    "reg_pid",
    "reg_firstname",
    "reg_lastname",
    "reg_telephone",
    "reg_birth",
    "reg_bdate",
];

export function isPlainObject(val: unknown): val is Record<string, unknown> {
    return typeof val === "object" && val !== null && !Array.isArray(val);
}

export function detectJsonImportKind(parsed: unknown): JsonImportKind {
    if (isPlainObject(parsed)) {
        const keys = Object.keys(parsed);
        if (keys.some((k) => MASTER_HINT_KEYS.includes(k))) return "master";
        if (keys.some((k) => APPLICANT_HINT_KEYS.includes(k))) return "applicants";
        return "unknown";
    }

    if (Array.isArray(parsed)) {
        if (parsed.length === 0) return "unknown";
        const sample = parsed.slice(0, 5).filter(isPlainObject);
        if (sample.length === 0) return "unknown";

        const masterScore = sample.filter((obj) =>
            Object.keys(obj).some((k) => MASTER_HINT_KEYS.includes(k))
        ).length;
        const applicantScore = sample.filter((obj) =>
            Object.keys(obj).some((k) => APPLICANT_HINT_KEYS.includes(k))
        ).length;

        if (applicantScore > masterScore && applicantScore > 0) return "applicants";
        if (masterScore > 0) return "master";
    }

    return "unknown";
}

export function extractRawItems(parsed: unknown): Record<string, unknown>[] {
    if (Array.isArray(parsed)) return parsed.filter(isPlainObject);
    if (isPlainObject(parsed)) return [parsed];
    return [];
}

export function normalizeNameKey(name: string): string {
    return String(name || "")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim();
}

function pad(n: number, len = 2): string {
    return String(n).padStart(len, "0");
}

function formatValidatedDateParts(
    y: number,
    m: number,
    d: number,
    hh = 0,
    mm = 0,
    ss = 0
): { ymd: string; iso: string } | null {
    if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return null;
    let year = y;
    // Convert Buddhist Era (พ.ศ.) to Christian Era (ค.ศ.)
    if (year >= 2400 && year <= 2700) {
        year -= 543;
    }
    // Reject sentinel / implausible years such as 0001-01-01
    if (year < 1900 || year > 2150 || m < 1 || m > 12 || d < 1 || d > 31) return null;
    const dt = new Date(Date.UTC(year, m - 1, d, hh, mm, ss));
    if (
        isNaN(dt.getTime()) ||
        dt.getUTCFullYear() !== year ||
        dt.getUTCMonth() !== m - 1 ||
        dt.getUTCDate() !== d
    ) {
        return null;
    }
    const ymd = `${pad(year, 4)}-${pad(m)}-${pad(d)}`;
    const iso = `${ymd}T${pad(hh)}:${pad(mm)}:${pad(ss)}`;
    return { ymd, iso };
}

export function parseDateParts(val: unknown): { ymd: string; iso: string } | null {
    if (val === null || val === undefined) return null;
    const raw = String(val).trim();
    if (!raw || raw.startsWith("0001-01-01") || raw === "-") return null;

    // 1. Excel serial date number (e.g. "35972" -> 1998-06-26)
    if (/^\d{4,5}(\.\d+)?$/.test(raw)) {
        const serial = Number(raw);
        if (serial >= 1 && serial <= 80000) {
            const ms = Math.round((serial - 25569) * 86400 * 1000);
            const dt = new Date(ms);
            if (!isNaN(dt.getTime())) {
                return formatValidatedDateParts(
                    dt.getUTCFullYear(),
                    dt.getUTCMonth() + 1,
                    dt.getUTCDate()
                );
            }
        }
        return null;
    }

    // 2. YYYY-MM-DD or YYYY-MM-DDTHH:mm:ss
    const isoMatch = raw.match(
        /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/
    );
    if (isoMatch) {
        return formatValidatedDateParts(
            Number(isoMatch[1]),
            Number(isoMatch[2]),
            Number(isoMatch[3]),
            isoMatch[4] ? Number(isoMatch[4]) : 0,
            isoMatch[5] ? Number(isoMatch[5]) : 0,
            isoMatch[6] ? Number(isoMatch[6]) : 0
        );
    }

    // 3. DD/MM/YYYY or DD-MM-YYYY (supports ค.ศ. & พ.ศ.)
    const dmyMatch = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (dmyMatch) {
        return formatValidatedDateParts(
            Number(dmyMatch[3]),
            Number(dmyMatch[2]),
            Number(dmyMatch[1])
        );
    }

    // 4. Fallback native Date parse
    const parsed = new Date(raw);
    if (isNaN(parsed.getTime())) return null;
    return formatValidatedDateParts(
        parsed.getUTCFullYear(),
        parsed.getUTCMonth() + 1,
        parsed.getUTCDate(),
        parsed.getUTCHours(),
        parsed.getUTCMinutes(),
        parsed.getUTCSeconds()
    );
}

export function cleanPhoneNumber(val: unknown): string | null {
    if (val === null || val === undefined) return null;
    let digits = String(val).replace(/\D/g, "");
    if (!digits) return null;
    // Handle missing leading 0 from Excel numeric export (e.g. 812345678 -> 0812345678)
    if (digits.length === 9 && /^[689]/.test(digits)) {
        digits = `0${digits}`;
    }
    if (/^0\d{8,9}$/.test(digits)) {
        return digits;
    }
    return null;
}

export function cleanCitizenId(val: unknown): string | null {
    if (val === null || val === undefined) return null;
    const digits = String(val).replace(/\D/g, "");
    if (digits.length === 13) return digits;
    return null;
}

export function cleanEmail(val: unknown): string | null {
    if (val === null || val === undefined) return null;
    const trimmed = String(val).trim().toLowerCase();
    if (!trimmed || trimmed === "-") return null;
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return trimmed;
    return null;
}

function getStr(obj: Record<string, unknown>, key: string): string {
    const val = obj[key];
    if (val === null || val === undefined) return "";
    return String(val).trim();
}

export function normalizeMasterRecord(
    raw: Record<string, unknown>,
    index: number,
    options?: { defaultMaxSeats?: number; defaultLocation?: string }
): NormalizedMasterRecord {
    const defaultMaxSeats =
        options?.defaultMaxSeats && options.defaultMaxSeats > 0
            ? Math.floor(options.defaultMaxSeats)
            : 20;
    const defaultLocation = (options?.defaultLocation || "").trim();

    const registTesting = getStr(raw, "regist_testing");
    const registTraining = getStr(raw, "regist_training");
    const courseTypeText = getStr(raw, "coursetype");
    const branchNameDirect = getStr(raw, "branchName");
    const courseNameDirect = getStr(raw, "courseName");

    const isTest =
        registTesting === "1" ||
        registTesting.toLowerCase() === "true" ||
        (registTraining !== "1" && courseTypeText.includes("ทดสอบ")) ||
        Boolean(branchNameDirect && !courseNameDirect);

    const type: MasterItemType = isTest ? "test" : "training";

    const baseName = isTest
        ? branchNameDirect ||
          getStr(raw, "coursename") ||
          getStr(raw, "regist_testing_title") ||
          getStr(raw, "regist_training_title")
        : courseNameDirect ||
          getStr(raw, "coursename") ||
          getStr(raw, "regist_training_title") ||
          getStr(raw, "regist_testing_title");

    const generationRaw = getStr(raw, "generation");
    let finalName = baseName.replace(/\s+/g, " ").trim();
    if (finalName && generationRaw) {
        const genLabel = generationRaw.includes("รุ่น")
            ? generationRaw
            : `รุ่นที่ ${generationRaw}`;
        if (!finalName.includes(genLabel) && !finalName.includes(`รุ่น ${generationRaw}`)) {
            finalName = `${finalName} (${genLabel})`;
        }
    }

    const fromParsed = parseDateParts(raw["fromDate"] ?? raw["Date"]);
    const toParsed = parseDateParts(raw["toDate"] ?? raw["DateEnd"]);
    const dateStart = fromParsed?.ymd || "";
    const dateEnd = toParsed?.ymd || dateStart;

    const hoursRaw = getStr(raw, "regist_training_hours");
    const hoursNum = Number(hoursRaw.replace(/[^\d.]/g, ""));
    let durationDays = 1;
    const explicitDuration = Number(raw["durationDays"]);
    if (Number.isFinite(explicitDuration) && explicitDuration > 0) {
        durationDays = Math.ceil(explicitDuration);
    } else if (Number.isFinite(hoursNum) && hoursNum > 0) {
        durationDays = Math.max(1, Math.ceil(hoursNum / 6));
    } else if (dateStart && dateEnd) {
        const diffMs =
            new Date(`${dateEnd}T00:00:00Z`).getTime() -
            new Date(`${dateStart}T00:00:00Z`).getTime();
        if (diffMs >= 0) {
            durationDays = Math.max(1, Math.round(diffMs / 86400000) + 1);
        }
    }

    const rawMax = Number(raw["maxSeats"] ?? raw["maxQueue"]);
    const maxSeats =
        Number.isFinite(rawMax) && rawMax > 0 ? Math.floor(rawMax) : defaultMaxSeats;

    const levelsRaw =
        getStr(raw, "regist_testing_level") || getStr(raw, "levels") || "1";
    const locationName =
        getStr(raw, "LocationName") || getStr(raw, "location") || defaultLocation;

    if (!finalName) {
        return {
            index,
            type,
            name: "",
            durationDays,
            levels: levelsRaw,
            maxSeats,
            dateStart,
            dateEnd,
            locationName,
            generation: generationRaw,
            hoursRaw,
            isValid: false,
            reason: "ไม่พบชื่อหลักสูตรหรือสาขาทดสอบ",
        };
    }

    return {
        index,
        type,
        name: finalName,
        durationDays,
        levels: levelsRaw,
        maxSeats,
        dateStart,
        dateEnd,
        locationName,
        generation: generationRaw,
        hoursRaw,
        isValid: true,
    };
}

export function normalizeApplicantRecord(
    raw: Record<string, unknown>,
    index: number
): NormalizedApplicantRecord {
    const profileObj = parseProfileJson(JSON.stringify(raw));

    const firstName = (
        profileObj.reg_firstname ||
        getStr(raw, "firstName") ||
        ""
    ).trim();
    const lastName = (
        profileObj.reg_lastname ||
        getStr(raw, "lastName") ||
        ""
    ).trim();
    const fullNameCombined = [firstName, lastName].filter(Boolean).join(" ").trim();
    const fullName = (
        fullNameCombined ||
        getStr(raw, "fullName") ||
        getStr(raw, "name") ||
        ""
    )
        .replace(/\s+/g, " ")
        .trim();

    const phoneNumber = cleanPhoneNumber(
        profileObj.reg_telephone || raw["phoneNumber"] || raw["phone"]
    );
    const idCard = cleanCitizenId(
        profileObj.reg_citizenid || raw["idCard"] || raw["reg_pid"]
    );
    const email = cleanEmail(profileObj.reg_email || raw["email"]);

    const birthParsed = parseDateParts(
        profileObj.reg_birth || raw["birthDate"] || raw["reg_bdate"]
    );
    const registParsed = parseDateParts(profileObj.regist_date || raw["regist_date"]);

    // Normalize cleaned fields back into profileJson while preserving profileImage & sign_img
    const cleanedProfile: Record<string, unknown> = {
        ...profileObj,
        reg_firstname: firstName || (fullName ? fullName.split(" ")[0] : ""),
        reg_lastname: lastName || (fullName ? fullName.split(" ").slice(1).join(" ") : ""),
        reg_telephone: phoneNumber || "",
        reg_citizenid: idCard || "",
        reg_email: email || "",
        reg_birth: birthParsed?.iso || "",
        regist_date: registParsed?.iso || new Date().toISOString().slice(0, 19),
    };

    const hasProfileImage = Boolean(
        typeof cleanedProfile.profileImage === "string" &&
            cleanedProfile.profileImage.trim().length > 0
    );
    const hasSignImage = Boolean(
        typeof cleanedProfile.sign_img === "string" &&
            cleanedProfile.sign_img.trim().length > 0
    );

    if (!fullName && !phoneNumber && !idCard) {
        return {
            index,
            fullName: "",
            phoneNumber: null,
            idCard: null,
            email: null,
            birthDateIso: "",
            registDateIso: "",
            profileJson: JSON.stringify(cleanedProfile),
            hasProfileImage,
            hasSignImage,
            isValid: false,
            reason: "ไม่มีทั้งชื่อ-นามสกุล เบอร์โทร และเลขบัตรประชาชน",
        };
    }

    return {
        index,
        fullName: fullName || `ผู้สมัคร ${idCard ? idCard.slice(-4) : phoneNumber?.slice(-4) || index + 1}`,
        phoneNumber,
        idCard,
        email,
        birthDateIso: birthParsed?.iso || "",
        registDateIso: registParsed?.iso || "",
        profileJson: JSON.stringify(cleanedProfile),
        hasProfileImage,
        hasSignImage,
        isValid: true,
    };
}
