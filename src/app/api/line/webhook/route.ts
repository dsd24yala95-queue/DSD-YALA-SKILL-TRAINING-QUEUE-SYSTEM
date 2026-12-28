import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import crypto from "crypto";

interface AutoReplyConfig {
    welcomeMessage: string;
    linkingGuide: string;
    fallbackMessage: string;
}

const DEFAULT_AUTO_REPLY: AutoReplyConfig = {
    welcomeMessage:
        "👋 สวัสดีครับ ยินดีต้อนรับสู่ LINE Official Account\nสถาบันพัฒนาฝีมือแรงงาน 24 ยะลา (สพร.24 ยะลา)\n\nช่องทางนี้ใช้สำหรับแจ้งเตือนวันนัดหมาย แจ้งเรียกคิว และติดตามสถานะการฝึกอบรม / ทดสอบมาตรฐานฝีมือแรงงานครับ",
    linkingGuide:
        "🔗 วิธีเชื่อมต่อบัญชีเพื่อรับแจ้งเตือน\n\n1. พิมพ์เบอร์โทรศัพท์ 10 หลักที่ใช้สมัครในระบบส่งมาในแชทนี้ได้เลย\n(ตัวอย่าง: 0812345678 หรือ 081-234-5678)\n\n2. รอข้อความยืนยัน ✅ เชื่อมต่อสำเร็จแล้ว! จากระบบ\n\n📌 หากยังไม่เคยลงทะเบียนสมาชิก สมัครฟรีได้ที่:\nhttps://dsd-yala-skill-queue.dsd24yala-95.workers.dev/register",
    fallbackMessage:
        "🙏 ขอบคุณที่ติดต่อ สพร.24 ยะลา ครับ\n\nขณะนี้บัญชี LINE ของคุณยังไม่ได้เชื่อมต่อกับระบบจองคิว\nกรุณาพิมพ์เบอร์โทรศัพท์ 10 หลักที่ลงทะเบียนไว้ส่งมาในแชทนี้ (เช่น 0812345678) เพื่อเชื่อมต่อบัญชีและรับการแจ้งเตือนอัตโนมัติครับ\n\nหรือสมัครสมาชิกใหม่ได้ที่:\nhttps://dsd-yala-skill-queue.dsd24yala-95.workers.dev/register",
};

async function getAutoReplyConfig(): Promise<AutoReplyConfig> {
    try {
        const setting = await prisma.systemSetting.findUnique({
            where: { key: "line_auto_reply" },
        });
        if (setting?.value) {
            const parsed = JSON.parse(setting.value) as Partial<AutoReplyConfig>;
            return {
                welcomeMessage: parsed.welcomeMessage?.trim() || DEFAULT_AUTO_REPLY.welcomeMessage,
                linkingGuide: parsed.linkingGuide?.trim() || DEFAULT_AUTO_REPLY.linkingGuide,
                fallbackMessage: parsed.fallbackMessage?.trim() || DEFAULT_AUTO_REPLY.fallbackMessage,
            };
        }
    } catch (e) {
        console.error("[LINE Webhook] Failed to load line_auto_reply:", e);
    }
    return DEFAULT_AUTO_REPLY;
}

export async function POST(req: Request) {
    try {
        const bodyText = await req.text();
        const signature = req.headers.get("x-line-signature");
        const channelSecret = process.env.LINE_CHANNEL_SECRET;
        const accessToken = process.env.LINE_CHANNEL_ACCESS_TOKEN;

        // Verify Signature (fail-closed in production when channel secret is missing)
        if (!channelSecret) {
            if (process.env.NODE_ENV === "production") {
                console.error("[LINE Webhook] LINE_CHANNEL_SECRET is missing in production.");
                return NextResponse.json({ error: "LINE webhook not configured" }, { status: 503 });
            }
        } else {
            if (!signature) {
                return NextResponse.json({ error: "Missing signature" }, { status: 401 });
            }
            const hash = crypto.createHmac("SHA256", channelSecret).update(bodyText).digest("base64");
            const hashBuf = Buffer.from(hash, "utf8");
            const sigBuf = Buffer.from(signature, "utf8");
            if (hashBuf.length !== sigBuf.length || !crypto.timingSafeEqual(hashBuf, sigBuf)) {
                return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
            }
        }

        const body = JSON.parse(bodyText);

        if (body.events && body.events.length > 0) {
            const autoReply = await getAutoReplyConfig();
            for (const event of body.events) {
                const lineUserId = event.source?.userId;
                if (!lineUserId) continue;

                // ─── 1. EVENT: FOLLOW (User adds LINE OA) ───────────────────
                if (event.type === "follow") {
                    const welcomeText = [autoReply.welcomeMessage, autoReply.linkingGuide]
                        .filter(Boolean)
                        .join("\n\n");

                    // Create/Upsert Chat Session
                    await prisma.lineChatSession.upsert({
                        where: { lineUserId },
                        update: { status: "active", updatedAt: new Date() },
                        create: {
                            lineUserId,
                            lastMessage: "เพิ่มเพื่อน LINE OA",
                            status: "active"
                        }
                    });

                    if (accessToken && event.replyToken) {
                        await sendLineReply(event.replyToken, welcomeText, accessToken);
                    }
                }

                // ─── 2. EVENT: UNFOLLOW (User blocks / unfollows) ───────────
                else if (event.type === "unfollow") {
                    // Unbind lineUserId from User table
                    await prisma.user.updateMany({
                        where: { lineUserId },
                        data: { lineUserId: null }
                    });

                    // Update Chat Session status
                    await prisma.lineChatSession.updateMany({
                        where: { lineUserId },
                        data: { status: "unfollowed", updatedAt: new Date() }
                    });
                }

                // ─── 3. EVENT: POSTBACK (CSAT Star Rating) ──────────────────
                else if (event.type === "postback") {
                    const data = event.postback?.data || "";
                    // Format: csat:<bookingId>:<rating>
                    if (data.startsWith("csat:")) {
                        const parts = data.split(":");
                        const bookingId = parts[1];
                        const rating = parseInt(parts[2], 10);
                        if (bookingId && rating >= 1 && rating <= 5) {
                            try {
                                await (prisma as any).csatSurvey.update({
                                    where: { bookingId },
                                    data: {
                                        rating,
                                        respondedAt: new Date(),
                                        status: "responded",
                                    },
                                });
                                // Send thank-you reply
                                const stars = "⭐".repeat(rating);
                                const thankMsg = `${stars} ขอบคุณสำหรับคะแนน ${rating}/5 ดาวครับ!\n\nความคิดเห็นของคุณมีคุณค่ามากสำหรับ สพร.24 ยะลา เราจะนำไปปรับปรุงการบริการให้ดีขึ้นครับ 🙏`;
                                if (accessToken && event.replyToken) {
                                    await sendLineReply(event.replyToken, thankMsg, accessToken);
                                }
                            } catch (e) {
                                console.error("[CSAT Postback] Error saving rating:", e);
                            }
                        }
                    }
                }

                // ─── 4. EVENT: MESSAGE (Text) ────────────────────────────────
                else if (event.type === "message" && event.message?.type === "text") {
                    const text = event.message.text.trim();
                    const normalizedPhone = text.replace(/[\s-]/g, "");
                    const replyToken = event.replyToken;
                    const phoneRegex = /^0\d{9}$/;

                    // 🔹 DART 1 & 2: Check if text is a 10-digit phone number (Account Binding)
                    if (phoneRegex.test(normalizedPhone)) {
                        const user = await prisma.user.findUnique({
                            where: { phoneNumber: normalizedPhone }
                        });

                        let replyText = "";

                        if (user) {
                            if (user.lineUserId && user.lineUserId !== lineUserId) {
                                replyText = "⚠️ เบอร์โทรศัพท์นี้เชื่อมต่อกับบัญชี LINE อื่นอยู่แล้ว หากต้องการเปลี่ยนบัญชี กรุณากด 'ยกเลิกการเชื่อมต่อ LINE' ในหน้าโปรไฟล์บนเว็บไซต์ก่อนครับ";
                            } else {
                                // Clear lineUserId from any previous account using this LINE user to prevent unique constraint failure
                                await prisma.user.updateMany({
                                    where: { lineUserId, id: { not: user.id } },
                                    data: { lineUserId: null }
                                });

                                // Bind account
                                await prisma.user.update({
                                    where: { id: user.id },
                                    data: { lineUserId }
                                });

                                // Upsert Session
                                const session = await prisma.lineChatSession.upsert({
                                    where: { lineUserId },
                                    update: {
                                        userName: user.fullName || "ผู้ใช้งาน",
                                        userPhone: user.phoneNumber,
                                        lastMessage: `ผูกบัญชีสำเร็จ (${normalizedPhone})`,
                                        lastMessageAt: new Date(),
                                        status: "active"
                                    },
                                    create: {
                                        lineUserId,
                                        userName: user.fullName || "ผู้ใช้งาน",
                                        userPhone: user.phoneNumber,
                                        lastMessage: `ผูกบัญชีสำเร็จ (${normalizedPhone})`,
                                        status: "active"
                                    }
                                });

                                // Save system message log
                                await prisma.lineChatMessage.create({
                                    data: {
                                        sessionId: session.id,
                                        sender: "user",
                                        senderName: user.fullName || "ผู้ใช้งาน",
                                        message: `ผูกบัญชีด้วยเบอร์โทรศัพท์: ${normalizedPhone}`,
                                        read: true
                                    }
                                });

                                replyText = "✅ เชื่อมต่อสำเร็จแล้ว! ระบบจะแจ้งเตือนผ่านช่องทางนี้";
                            }
                        } else {
                            replyText = "❌ ไม่พบเบอร์ในระบบ กรุณาตรวจสอบเบอร์โทร หรือไปลงทะเบียนที่เว็บไซต์";
                        }

                        if (accessToken && replyToken) {
                            await sendLineReply(replyToken, replyText, accessToken);
                        }
                    }

                    // 🔹 DART 3: Normal Chat Message (Forward to Admin Live Chat)
                    else {
                        // Find user bound to this lineUserId
                        const boundUser = await prisma.user.findUnique({
                            where: { lineUserId }
                        });

                        const senderName = boundUser?.fullName || "สมาชิก LINE";
                        const userPhone = boundUser?.phoneNumber || null;

                        // Upsert Chat Session (Increment unreadCount for Admin)
                        const session = await prisma.lineChatSession.upsert({
                            where: { lineUserId },
                            update: {
                                userName: senderName,
                                userPhone: userPhone || undefined,
                                lastMessage: text,
                                lastMessageAt: new Date(),
                                unreadCount: { increment: 1 },
                                status: "active"
                            },
                            create: {
                                lineUserId,
                                userName: senderName,
                                userPhone,
                                lastMessage: text,
                                lastMessageAt: new Date(),
                                unreadCount: 1,
                                status: "active"
                            }
                        });

                        // Create Chat Message
                        await prisma.lineChatMessage.create({
                            data: {
                                sessionId: session.id,
                                sender: "user",
                                senderName,
                                message: text,
                                read: false
                            }
                        });

                        // Auto-reply linking guide only if user has not linked their account yet
                        if (!boundUser && autoReply.fallbackMessage && accessToken && replyToken) {
                            await sendLineReply(replyToken, autoReply.fallbackMessage, accessToken);
                        }
                    }
                }
            }
        }

        return NextResponse.json({ success: true });
    } catch (error: any) {
        console.error("LINE Webhook Error:", error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

// Helper to send reply message back to LINE
async function sendLineReply(replyToken: string, text: string, accessToken: string) {
    const url = "https://api.line.me/v2/bot/message/reply";
    const body = {
        replyToken: replyToken,
        messages: [{ type: "text", text: text }]
    };

    const res = await fetch(url, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${accessToken}`
        },
        body: JSON.stringify(body)
    });

    if (!res.ok) {
        console.error("Failed to send LINE reply:", await res.text());
    }
}
