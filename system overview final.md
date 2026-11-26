# System Overview (Final) — DSD Yala Skill & Training Queue System

> **ชื่อโปรเจกต์:** `cli-g-web` (ระบบรับสมัครและจองคิวพัฒนาฝีมือแรงงานออนไลน์ สถาบันพัฒนาฝีมือแรงงาน 24 ยะลา)  
> **ตำแหน่งโปรเจกต์ปัจจุบัน:** `D:\DSD SKILL QUEUE`  
> **Repository:** `github.com/dsd24yala95-queue/DSD-YALA-SKILL-TRAINING-QUEUE-SYSTEM` (`main`)  
> **อัปเดตล่าสุด:** 26 พฤศจิกายน 2026 (Commit `1c2ed08`)

---

## 1. ภาพรวมและวัตถุประสงค์ของระบบ

ระบบเว็บแอปพลิเคชันแบบ Full-Stack + PWA สำหรับ **สถาบันพัฒนาฝีมือแรงงาน 24 ยะลา (สพร. 24 ยะลา)** เพื่อบริหารจัดการกระบวนการให้บริการประชาชนแบบครบวงจร ตั้งแต่การลงทะเบียนประวัติมาตรฐานกรมพัฒนาฝีมือแรงงาน (50 ฟิลด์), การจองคิวฝึกอบรมและทดสอบมาตรฐานฝีมือแรงงาน, การเรียกคิวแบบเรียลไทม์พร้อมเสียงประกาศภาษาไทย, การแจ้งเตือนและแชท 1-on-1 ผ่าน LINE Official Account, การเก็บแบบประเมินความพึงพอใจหลังรับบริการ (CSAT), ไปจนถึงการวิเคราะห์ข้อมูลและส่งออกไฟล์มาตรฐาน DSD (JSON 50 ฟิลด์ / CSV / Excel)

---

## 2. Tech Stack

| เลเยอร์ | เทคโนโลยีที่ใช้ | เวอร์ชัน / รายละเอียด |
| :--- | :--- | :--- |
| **Framework** | Next.js (App Router, Standalone Build) | `16.2.10` |
| **UI Library** | React / React DOM | `19.2.4` |
| **Language** | TypeScript | `5.x` |
| **Styling & UI** | Tailwind CSS v4 + DaisyUI v5 + Framer Motion + React Icons + Sonner | Tailwind `4`, DaisyUI `5.6.13` |
| **Authentication** | NextAuth.js + `bcryptjs` | `4.24.14` (RBAC + Credentials + ThaID-ready) |
| **ORM & Database** | Prisma ORM + PostgreSQL (Supabase Pooler) | Prisma `5.22.0` |
| **File Storage** | Supabase Storage (`@supabase/supabase-js`) | `2.109.0` (Profile Avatars CDN) |
| **Messaging** | LINE Messaging API (Webhook, Flex Cards, Push, 1-on-1 Chat) | Official REST API |
| **Data Export** | SheetJS (`xlsx`) + Custom DSD 50-Field `jsonEngine.ts` | JSON / CSV / XLSX |
| **Deployment** | Docker (Multi-stage `node:20-alpine`) / Render.com / Vercel Cron | `PORT=3000` |

---

## 3. สถาปัตยกรรมระบบ (System Architecture)

```mermaid
flowchart TD
    subgraph Client ["Client Layer"]
        Web["Web Browser / Responsive UI"]
        PWA["PWA (Offline + Installable)"]
        LINE["LINE Official Account (Flex Cards & Chat)"]
    end

    subgraph App ["Next.js 16 Full-Stack Engine"]
        PublicUI["Public & Member Pages"]
        AdminUI["Admin Console (RBAC)"]
        APIRoutes["API Routes (/api/*)"]
        Services["Core Services Layer\n(jsonEngine, csat-service, line-service, db-service, auth-guard)"]
    end

    subgraph External ["Data & External Services"]
        Prisma["Prisma ORM"]
        SupabaseDB[("Supabase PostgreSQL")]
        SupabaseStorage["Supabase Storage (Avatars)"]
        LINEAPI["LINE Messaging API"]
    end

    Web <--> PublicUI
    Web <--> AdminUI
    PWA <--> PublicUI
    LINE <--> LINEAPI

    PublicUI <--> APIRoutes
    AdminUI <--> APIRoutes
    APIRoutes <--> Services
    Services <--> Prisma
    Prisma <--> SupabaseDB
    Services <--> SupabaseStorage
    Services <--> LINEAPI
```

---

## 4. โครงสร้างฐานข้อมูล (Prisma Schema — 9 Models)

อ้างอิงจาก `prisma/schema.prisma` (PostgreSQL):

| Model | หน้าที่หลัก | ความสัมพันธ์ / ฟิลด์สำคัญ |
| :--- | :--- | :--- |
| **`User`** | บัญชีผู้ใช้ทั้งประชาชนและเจ้าหน้าที่ | `id`, `email`, `phoneNumber`, `idCard` (unique), `memberId` (`MBR-*`), `lineUserId`, `role` (`member`, `admin`, `officer_training`, `officer_test`, `officer_registrar`), `profileJson` (ข้อมูล 50 ฟิลด์), `profileImage`, `mustChangePassword` |
| **`MasterCourse`** | หลักสูตรฝึกอบรมฝีมือแรงงาน | `courseName`, `durationDays`, `maxSeats`, `currentQueue`, `LocationName`, `LocationGPS`, `Date`, `DateEnd`, `status` |
| **`MasterBranch`** | สาขาทดสอบมาตรฐานฝีมือแรงงาน | `branchName`, `levels`, `maxQueue`, `LocationName`, `LocationGPS`, `Date`, `DateEnd`, `status` |
| **`QueueBooking`** | รายการจองคิวของสมาชิก | `userId`, `bookingType` (`test` / `training`), `itemId`, `itemName`, `queueNumber`, `status` (`pending`, `approved`, `completed`, `cancelled`), `appointedDate`, `isAcknowledged` |
| **`Notification`** | การแจ้งเตือนในระบบ (In-app) | `userId`, `title`, `message`, `type` (`general`, `appointment`, `queue_call`, `result`), `metadata` (JSON), `read` |
| **`SystemSetting`** | ค่าตั้งค่าระบบแบบ Key-Value | `key` (unique), `value` |
| **`LineChatSession`** | ห้องสนทนา LINE OA รายบุคคล | `lineUserId` (unique), `userName`, `userPhone`, `lastMessage`, `unreadCount`, `status` (`active`, `archived`, `unfollowed`) |
| **`LineChatMessage`** | ข้อความแชทในห้อง LINE OA | `sessionId`, `sender` (`user` / `admin`), `message`, `messageType` (`text`, `image`, `sticker`, `file`), `read` |
| **`CsatSurvey`** | แบบประเมินความพึงพอใจหลังรับบริการ | `bookingId` (unique), `userId`, `lineUserId`, `bookingType`, `itemName`, `rating` (1-5), `comment`, `status` (`sent`, `responded`, `expired`) |

---

## 5. โมดูลการทำงานหลัก (Core Features)

### 5.1 ฝั่งประชาชน / สมาชิก (Public & Member Portal)
* **หน้าแรกและข้อมูลบริการ:** `/` (Hero, Service Cards, Live Stats), `/training`, `/testing`, `/news`, `/contact`
* **การสมัครสมาชิกและเข้าสู่ระบบ:** `/register`, `/register/complete-profile`, `/login`
  * รองรับการกรอกข้อมูลมาตรฐาน DSD ครบ 50 ฟิลด์ เก็บใน `User.profileJson`
  * มีโครงสร้างรองรับการเข้าสู่ระบบผ่าน **ThaID** (`idCard` + `ImmigrationCheckpointGuard`) — *ปัจจุบันถูกปิดแสดงผลชั่วคราว*
* **การจองคิว (`/booking`):**
  * จองคิวฝึกอบรม (`training`) และทดสอบมาตรฐาน (`test`) ผ่าน Atomic Transaction ป้องกันการจองซ้ำและคิวชน
  * ส่งบัตรคิวดิจิทัล (E-Ticket) และแจ้งเตือนผ่าน LINE OA
* **โปรไฟล์และการแจ้งเตือน:** `/profile`, `/profile/edit` (อัปโหลดรูปโปรไฟล์ไป Supabase Storage), `/notifications` พร้อม `QueueAlertModal` แจ้งเตือนเมื่อถูกเรียกคิว
* **PWA & Offline Support:** `/offline`, `PwaRegistrar`, `PwaInstallPrompt`, `IosPwaGuideModal`, `OfflineDetector`

### 5.2 ฝั่งเจ้าหน้าที่ / ผู้ดูแลระบบ (Admin Console — `/admin/*`)
รองรับการแบ่งสิทธิ์ (RBAC) ผ่าน `src/lib/auth-guard.ts` (`admin`, `officer_training`, `officer_test`, `officer_registrar`):
* **ภาพรวมและจัดการคิว:** `/admin`, `/admin/queue`, `/admin/walkin` (ลงทะเบียนหน้าเคาน์เตอร์ + Check-in), `/admin/training`, `/admin/testing`
  * เรียกคิวพร้อมเสียงประกาศภาษาไทย (`/api/tts`) และส่ง Flex Message แจ้งเตือนเข้า LINE
* **จัดการข้อมูลหลักและบุคลากร:** `/admin/master` (จัดการหลักสูตร/สาขาพร้อมปักหมุดพิกัด GPS ด้วย `MapLocationPickerModal`), `/admin/members` (แก้ไขข้อมูลสมาชิกครบ 50 ฟิลด์), `/admin/officers`, `/admin/news`
* **DSD JSON Export Hub (`/admin/export-json`):**
  * ศูนย์ส่งออกข้อมูล JSON มาตรฐาน DSD 50 ฟิลด์ แยกเมนูย่อยเป็นสาย **ฝึกอบรม (Training)** และ **ทดสอบมาตรฐาน (Testing)**
  * มีระบบแปลงชนิดข้อมูล (Type Coercion) และดึงข้อมูลที่ขาดจากตาราง `User` มาเติมให้สมบูรณ์ใน `src/lib/jsonEngine.ts`
* **LINE OA & Live Chat Console (`/admin/line-chat`, `/admin/line-oa`):**
  * ผูกบัญชี LINE กับสมาชิกอัตโนมัติผ่าน Webhook
  * แชทตอบโต้ 1-on-1 กับประชาชนจากหน้า Admin พร้อมระบบแปล Error จาก LINE API เป็นภาษาไทย (เช่น กรณีผู้ใช้บล็อกบอท)
* **CSAT & Executive Analytics (`/admin/analytics`, `/admin/report`):**
  * ส่งแบบประเมินความพึงพอใจ 1-5 ดาวผ่าน LINE OA อัตโนมัติหลังจบการให้บริการ (`src/lib/services/csat-service.ts`)
  * แดชบอร์ดสถิติผู้บริหาร (Analytics) และรายงานพร้อมส่งออก CSV/Excel (`/api/admin/export-csv`)

---

## 6. โครงสร้างโฟลเดอร์สำคัญ (`src/`)

```text
src/
├── app/
│   ├── (public pages)     # page.tsx, booking, training, testing, news, contact,
│   │                      # login, register, profile, notifications, offline
│   ├── admin/             # layout, page, queue, walkin, training, testing, master,
│   │                      # members, officers, news, analytics, report,
│   │                      # export-json, line-chat, line-oa
│   └── api/
│       ├── admin/         # analytics, checkin, export-csv, export-json, line-chat,
│       │                  # line-oa, officers, queues (appoint/call), settings, stats, walkin
│       ├── auth/          # [...nextauth], register, change-password
│       ├── bookings/      # จองและจัดการคิว
│       ├── cron/          # keep-alive, reminders
│       ├── csat/          # จัดการแบบประเมินความพึงพอใจ
│       ├── line/webhook/  # LINE Webhook endpoint
│       ├── webhook/line/  # LINE Webhook endpoint (เส้นทางสำรอง/เดิม)
│       ├── master/        # courses, branches
│       ├── notifications/ # รายการแจ้งเตือน & active-call
│       ├── queues/stats/  # สถิติคิวแบบเรียลไทม์
│       ├── users/         # profile, avatar, complete-profile, line-status
│       └── ping, tts, notify, news, system/stats
├── components/            # UI Components กลาง (Navbar, Footer, Hero, AdminSidebar,
│   └── admin/             # Modals, PWA, AIAssistant, LineConnectModal, ฯลฯ)
└── lib/
    ├── auth-guard.ts      # ตรวจสอบสิทธิ์ตาม Role
    ├── auth-options.ts    # NextAuth configuration
    ├── jsonEngine.ts      # DSD 50-field schema, coercion & enrichment
    ├── prisma.ts          # Prisma Client singleton
    ├── supabase.ts        # Supabase client (Storage)
    ├── addressDb.ts       # ฐานข้อมูลที่อยู่ไทย
    ├── dateFormatter.ts   # จัดรูปแบบวันที่ภาษาไทย
    └── services/
        ├── csat-service.ts  # ตรรกะส่ง/บันทึกแบบประเมิน CSAT
        ├── db-service.ts    # Helper จัดการฐานข้อมูล
        └── line-service.ts  # ส่ง LINE Flex Messages & Push API
```

---

## 7. Environment Variables ที่จำเป็น (`.env`)

> *ระบุเฉพาะชื่อตัวแปร ไม่เปิดเผยค่าความลับ*

* `DATABASE_URL` — PostgreSQL Connection String (Supabase Pooler)
* `NEXTAUTH_URL` — URL หลักของแอปพลิเคชัน
* `NEXTAUTH_SECRET` — Secret key สำหรับเข้ารหัส Session ของ NextAuth
* `LINE_CHANNEL_ACCESS_TOKEN` — Token สำหรับส่งข้อความผ่าน LINE Messaging API
* `LINE_CHANNEL_SECRET` — Secret สำหรับตรวจสอบลายเซ็น LINE Webhook
* `NEXT_PUBLIC_SUPABASE_URL` — URL โปรเจกต์ Supabase
* `NEXT_PUBLIC_SUPABASE_ANON_KEY` — Public Anon Key ของ Supabase
* `SUPABASE_SERVICE_ROLE_KEY` — Service Role Key สำหรับจัดการ Storage ฝั่ง Server
