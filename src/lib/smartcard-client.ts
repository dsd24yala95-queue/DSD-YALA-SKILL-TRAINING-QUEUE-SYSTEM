import { resolveDopaAddressNames } from "@/lib/dopaAddressCodes";

export interface SmartCardDraft {
    reg_title?: string;
    reg_firstname?: string;
    reg_lastname?: string;
    reg_firstnameEng?: string;
    reg_lastnameEng?: string;
    reg_citizenid?: string;
    reg_birth?: string;
    reg_address_no?: string;
    reg_address_moo?: string;
    reg_address_soi?: string;
    reg_address_street?: string;
    reg_address_province?: string;
    reg_address_district?: string;
    reg_address_subdistrict?: string;
    gender?: string;
    nationality?: string;
    profileImage?: string;
    [key: string]: unknown;
}

export type SmartCardErrorCode =
    | "AGENT_NOT_RUNNING"
    | "READER_NOT_FOUND"
    | "CARD_READ_ERROR"
    | "TIMEOUT";

export interface SmartCardReadResult {
    succeeded: boolean;
    message: string;
    draft: SmartCardDraft | null;
    errorCode?: SmartCardErrorCode;
    unresolvedAddress?: Record<string, string> | null;
}

export interface SmartCardHealthResult {
    online: boolean;
    app?: string;
    version?: string;
    readers: string[];
    hasReader: boolean;
}

export function toPhotoDataUrl(raw?: string | null): string | null {
    if (!raw || typeof raw !== "string") return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (
        trimmed.startsWith("data:image/") ||
        trimmed.startsWith("http://") ||
        trimmed.startsWith("https://") ||
        (trimmed.startsWith("/") && !trimmed.startsWith("/9j/"))
    ) {
        return trimmed;
    }
    return `data:image/jpeg;base64,${trimmed}`;
}

export function getSmartCardAgentUrl(): string {
    if (typeof window !== "undefined") {
        const custom = window.localStorage.getItem("dsd_smartcard_agent_url")?.trim();
        if (custom) return custom.replace(/\/+$/, "");
    }
    return (process.env.NEXT_PUBLIC_SMARTCARD_URL || "http://127.0.0.1:5080").replace(/\/+$/, "");
}

export async function checkSmartCardAgentHealth(timeoutMs = 1800): Promise<SmartCardHealthResult> {
    const baseUrl = getSmartCardAgentUrl();
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(`${baseUrl}/api/health`, {
            method: "GET",
            signal: controller.signal,
            cache: "no-store",
        });
        if (res.ok) {
            const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
            const readers = Array.isArray(data.readers) ? data.readers.map(String) : [];
            return {
                online: true,
                app: typeof data.app === "string" ? data.app : "DsdCardBridge",
                version: typeof data.version === "string" ? data.version : undefined,
                readers,
                hasReader: Boolean(data.hasReader ?? readers.length > 0),
            };
        }
        // Fallback: legacy Dsd.Register.Web exposes /api/server-info
        const legacyRes = await fetch(`${baseUrl}/api/server-info`, {
            method: "GET",
            signal: controller.signal,
            cache: "no-store",
        });
        if (legacyRes.ok) {
            return { online: true, app: "Dsd.Register.Web", readers: [], hasReader: true };
        }
        return { online: false, readers: [], hasReader: false };
    } catch {
        return { online: false, readers: [], hasReader: false };
    } finally {
        clearTimeout(timeoutId);
    }
}

export async function tryWakeSmartCardAgent(): Promise<boolean> {
    if (typeof window === "undefined") return false;
    try {
        const iframe = document.createElement("iframe");
        iframe.style.display = "none";
        iframe.src = "dsdcard://start";
        document.body.appendChild(iframe);
        setTimeout(() => {
            try {
                document.body.removeChild(iframe);
            } catch {}
        }, 1200);
    } catch {
        return false;
    }

    // Poll briefly to see if the registered local bridge came online
    for (let i = 0; i < 4; i++) {
        await new Promise((r) => setTimeout(r, 550));
        const health = await checkSmartCardAgentHealth(900);
        if (health.online) return true;
    }
    return false;
}

/**
 * Calls the local DSD Register Web smart card reader endpoint (`POST /api/smartcard/read`).
 * Supports both PascalCase (default .NET System.Text.Json with PropertyNamingPolicy = null)
 * and camelCase JSON payloads.
 */
export async function readSmartCardFromAgent(options?: { allowWakeup?: boolean }): Promise<SmartCardReadResult> {
    const baseUrl = getSmartCardAgentUrl();
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
        const res = await fetch(`${baseUrl}/api/smartcard/read`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: controller.signal,
        });

        const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        const succeeded = Boolean(data.Succeeded ?? data.succeeded ?? res.ok);
        const message = String(
            data.Message ??
                data.message ??
                (res.ok ? "อ่านบัตรสำเร็จ" : "ไม่สามารถอ่านข้อมูลจากบัตรประชาชนได้")
        );
        const rawDraft = (data.Draft ?? data.draft ?? null) as SmartCardDraft | null;
        const unresolvedAddress = (data.UnresolvedAddress ?? data.unresolvedAddress ?? null) as Record<string, string> | null;
        const rawErrorCode = String(data.ErrorCode ?? data.errorCode ?? "").trim();

        if (!res.ok || !succeeded || !rawDraft) {
            const errorCode: SmartCardErrorCode =
                rawErrorCode === "READER_NOT_FOUND"
                    ? "READER_NOT_FOUND"
                    : "CARD_READ_ERROR";
            return { succeeded: false, message, draft: null, errorCode, unresolvedAddress };
        }

        // Normalize DSD Register Web (titles.json: 003=นาย, 004=นางสาว, 005=นาง)
        // to DSD Skill Queue form codes (001=นาย, 002=นาง, 003=นางสาว)
        const TITLE_MAP: Record<string, string> = {
            "003": "001",
            "004": "003",
            "005": "002",
        };
        const rawTitle = String(rawDraft.reg_title ?? "").trim();
        const normalizedTitle = TITLE_MAP[rawTitle] ?? (rawTitle || "001");

        const rawBirth = rawDraft.reg_birth ? String(rawDraft.reg_birth).trim() : "";
        const normalizedBirth = rawBirth.length >= 10 ? rawBirth.slice(0, 10) : rawBirth;

        const rawGender = String(rawDraft.gender ?? "").trim();
        const normalizedGender =
            rawGender === "ชาย" || rawGender === "M" ? "1" :
            rawGender === "หญิง" || rawGender === "F" ? "2" :
            rawGender || (normalizedTitle === "001" ? "1" : "2");

        const { provinceCode, districtName, subdistrictName } = resolveDopaAddressNames(
            rawDraft.reg_address_province,
            rawDraft.reg_address_district,
            rawDraft.reg_address_subdistrict
        );

        const rawPhoto = typeof rawDraft.profileImage === "string" ? rawDraft.profileImage.trim() : "";
        const normalizedPhoto = toPhotoDataUrl(rawPhoto) ?? "";

        const draft: SmartCardDraft = {
            ...rawDraft,
            reg_title: normalizedTitle,
            reg_birth: normalizedBirth,
            gender: normalizedGender,
            reg_address_province: provinceCode || String(rawDraft.reg_address_province ?? ""),
            reg_address_district: districtName || String(rawDraft.reg_address_district ?? ""),
            reg_address_subdistrict: subdistrictName || String(rawDraft.reg_address_subdistrict ?? ""),
            profileImage: normalizedPhoto,
        };

        return { succeeded: true, message, draft, unresolvedAddress };
    } catch (err: unknown) {
        if (err instanceof Error && err.name === "AbortError") {
            return {
                succeeded: false,
                message: "หมดเวลาการเชื่อมต่อเครื่องอ่านบัตร (15 วินาที) กรุณาลองใหม่อีกครั้ง",
                draft: null,
                errorCode: "TIMEOUT",
            };
        }
        if (options?.allowWakeup !== false) {
            const wokeUp = await tryWakeSmartCardAgent();
            if (wokeUp) {
                return readSmartCardFromAgent({ allowWakeup: false });
            }
        }
        return {
            succeeded: false,
            message: `ไม่พบโปรแกรมเชื่อมเครื่องอ่านบัตรบนเครื่องนี้ (${baseUrl})`,
            draft: null,
            errorCode: "AGENT_NOT_RUNNING",
        };
    } finally {
        clearTimeout(timeoutId);
    }
}
