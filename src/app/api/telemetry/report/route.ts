import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
    DEFAULT_TELEMETRY_KEY,
    DSD_INSTITUTES,
    findDsdInstitute,
    getRegionByProvince,
    normalizeProvinceName,
} from "@/lib/dsd-institutes";

const CORS_HEADERS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, x-telemetry-key",
};

function sanitizeString(val: unknown, maxLen = 200): string {
    return String(val ?? "")
        .trim()
        .slice(0, maxLen);
}

function sanitizeInt(val: unknown): number {
    const n = Number(val);
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.min(Math.floor(n), 100_000_000);
}

function sanitizeUrl(val: unknown): string {
    const raw = sanitizeString(val, 300);
    if (!raw) return "";
    if (!/^https?:\/\//i.test(raw)) return "";
    return raw.replace(/\/+$/, "");
}

async function sendNewInstallLineAlert(params: {
    instituteName: string;
    instituteShortName: string;
    province: string;
    region: string;
    siteUrl: string;
    totalInstalled: number;
    totalProvinces: number;
}) {
    const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
    if (!token) return;

    // 1. Check SystemSetting override first, then ENV, then fallback to Super Admin LINE accounts
    const targetIds = new Set<string>();
    try {
        const setting = await prisma.systemSetting.findUnique({
            where: { key: "telemetry_notify_line_to" },
        });
        const rawSetting = setting?.value?.trim() || process.env.TELEMETRY_NOTIFY_LINE_TO?.trim() || "";
        if (rawSetting) {
            rawSetting
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean)
                .forEach((id) => targetIds.add(id));
        }

        if (targetIds.size === 0) {
            const admins = await prisma.user.findMany({
                where: {
                    role: { contains: "admin" },
                    lineUserId: { not: null },
                },
                select: { lineUserId: true },
                take: 5,
            });
            for (const a of admins) {
                if (a.lineUserId) targetIds.add(a.lineUserId);
            }
        }
    } catch (err) {
        console.warn("Telemetry LINE lookup error:", err);
        return;
    }

    if (targetIds.size === 0) return;

    const nowThai = new Date().toLocaleString("th-TH", {
        timeZone: "Asia/Bangkok",
        dateStyle: "medium",
        timeStyle: "short",
    });

    const flexMessage = {
        type: "flex",
        altText: `🎉 หน่วยงานใหม่ติดตั้ง DSD Skill Queue: ${params.instituteShortName || params.instituteName} (${params.province})`,
        contents: {
            type: "bubble",
            size: "mega",
            header: {
                type: "box",
                layout: "vertical",
                backgroundColor: "#071B3A",
                paddingAll: "16px",
                contents: [
                    {
                        type: "text",
                        text: "🎉 มีหน่วยงานติดตั้งระบบใหม่!",
                        color: "#F5C451",
                        weight: "bold",
                        size: "md",
                    },
                    {
                        type: "text",
                        text: "DSD Skill Queue Nationwide Network",
                        color: "#CBD5E1",
                        size: "xs",
                        margin: "xs",
                    },
                ],
            },
            body: {
                type: "box",
                layout: "vertical",
                spacing: "sm",
                paddingAll: "16px",
                contents: [
                    {
                        type: "text",
                        text: params.instituteName,
                        weight: "bold",
                        size: "md",
                        color: "#0F172A",
                        wrap: true,
                    },
                    {
                        type: "box",
                        layout: "baseline",
                        spacing: "sm",
                        contents: [
                            { type: "text", text: "จังหวัด:", color: "#64748B", size: "xs", flex: 2 },
                            { type: "text", text: `${params.province} (ภาค${params.region})`, color: "#0F172A", size: "xs", weight: "bold", flex: 5, wrap: true },
                        ],
                    },
                    {
                        type: "box",
                        layout: "baseline",
                        spacing: "sm",
                        contents: [
                            { type: "text", text: "เวลาติดตั้ง:", color: "#64748B", size: "xs", flex: 2 },
                            { type: "text", text: nowThai, color: "#0F172A", size: "xs", flex: 5, wrap: true },
                        ],
                    },
                    {
                        type: "box",
                        layout: "baseline",
                        spacing: "sm",
                        contents: [
                            { type: "text", text: "ภาพรวมกรมฯ:", color: "#64748B", size: "xs", flex: 2 },
                            {
                                type: "text",
                                text: `${params.totalInstalled} / ${DSD_INSTITUTES.length} หน่วยงาน (${params.totalProvinces} / 77 จว.)`,
                                color: "#059669",
                                size: "xs",
                                weight: "bold",
                                flex: 5,
                                wrap: true,
                            },
                        ],
                    },
                ],
            },
            footer: {
                type: "box",
                layout: "vertical",
                spacing: "sm",
                paddingAll: "12px",
                contents: [
                    ...(params.siteUrl
                        ? [
                              {
                                  type: "button",
                                  style: "primary",
                                  color: "#123B70",
                                  height: "sm",
                                  action: {
                                      type: "uri",
                                      label: "เปิดดูเว็บไซต์หน่วยงาน",
                                      uri: params.siteUrl,
                                  },
                              },
                          ]
                        : []),
                    {
                        type: "button",
                        style: "secondary",
                        height: "sm",
                        action: {
                            type: "uri",
                            label: "ดูแผนที่เครือข่ายทั่วประเทศ",
                            uri: "https://dsd-yala-skill-queue.dsd24yala-95.workers.dev/admin/deployments",
                        },
                    },
                ],
            },
        },
    };

    await Promise.allSettled(
        Array.from(targetIds).map((to) =>
            fetch("https://api.line.me/v2/bot/message/push", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    to,
                    messages: [flexMessage],
                }),
                signal: AbortSignal.timeout(4000),
            })
        )
    );
}

export async function OPTIONS() {
    return new NextResponse(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(req: Request) {
    try {
        const expectedKey = process.env.TELEMETRY_INGEST_KEY || DEFAULT_TELEMETRY_KEY;
        const providedKey = req.headers.get("x-telemetry-key") || "";

        if (!providedKey || providedKey !== expectedKey) {
            return NextResponse.json(
                { error: "Invalid telemetry key" },
                { status: 401, headers: CORS_HEADERS }
            );
        }

        const body = await req.json().catch(() => null);
        if (!body || typeof body !== "object") {
            return NextResponse.json(
                { error: "Invalid JSON payload" },
                { status: 400, headers: CORS_HEADERS }
            );
        }

        const instanceId = sanitizeString(body.instanceId, 100);
        const siteUrl = sanitizeUrl(body.siteUrl);
        const rawOrgCode = sanitizeString(body.orgCode, 40);
        const rawInstituteName = sanitizeString(body.instituteName, 200);
        const rawShortName = sanitizeString(body.instituteShortName, 120);
        const rawProvince = sanitizeString(body.province, 80);

        if (!instanceId || (!rawInstituteName && !rawOrgCode)) {
            return NextResponse.json(
                { error: "Missing required fields (instanceId, instituteName)" },
                { status: 400, headers: CORS_HEADERS }
            );
        }

        const matched = findDsdInstitute({
            orgCode: rawOrgCode,
            instituteName: rawInstituteName,
            province: rawProvince,
        });

        const instituteName = rawInstituteName || matched?.name || "หน่วยงานไม่ระบุชื่อ";
        const instituteShortName = rawShortName || matched?.shortName || instituteName;
        const province = normalizeProvinceName(rawProvince) || matched?.province || "ไม่ระบุจังหวัด";
        const region = matched?.region || getRegionByProvince(province);
        const orgCode = rawOrgCode || matched?.orgCode || null;
        const workerName = sanitizeString(body.workerName, 100) || null;
        const appVersion = sanitizeString(body.appVersion, 40) || "1.0.0";
        const enableTraining = body.enableTraining !== false && body.enableTraining !== "false";
        const enableTesting = body.enableTesting !== false && body.enableTesting !== "false";

        const stats = body.stats && typeof body.stats === "object" ? body.stats : body;
        const totalMembers = sanitizeInt(stats.totalMembers);
        const totalBookings = sanitizeInt(stats.totalBookings);
        const completedTests = sanitizeInt(stats.completedTests);
        const activeCourses = sanitizeInt(stats.activeCourses);
        const activeBranches = sanitizeInt(stats.activeBranches);

        const now = new Date();

        // Check existing by instanceId or same non-empty siteUrl (avoid duplicates on re-deploy)
        let existing = await prisma.instituteDeployment.findUnique({
            where: { instanceId },
        });
        if (!existing && siteUrl) {
            existing = await prisma.instituteDeployment.findFirst({
                where: { siteUrl },
            });
        }

        let isNewInstall = false;
        let saved;

        if (existing) {
            saved = await prisma.instituteDeployment.update({
                where: { id: existing.id },
                data: {
                    instanceId: existing.instanceId,
                    orgCode: orgCode ?? existing.orgCode,
                    instituteName,
                    instituteShortName,
                    province,
                    region,
                    siteUrl: siteUrl || existing.siteUrl,
                    workerName: workerName ?? existing.workerName,
                    appVersion,
                    enableTraining,
                    enableTesting,
                    totalMembers: Math.max(totalMembers, body.event === "install" ? existing.totalMembers : totalMembers),
                    totalBookings: Math.max(totalBookings, body.event === "install" ? existing.totalBookings : totalBookings),
                    completedTests: Math.max(completedTests, body.event === "install" ? existing.completedTests : completedTests),
                    activeCourses: body.event === "install" ? existing.activeCourses : activeCourses,
                    activeBranches: body.event === "install" ? existing.activeBranches : activeBranches,
                    lastHeartbeatAt: now,
                    heartbeatCount: { increment: 1 },
                },
            });
        } else {
            isNewInstall = true;
            saved = await prisma.instituteDeployment.create({
                data: {
                    instanceId,
                    orgCode,
                    instituteName,
                    instituteShortName,
                    province,
                    region,
                    siteUrl: siteUrl || "https://pending-deploy.workers.dev",
                    workerName,
                    appVersion,
                    enableTraining,
                    enableTesting,
                    totalMembers,
                    totalBookings,
                    completedTests,
                    activeCourses,
                    activeBranches,
                    installedAt: now,
                    lastHeartbeatAt: now,
                    heartbeatCount: 1,
                },
            });
        }

        if (isNewInstall) {
            try {
                const allDeployments = await prisma.instituteDeployment.findMany({
                    select: { province: true },
                });
                const uniqueProvinces = new Set(
                    allDeployments.map((d) => normalizeProvinceName(d.province)).filter(Boolean)
                );
                await sendNewInstallLineAlert({
                    instituteName: saved.instituteName,
                    instituteShortName: saved.instituteShortName || saved.instituteName,
                    province: saved.province,
                    region: saved.region || "ส่วนกลาง",
                    siteUrl: saved.siteUrl,
                    totalInstalled: allDeployments.length,
                    totalProvinces: uniqueProvinces.size,
                });
            } catch (alertErr) {
                console.warn("Failed to send new install LINE alert:", alertErr);
            }
        }

        return NextResponse.json(
            {
                ok: true,
                isNewInstall,
                id: saved.id,
                province: saved.province,
                region: saved.region,
            },
            { status: 200, headers: CORS_HEADERS }
        );
    } catch (error: any) {
        console.error("Telemetry report error:", error);
        return NextResponse.json(
            { error: "Failed to process telemetry report" },
            { status: 500, headers: CORS_HEADERS }
        );
    }
}
