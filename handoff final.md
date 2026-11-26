# Handoff Document (Final) — DSD Yala Skill & Training Queue System

> **วันที่ส่งมอบ:** 26 พฤศจิกายน 2026  
> **โฟลเดอร์ทำงานใหม่:** `D:\DSD SKILL QUEUE` (คัดลอกจาก `d:\G_WebApps\cli-g-web`)  
> **Branch / Latest Commit:** `main` @ `1c2ed08` *(ซิงก์ตรงกับ `origin/main`)*

---

## 1. สถานะล่าสุดของระบบ (Current Health Snapshot)

| รายการตรวจสอบ | สถานะ | รายละเอียด |
| :--- | :---: | :--- |
| **Source Code & Git History** | พร้อมใช้งาน | คัดลอกครบ 1,444 ไฟล์ รวม `.git`, `.env`, `.env.local`, `.env.example` |
| **Dependencies (`npm install`)** | ผ่าน | ติดตั้ง 415 packages และรัน `prisma generate` สำเร็จแล้ว |
| **TypeScript (`npx tsc --noEmit`)** | ผ่าน | 0 Errors |
| **Prisma Schema (`npx prisma validate`)** | ผ่าน | Schema ถูกต้อง (9 Models, PostgreSQL) |
| **Database Connection (`Supabase`)** | **ต้องแก้ไข** | เกิด `Error: P1001` ไม่สามารถเชื่อมต่อ `aws-0-ap-southeast-1.pooler.supabase.com:5432` ได้ |
| **Dev Server** | ยังไม่เปิด | รัน `npm run dev` ได้ทันทีเมื่อพร้อม |

---

## 2. งานที่พัฒนาเสร็จสมบูรณ์ล่าสุด (Recent Milestones)

อ้างอิงจากประวัติ Commit ล่าสุดบน `main`:
1. **DSD JSON Export Hub (`1c2ed08`, `fe2c4b1`, `84eac19`):**
   * สร้างหน้า `/admin/export-json` พร้อมเมนูย่อยแบบพับเก็บได้ใน Sidebar แยกสาย **ฝึกอบรม (Training)** และ **ทดสอบมาตรฐาน (Testing)**
   * ปรับ `src/lib/jsonEngine.ts` ให้แปลงชนิดข้อมูล (Type Coercion) ตามสคีมา 50 ฟิลด์อย่างเคร่งครัด และเติมข้อมูลสมาชิกที่ขาดจากตาราง `User` อัตโนมัติ
2. **CSAT Post-Service Survey (`ba93cdb`):**
   * เพิ่มตาราง `CsatSurvey`, Service `src/lib/services/csat-service.ts`, API `/api/csat` สำหรับส่งแบบประเมินความพึงพอใจผ่าน LINE OA และแสดงผลบนแดชบอร์ดแอดมิน
3. **LINE OA 1-on-1 Live Chat & Analytics (`56c1f8f`, `82e68a9`, `52b83eb`):**
   * ระบบแชท 1-on-1 ฝั่งแอดมิน (`/admin/line-chat`) พร้อม auto-sync ผู้ใช้ที่ผูก LINE และแปล Error จาก LINE API เป็นภาษาไทยเมื่อผู้ใช้บล็อกบอท
   * หน้า Executive Analytics Dashboard (`/admin/analytics`)
4. **Render 24/7 Keep-Alive (`053db43`):**
   * เพิ่ม Endpoint `/api/ping` และ `/api/cron/keep-alive` เพื่อป้องกันฟรีเซิร์ฟเวอร์หลับ (Cold Start)
5. **Session Expiry Handling (`b686acd`):**
   * ปรับ `ApplicantListModal` ให้จัดการกรณี Session หมดอายุได้อย่างนุ่มนวล

---

## 3. สิ่งที่ต้องตรวจสอบ / แก้ไขทันที (Priority Action Items)

### P0 — แก้ไขการเชื่อมต่อฐานข้อมูล Supabase (`Error: P1001`)
* **อาการ:** `npx prisma migrate status` แจ้ง `Can't reach database server at aws-0-ap-southeast-1.pooler.supabase.com:5432`
* **แนวทางตรวจสอบ:**
  1. เข้า **Supabase Dashboard** ตรวจสอบว่าโปรเจกต์ถูก **Paused** หรือไม่ (แผน Free Tier จะหยุดทำงานอัตโนมัติหากไม่มีการใช้งานต่อเนื่อง 7 วัน) — หาก Paused ให้กด **Restore Project**
  2. ตรวจสอบว่าเครือข่าย/Firewall เครื่องที่ใช้งานไม่ได้บล็อกพอร์ต `5432` (หรือทดสอบสลับไปใช้ Transaction Pooler พอร์ต `6543` หากจำเป็น)
  3. ตรวจสอบค่า `DATABASE_URL` ใน `.env` ว่าตรงกับ Connection String ปัจจุบันใน Supabase หรือไม่
  4. ทดสอบซ้ำด้วยคำสั่ง `npx prisma migrate status`

### P1 — ความปลอดภัย (Security Hygiene)
* **Git Remote มี Personal Access Token (PAT) ฝังอยู่:** ไฟล์ `.git/config` มี GitHub PAT อยู่ใน URL ของ `origin` — **แนะนำให้เปลี่ยนไปใช้ Git Credential Manager หรือ SSH และ Revoke/Rotate Token เดิม** เพื่อความปลอดภัย
* **สคริปต์จัดการข้อมูลที่ Root โฟลเดอร์:** มีไฟล์ utility ที่ถูก track อยู่ใน repo เช่น `wipe.js`, `wipe.py`, `seed_admin.js`, `add_super_admin.js`, `import_from_excel.js` — **ระวังห้ามรัน `wipe.js` / `wipe.py` กับฐานข้อมูล Production** และพิจารณาจัดเก็บหรือย้ายเข้าโฟลเดอร์ `scripts/` ในอนาคต

### P2 — ฟีเจอร์ที่พักไว้ชั่วคราว (Paused Features)
* **ThaID Login & Immigration Checkpoint Guard (`fd2c8f3`):**
  * โครงสร้างฐานข้อมูล (`User.idCard`, nullable `phoneNumber`) และหน้า `/register/complete-profile` ถูกสร้างไว้เรียบร้อยแล้ว
  * ปัจจุบันซ่อนปุ่ม Login with ThaID และหยุดการทำงานของ `ImmigrationCheckpointGuard` ชั่วคราว สามารถเปิดใช้งานคืนได้ทันทีเมื่อพร้อมเชื่อมต่อ ThaID Production

### P3 — จุดที่ควรทำความสะอาดเพิ่มเติม (Housekeeping)
* **`package-lock.json`:** มีสถานะ `M` เล็กน้อยจากการรัน `npm install` ตอนตั้งค่าโฟลเดอร์ใหม่ สามารถรัน `git checkout -- package-lock.json` เพื่อคืนค่าเดิมได้หากไม่ต้องการ commit
* **LINE Webhook Duplicate Paths:** มีทั้ง `src/app/api/line/webhook/route.ts` และ `src/app/api/webhook/line/route.ts` — ก่อนลบหรือรวมเส้นทางใดเส้นทางหนึ่ง ให้ตรวจสอบ URL ที่ตั้งค่าไว้จริงใน **LINE Developers Console** ก่อนเสมอ

---

## 4. คู่มือเริ่มต้นพัฒนาต่อ (Quick Start)

เปิด Terminal ที่ `D:\DSD SKILL QUEUE`:

```powershell
# 1. รันเซิร์ฟเวอร์พัฒนา (http://localhost:3000)
npm run dev

# 2. ตรวจสอบ TypeScript
npx tsc --noEmit

# 3. ตรวจสอบ Prisma Schema และสถานะฐานข้อมูล
npx prisma validate
npx prisma migrate status

# 4. เปิด Prisma Studio เพื่อดู/แก้ไขข้อมูลใน DB
npx prisma studio

# 5. ทดสอบ Production Build
npm run build
```

---

## 5. การ Deploy & Cron Jobs

* **Docker / Render.com:** ใช้ `Dockerfile` แบบ Multi-stage Build (`node:20-alpine` + `openssl` + `libc6-compat`, รันผ่าน Next.js Standalone `node server.js` ที่พอร์ต `3000`)
  * หมายเหตุ: `prisma/schema.prisma` กำหนด `binaryTargets = ["native", "linux-musl-openssl-3.0.x"]` ไว้แล้วเพื่อให้รันได้ทั้ง Windows Local และ Alpine Linux Container
* **Scheduled Jobs:**
  * `vercel.json` กำหนด Cron ยิง `/api/cron/reminders` ทุกวันเวลา `01:00 UTC` (`08:00` น. เวลาไทย) สำหรับแจ้งเตือนนัดหมาย
  * `/api/ping` และ `/api/cron/keep-alive` ใช้สำหรับตั้ง External Uptime Monitor (เช่น UptimeRobot / Cron-job.org) ยิงทุก 10–14 นาทีเพื่อไม่ให้ Render Sleep

---

## 6. ข้อควรระวังทางเทคนิค (Developer Notes)

1. **Next.js 16 Breaking Changes:** อ้างอิง `AGENTS.md` — โปรเจกต์ใช้ Next.js `16.2.10` + React `19.2.4` APIs บางอย่าง (เช่น `params` / `searchParams` เป็น Promise) แตกต่างจาก Next.js 14 ควรตรวจสอบ docs ใน `node_modules/next/dist/docs/` ก่อนแก้ Route Handlers หรือ Server Components
2. **DSD 50-Field Schema Contract:** ห้ามเปลี่ยนชื่อ key หรือ type ใน `src/lib/jsonEngine.ts` โดยไม่ตรวจสอบผลกระทบต่อระบบนำเข้าของกรมพัฒนาฝีมือแรงงาน (DSD) และหน้า `/admin/export-json`
3. **LINE API Quota & Block Handling:** การส่งข้อความ Push (E-Ticket, Queue Call, CSAT) ใช้โควต้า LINE Messaging API และอาจล้มเหลวหากผู้ใช้บล็อกบอท ควรใช้ฟังก์ชันใน `src/lib/services/line-service.ts` ซึ่งมี error handling รองรับไว้แล้ว
