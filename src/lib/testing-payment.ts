import { prisma } from "@/lib/prisma";

export const TESTING_PAYMENT_SETTING_KEY = "testing_payment_config";
export const PAYMENT_SLIPS_BUCKET = "payment-slips";
export const SLIP_MAX_AGE_DAYS = 7;

export interface TestingPaymentConfig {
    feeAmount: number;
    bankName: string;
    accountName: string;
    accountNumber: string;
    promptPayId: string;
    qrImageUrl: string;
    note: string;
}

export const DEFAULT_TESTING_PAYMENT_CONFIG: TestingPaymentConfig = {
    feeAmount: 100,
    bankName: "ธนาคารกรุงไทย",
    accountName: "สถาบันพัฒนาฝีมือแรงงาน 24 ยะลา",
    accountNumber: "",
    promptPayId: "",
    qrImageUrl: "",
    note: "สามารถให้บุคคลอื่นช่วยโอนเงินแทนได้ แต่กรุณาโอนแยก 1 สลิป ต่อ 1 ผู้สมัคร และใช้สลิปที่โอนภายใน 7 วันล่าสุด",
};

export interface SlipMeta {
    bankName?: string;
    senderName?: string;
    receiverName?: string;
    receiverAccount?: string;
    dateTimeIso?: string;
    dateTimeDisplay?: string;
    isThirdPartyTransfer?: boolean;
}

export interface SlipTokenPayload {
    userId: string;
    branchId: string;
    slipUrl: string;
    slipTransRef: string;
    slipAmount: number;
    slipMeta: SlipMeta;
    exp: number;
}

export async function getTestingPaymentConfig(): Promise<TestingPaymentConfig> {
    try {
        const setting = await prisma.systemSetting.findUnique({
            where: { key: TESTING_PAYMENT_SETTING_KEY },
        });
        if (!setting?.value) return { ...DEFAULT_TESTING_PAYMENT_CONFIG };
        const parsed = JSON.parse(setting.value);
        return {
            feeAmount: typeof parsed.feeAmount === "number" && !Number.isNaN(parsed.feeAmount)
                ? Math.max(0, parsed.feeAmount)
                : DEFAULT_TESTING_PAYMENT_CONFIG.feeAmount,
            bankName: typeof parsed.bankName === "string" ? parsed.bankName.trim() : DEFAULT_TESTING_PAYMENT_CONFIG.bankName,
            accountName: typeof parsed.accountName === "string" ? parsed.accountName.trim() : DEFAULT_TESTING_PAYMENT_CONFIG.accountName,
            accountNumber: typeof parsed.accountNumber === "string" ? parsed.accountNumber.trim() : "",
            promptPayId: typeof parsed.promptPayId === "string" ? parsed.promptPayId.trim() : "",
            qrImageUrl: typeof parsed.qrImageUrl === "string" ? parsed.qrImageUrl.trim() : "",
            note: typeof parsed.note === "string" && parsed.note.trim()
                ? parsed.note.trim()
                : DEFAULT_TESTING_PAYMENT_CONFIG.note,
        };
    } catch {
        return { ...DEFAULT_TESTING_PAYMENT_CONFIG };
    }
}

export async function saveTestingPaymentConfig(config: TestingPaymentConfig): Promise<TestingPaymentConfig> {
    const normalized: TestingPaymentConfig = {
        feeAmount: Math.max(0, Number(config.feeAmount) || 0),
        bankName: (config.bankName || "").trim(),
        accountName: (config.accountName || "").trim(),
        accountNumber: (config.accountNumber || "").trim(),
        promptPayId: (config.promptPayId || "").trim(),
        qrImageUrl: (config.qrImageUrl || "").trim(),
        note: (config.note || DEFAULT_TESTING_PAYMENT_CONFIG.note).trim(),
    };

    await prisma.systemSetting.upsert({
        where: { key: TESTING_PAYMENT_SETTING_KEY },
        update: { value: JSON.stringify(normalized) },
        create: { key: TESTING_PAYMENT_SETTING_KEY, value: JSON.stringify(normalized) },
    });

    return normalized;
}

export function isPaymentConfigReady(config: TestingPaymentConfig): boolean {
    if (config.feeAmount <= 0) return true;
    return Boolean(config.accountNumber || config.promptPayId);
}

// --- Web Crypto HMAC-SHA256 Token (Cloudflare Workers + Node compatible) ---

function getTokenSecret(): string {
    return (
        process.env.NEXTAUTH_SECRET ||
        process.env.AUTH_SECRET ||
        process.env.SUPABASE_SERVICE_ROLE_KEY ||
        "dsd-yala-slip-token-fallback-secret"
    );
}

function toBase64Url(bytes: Uint8Array): string {
    let binary = "";
    for (let i = 0; i < bytes.length; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function fromBase64Url(str: string): Uint8Array {
    const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

async function hmacSign(data: string): Promise<string> {
    const enc = new TextEncoder();
    const key = await crypto.subtle.importKey(
        "raw",
        enc.encode(getTokenSecret()),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign"]
    );
    const sig = await crypto.subtle.sign("HMAC", key, enc.encode(data));
    return toBase64Url(new Uint8Array(sig));
}

export async function signSlipVerificationToken(
    payload: Omit<SlipTokenPayload, "exp">,
    ttlMinutes: number = 30
): Promise<string> {
    const fullPayload: SlipTokenPayload = {
        ...payload,
        exp: Date.now() + ttlMinutes * 60 * 1000,
    };
    const encodedPayload = toBase64Url(new TextEncoder().encode(JSON.stringify(fullPayload)));
    const signature = await hmacSign(encodedPayload);
    return `${encodedPayload}.${signature}`;
}

export async function verifySlipVerificationToken(token: string): Promise<SlipTokenPayload | null> {
    try {
        if (!token || typeof token !== "string") return null;
        const parts = token.split(".");
        if (parts.length !== 2) return null;
        const [encodedPayload, signature] = parts;
        const expectedSig = await hmacSign(encodedPayload);
        if (signature !== expectedSig) return null;

        const jsonStr = new TextDecoder().decode(fromBase64Url(encodedPayload));
        const parsed = JSON.parse(jsonStr) as SlipTokenPayload;
        if (!parsed || typeof parsed.exp !== "number" || Date.now() > parsed.exp) {
            return null;
        }
        return parsed;
    } catch {
        return null;
    }
}

// --- Thai Bank Slip Receiver & Name Normalization Helpers ---

function digitsOnly(s?: string | null): string {
    return (s || "").replace(/\D/g, "");
}

function normalizeThaiText(s?: string | null): string {
    return (s || "")
        .toLowerCase()
        .replace(/^(นาย|นางสาว|นาง|น\.ส\.|ด\.ช\.|ด\.ญ\.|บจก\.|บริษัท|บมจ\.|mr\.?|mrs\.?|ms\.?)\s*/gi, "")
        .replace(/[\s.\-_'"()\[\]]+/g, "")
        .trim();
}

/**
 * Check if extracted receiver account or receiver name matches the configured payment account.
 * Thai bank slips often mask account numbers like "xxx-x-x1234-x" or show only the last 4 digits.
 */
export function matchesConfiguredReceiver(
    extractedReceiverName: string | undefined,
    extractedReceiverAccount: string | undefined,
    config: TestingPaymentConfig
): boolean {
    const extAccDigits = digitsOnly(extractedReceiverAccount);
    const cfgAccDigits = digitsOnly(config.accountNumber);
    const cfgPpDigits = digitsOnly(config.promptPayId);

    // 1. Check account number / PromptPay digits (supports masked last 4 digits or full match)
    if (extAccDigits.length >= 3) {
        if (cfgAccDigits.length >= 4) {
            const last4 = cfgAccDigits.slice(-4);
            const last4Minus1 = cfgAccDigits.slice(-5, -1); // e.g. xxx-x-x1234-x where last digit is masked
            if (
                extAccDigits.includes(last4) ||
                cfgAccDigits.includes(extAccDigits) ||
                (last4Minus1.length === 4 && extAccDigits.includes(last4Minus1))
            ) {
                return true;
            }
        }
        if (cfgPpDigits.length >= 4) {
            const ppLast4 = cfgPpDigits.slice(-4);
            if (extAccDigits.includes(ppLast4) || cfgPpDigits.includes(extAccDigits)) {
                return true;
            }
        }
    }

    // 2. Check receiver name similarity
    const extName = normalizeThaiText(extractedReceiverName);
    const cfgName = normalizeThaiText(config.accountName);
    if (extName && cfgName) {
        if (extName.includes(cfgName) || cfgName.includes(extName)) {
            return true;
        }
        // Check significant tokens (length >= 3) from configured account name
        const tokens = (config.accountName || "")
            .split(/[\s\-_/]+/)
            .map((t) => normalizeThaiText(t))
            .filter((t) => t.length >= 3);
        if (tokens.length > 0) {
            const matched = tokens.filter((t) => extName.includes(t));
            if (matched.length >= Math.min(2, tokens.length)) {
                return true;
            }
        }
    }

    // If admin hasn't configured any account identifier yet, do not falsely block on receiver
    if (!cfgAccDigits && !cfgPpDigits && !cfgName) {
        return true;
    }

    return false;
}

/**
 * Determine if sender name on slip appears to be a third-party transfer (informational only; never blocks).
 */
export function detectThirdPartyTransfer(
    senderName: string | undefined,
    applicantFullName: string | undefined
): boolean {
    const s = normalizeThaiText(senderName);
    const a = normalizeThaiText(applicantFullName);
    if (!s || !a) return false;
    if (s.includes(a) || a.includes(s)) return false;

    const aTokens = (applicantFullName || "")
        .split(/\s+/)
        .map((t) => normalizeThaiText(t))
        .filter((t) => t.length >= 2);

    if (aTokens.length > 0 && aTokens.some((t) => s.includes(t))) {
        return false;
    }
    return true;
}
