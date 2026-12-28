import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkSuperAdminAuth } from "@/lib/auth-guard";
import {
    DSD_INSTITUTES,
    THAILAND_PROVINCES,
    normalizeProvinceName,
    type DsdRegion,
} from "@/lib/dsd-institutes";

type DeploymentHealth = "prototype" | "online" | "idle" | "offline";

function getHealthStatus(d: { isPrototype: boolean; lastHeartbeatAt: Date }): DeploymentHealth {
    if (d.isPrototype) return "prototype";
    const diffDays = (Date.now() - new Date(d.lastHeartbeatAt).getTime()) / (1000 * 60 * 60 * 24);
    if (diffDays <= 7) return "online";
    if (diffDays <= 30) return "idle";
    return "offline";
}

export async function GET() {
    const { errorResponse } = await checkSuperAdminAuth();
    if (errorResponse) return errorResponse;

    try {
        const [deployments, notifySetting] = await Promise.all([
            prisma.instituteDeployment.findMany({
                orderBy: [{ isPrototype: "desc" }, { lastHeartbeatAt: "desc" }],
            }),
            prisma.systemSetting.findUnique({
                where: { key: "telemetry_notify_line_to" },
            }),
        ]);

        const now = Date.now();
        const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

        const enriched = deployments.map((d) => ({
            ...d,
            province: normalizeProvinceName(d.province) || d.province,
            health: getHealthStatus(d),
        }));

        // Match against 96 DSD institutes
        const byOrgCode = new Map(enriched.filter((d) => d.orgCode).map((d) => [d.orgCode!, d]));
        const byName = new Map(enriched.map((d) => [d.instituteName, d]));

        const catalog96 = DSD_INSTITUTES.map((inst) => {
            const matched =
                byOrgCode.get(inst.orgCode) ||
                byName.get(inst.name) ||
                enriched.find(
                    (d) =>
                        inst.region !== "ส่วนกลาง" &&
                        normalizeProvinceName(d.province) === inst.province &&
                        d.region !== "ส่วนกลาง"
                );
            return {
                ...inst,
                installed: Boolean(matched),
                deployment: matched || null,
            };
        });

        // Build 77-province stats for Thailand map
        const provinceStats = THAILAND_PROVINCES.map((prov) => {
            const provDeployments = enriched.filter(
                (d) => normalizeProvinceName(d.province) === prov.name
            );
            let status: "none" | DeploymentHealth = "none";
            if (provDeployments.some((d) => d.isPrototype)) status = "prototype";
            else if (provDeployments.some((d) => d.health === "online")) status = "online";
            else if (provDeployments.some((d) => d.health === "idle")) status = "idle";
            else if (provDeployments.length > 0) status = "offline";

            return {
                ...prov,
                status,
                count: provDeployments.length,
                totalBookings: provDeployments.reduce((s, d) => s + d.totalBookings, 0),
                totalMembers: provDeployments.reduce((s, d) => s + d.totalMembers, 0),
                institutes: provDeployments.map((d) => ({
                    id: d.id,
                    name: d.instituteShortName || d.instituteName,
                    siteUrl: d.siteUrl,
                    health: d.health,
                    lastHeartbeatAt: d.lastHeartbeatAt,
                })),
            };
        });

        // Region breakdown
        const regions: DsdRegion[] = ["เหนือ", "อีสาน", "กลาง", "ตะวันออก", "ตะวันตก", "ใต้", "ส่วนกลาง"];
        const regionStats = regions.map((region) => {
            const totalInRegion = catalog96.filter((c) => c.region === region).length;
            const installedInRegion = catalog96.filter((c) => c.region === region && c.installed).length;
            return {
                region,
                total: totalInRegion,
                installed: installedInRegion,
                percent: totalInRegion > 0 ? Math.round((installedInRegion / totalInRegion) * 100) : 0,
            };
        });

        const coveredProvinces = provinceStats.filter((p) => p.count > 0).length;
        const onlineCount = enriched.filter((d) => d.health === "online" || d.health === "prototype").length;
        const newLast7DaysCount = enriched.filter(
            (d) => !d.isPrototype && now - new Date(d.installedAt).getTime() <= sevenDaysMs
        ).length;

        return NextResponse.json({
            summary: {
                installedCount: enriched.length,
                totalInstitutes: DSD_INSTITUTES.length,
                coveredProvinces,
                totalProvinces: THAILAND_PROVINCES.length,
                onlineCount,
                newLast7DaysCount,
                totalBookings: enriched.reduce((s, d) => s + d.totalBookings, 0),
                totalMembers: enriched.reduce((s, d) => s + d.totalMembers, 0),
                completedTests: enriched.reduce((s, d) => s + d.completedTests, 0),
            },
            deployments: enriched,
            catalog96,
            provinceStats,
            regionStats,
            notifyLineTo: notifySetting?.value || process.env.TELEMETRY_NOTIFY_LINE_TO || "",
            hasLineToken: Boolean(process.env.LINE_CHANNEL_ACCESS_TOKEN),
        });
    } catch (error: any) {
        console.error("Failed to load deployments:", error);
        return NextResponse.json(
            { error: error.message || "Failed to load deployments" },
            { status: 500 }
        );
    }
}

export async function POST(req: Request) {
    const { errorResponse } = await checkSuperAdminAuth();
    if (errorResponse) return errorResponse;

    try {
        const body = await req.json().catch(() => ({}));
        const action = String(body.action || "");

        if (action === "sync_prototype") {
            const [totalMembers, totalBookings, completedTests, activeCourses, activeBranches] =
                await Promise.all([
                    prisma.user.count({ where: { role: "member" } }),
                    prisma.queueBooking.count(),
                    prisma.queueBooking.count({ where: { bookingType: "test", status: "completed" } }),
                    prisma.masterCourse.count({ where: { status: "active" } }),
                    prisma.masterBranch.count({ where: { status: "active" } }),
                ]);

            const now = new Date();
            const record = await prisma.instituteDeployment.upsert({
                where: { instanceId: "dsd24-yala-prototype" },
                create: {
                    instanceId: "dsd24-yala-prototype",
                    orgCode: "1703000000000000",
                    instituteName: "สถาบันพัฒนาฝีมือแรงงาน 24 ยะลา",
                    instituteShortName: "สพร.24 ยะลา (ต้นแบบ)",
                    province: "ยะลา",
                    region: "ใต้",
                    siteUrl: "https://dsd-yala-skill-queue.dsd24yala-95.workers.dev",
                    workerName: "dsd-yala-skill-queue",
                    appVersion: "2.0.0-prototype",
                    enableTraining: true,
                    enableTesting: true,
                    totalMembers,
                    totalBookings,
                    completedTests,
                    activeCourses,
                    activeBranches,
                    isPrototype: true,
                    installedAt: now,
                    lastHeartbeatAt: now,
                    heartbeatCount: 1,
                },
                update: {
                    totalMembers,
                    totalBookings,
                    completedTests,
                    activeCourses,
                    activeBranches,
                    isPrototype: true,
                    lastHeartbeatAt: now,
                    heartbeatCount: { increment: 1 },
                },
            });

            return NextResponse.json({ ok: true, deployment: record });
        }

        if (action === "save_notify_line") {
            const notifyLineTo = String(body.notifyLineTo || "").trim();
            await prisma.systemSetting.upsert({
                where: { key: "telemetry_notify_line_to" },
                create: { key: "telemetry_notify_line_to", value: notifyLineTo },
                update: { value: notifyLineTo },
            });
            return NextResponse.json({ ok: true, notifyLineTo });
        }

        if (action === "test_notify_line") {
            const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
            if (!token) {
                return NextResponse.json(
                    { error: "ยังไม่ได้ตั้งค่า LINE_CHANNEL_ACCESS_TOKEN ในระบบ" },
                    { status: 400 }
                );
            }
            const setting = await prisma.systemSetting.findUnique({
                where: { key: "telemetry_notify_line_to" },
            });
            const raw = String(body.notifyLineTo ?? setting?.value ?? process.env.TELEMETRY_NOTIFY_LINE_TO ?? "").trim();
            let targets = raw.split(",").map((s) => s.trim()).filter(Boolean);
            if (targets.length === 0) {
                const admins = await prisma.user.findMany({
                    where: { role: { contains: "admin" }, lineUserId: { not: null } },
                    select: { lineUserId: true },
                    take: 5,
                });
                targets = admins.map((a) => a.lineUserId!).filter(Boolean);
            }
            if (targets.length === 0) {
                return NextResponse.json(
                    { error: "ไม่พบ LINE User ID / Group ID ปลายทาง กรุณากรอกค่าหรือผูก LINE กับบัญชี Super Admin" },
                    { status: 400 }
                );
            }

            const res = await fetch("https://api.line.me/v2/bot/message/push", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    to: targets[0],
                    messages: [
                        {
                            type: "text",
                            text: "✅ ทดสอบการแจ้งเตือนสำเร็จ!\nระบบติดตามการติดตั้ง DSD Skill Queue ทั่วประเทศ พร้อมส่งแจ้งเตือนเข้าช่องทางนี้เมื่อมีหน่วยงานใหม่ติดตั้งระบบครับ",
                        },
                    ],
                }),
            });

            if (!res.ok) {
                const err = await res.json().catch(() => ({}));
                return NextResponse.json(
                    { error: err.message || "ส่งข้อความทดสอบไปยัง LINE ไม่สำเร็จ" },
                    { status: 400 }
                );
            }
            return NextResponse.json({ ok: true, sentTo: targets[0] });
        }

        return NextResponse.json({ error: "Unknown action" }, { status: 400 });
    } catch (error: any) {
        console.error("Admin deployments POST error:", error);
        return NextResponse.json({ error: error.message || "Action failed" }, { status: 500 });
    }
}

export async function DELETE(req: Request) {
    const { errorResponse } = await checkSuperAdminAuth();
    if (errorResponse) return errorResponse;

    try {
        const { searchParams } = new URL(req.url);
        const id = searchParams.get("id");
        if (!id) {
            return NextResponse.json({ error: "Missing deployment id" }, { status: 400 });
        }

        await prisma.instituteDeployment.delete({ where: { id } });
        return NextResponse.json({ ok: true });
    } catch (error: any) {
        console.error("Admin deployments DELETE error:", error);
        return NextResponse.json({ error: error.message || "Delete failed" }, { status: 500 });
    }
}
