import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkStaffAuth } from "@/lib/auth-guard";

// GET: Fetch all active LINE chat sessions and messages
export async function GET() {
    try {
        const { errorResponse } = await checkStaffAuth();
        if (errorResponse) return errorResponse;

        // Sync any missing linked Users into LineChatSession in a single batch query
        const linkedUsers = await prisma.user.findMany({
            where: { lineUserId: { not: null } },
            select: { lineUserId: true, fullName: true, phoneNumber: true }
        });

        const toCreate = linkedUsers
            .filter((u): u is { lineUserId: string; fullName: string | null; phoneNumber: string | null } => Boolean(u.lineUserId))
            .map((u) => ({
                lineUserId: u.lineUserId,
                userName: u.fullName || "ผู้ใช้งาน",
                userPhone: u.phoneNumber,
                lastMessage: "ผูกบัญชี LINE แล้ว",
                status: "active"
            }));

        if (toCreate.length > 0) {
            await prisma.lineChatSession.createMany({
                data: toCreate,
                skipDuplicates: true
            });
        }

        const sessions = await prisma.lineChatSession.findMany({
            orderBy: { lastMessageAt: "desc" },
            include: {
                messages: {
                    orderBy: { createdAt: "asc" }
                }
            }
        });

        return NextResponse.json({ sessions });
    } catch (error: any) {
        console.error("GET Admin Line Chat Error:", error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

// POST: Admin sends a reply message to LINE User via Push Message API
export async function POST(req: Request) {
    try {
        const { errorResponse, session: authSession } = await checkStaffAuth();
        if (errorResponse) return errorResponse;

        const body = await req.json();
        const { sessionId, message } = body;

        if (!sessionId || !message || typeof message !== "string" || !message.trim()) {
            return NextResponse.json({ error: "กรุณาระบุ sessionId และข้อความตอบกลับ" }, { status: 400 });
        }

        const chatSession = await prisma.lineChatSession.findUnique({
            where: { id: sessionId }
        });

        if (!chatSession) {
            return NextResponse.json({ error: "ไม่พบเซสชันการสนทนา" }, { status: 404 });
        }

        const senderName = authSession?.user?.name || "เจ้าหน้าที่ สพร.24 ยะลา";

        // Save Admin Chat Message to Database
        const newMessage = await prisma.lineChatMessage.create({
            data: {
                sessionId: chatSession.id,
                sender: "admin",
                senderName,
                message: message.trim(),
                read: true
            }
        });

        // Update Session Metadata (Reset unreadCount)
        await prisma.lineChatSession.update({
            where: { id: chatSession.id },
            data: {
                lastMessage: `[แอดมิน] ${message.trim()}`,
                lastMessageAt: new Date(),
                unreadCount: 0
            }
        });

        // Send Push Message to LINE User if accessToken is available
        const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
        if (token && chatSession.lineUserId) {
            try {
                const res = await fetch("https://api.line.me/v2/bot/message/push", {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "Authorization": `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        to: chatSession.lineUserId,
                        messages: [{ type: "text", text: message.trim() }]
                    })
                });

                if (!res.ok) {
                    const errText = await res.text();
                    console.error("LINE Push Message Error:", errText);
                }
            } catch (pushErr) {
                console.error("Failed to push LINE message:", pushErr);
            }
        }

        return NextResponse.json({ success: true, message: newMessage });
    } catch (error: any) {
        console.error("POST Admin Line Chat Error:", error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
