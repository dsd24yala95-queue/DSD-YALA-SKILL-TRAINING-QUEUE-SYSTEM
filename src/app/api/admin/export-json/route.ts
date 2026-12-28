import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { parseProfileJson } from "@/lib/jsonEngine";

/**
 * GET /api/admin/export-json?courseId=xxx&courseName=yyy
 *
 * Exports all members enrolled in a given course/training queue
 * as a DSD-standard 50-field JSON array — identical to the reference format
 * (e.g., จักรยานยนต์ไฟฟ้า_รุ่นที่_1.json).
 *
 * Rules applied:
 *  1. Passes each member's profileJson through parseProfileJson() to ensure
 *     all 50 DSD standard fields exist with correct default values.
 *  2. Strips the "data:image/...;base64," prefix from profileImage so only
 *     the raw Base64 string remains.
 *  3. Removes non-DSD internal fields (password, id, role, memberId, etc.)
 *     before writing the output.
 */

// Ordered list of the 50 DSD-standard fields (exact 50 fields matching official reference)
const DSD_FIELD_ORDER = [
    "register_type",
    "reg_title",
    "reg_firstname",
    "reg_lastname",
    "reg_firstnameEng",
    "reg_lastnameEng",
    "reg_citizenid",
    "reg_birth",
    "reg_telephone",
    "reg_email",
    "reg_address_no",
    "reg_address_moo",
    "reg_address_street",
    "reg_address_soi",
    "reg_address_province",
    "reg_address_district",
    "reg_address_subdistrict",
    "reg_education",
    "reg_education_section",
    "reg_body_state",
    "reg_body_state_detail",
    "work_state",
    "work_section",
    "work_section_detail",
    "work_salary",
    "work_occupation",
    "work_position",
    "work_experience",
    "work_place",
    "work_province",
    "work_telephone",
    "work_fax",
    "work_group",
    "unwork_type",
    "unwork_other",
    "info_type",
    "info_agree",
    "info_findjob",
    "info_findjob_detail",
    "info_findjob_detail_industry",
    "sign_img",
    "regist_date",
    "official",
    "gender",
    "nationality",
    "postcode",
    "info_findjob_country",
    "industry_desc",
    "profileImage",
    "info_findjob_detail_industry_desc",
] as const;

import { checkStaffAuth } from "@/lib/auth-guard";
import {
    PROVINCE_CODE_TO_NAME,
    resolveProvinceCode,
    resolveDopaAddressCodes,
} from "@/lib/dopaAddressCodes";

function formatIsoDateTimeParts(y: number, m: number, d: number, hh = 0, mm = 0, ss = 0, fallback = "0001-01-01T00:00:00"): string {
    if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return fallback;
    // Convert Buddhist Era (พ.ศ.) to Christian Era (ค.ศ.) if year >= 2400 and <= 2700
    let year = y;
    if (year >= 2400 && year <= 2700) {
        year -= 543;
    }
    // C# System.DateTime strictly accepts years 0001..9999
    if (year < 1 || year > 9999 || m < 1 || m > 12 || d < 1 || d > 31) return fallback;
    const check = new Date(Date.UTC(year, m - 1, d, hh, mm, ss));
    if (isNaN(check.getTime()) || check.getUTCFullYear() !== year || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) {
        return fallback;
    }
    const pad = (n: number, len = 2) => String(n).padStart(len, "0");
    return `${pad(year, 4)}-${pad(m)}-${pad(d)}T${pad(hh)}:${pad(mm)}:${pad(ss)}`;
}

function toValidIsoDateTime(val: unknown, fallback = "0001-01-01T00:00:00"): string {
    if (val === null || val === undefined) return fallback;
    if (val instanceof Date) {
        if (isNaN(val.getTime())) return fallback;
        return formatIsoDateTimeParts(
            val.getUTCFullYear(),
            val.getUTCMonth() + 1,
            val.getUTCDate(),
            val.getUTCHours(),
            val.getUTCMinutes(),
            val.getUTCSeconds(),
            fallback
        );
    }

    const raw = String(val).trim();
    if (!raw) return fallback;

    // 1. Handle Excel serial date numbers (e.g. "35972" -> 1998-06-26T00:00:00)
    if (/^\d{4,5}(\.\d+)?$/.test(raw)) {
        const serial = Number(raw);
        if (serial >= 1 && serial <= 80000) {
            const ms = Math.round((serial - 25569) * 86400 * 1000);
            const dt = new Date(ms);
            if (!isNaN(dt.getTime())) {
                return formatIsoDateTimeParts(
                    dt.getUTCFullYear(),
                    dt.getUTCMonth() + 1,
                    dt.getUTCDate(),
                    0,
                    0,
                    0,
                    fallback
                );
            }
        }
        return fallback;
    }

    // 2. Handle YYYY-MM-DD or YYYY-MM-DDTHH:mm:ss (preserve exact calendar date without UTC shift)
    const isoMatch = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
    if (isoMatch) {
        return formatIsoDateTimeParts(
            Number(isoMatch[1]),
            Number(isoMatch[2]),
            Number(isoMatch[3]),
            isoMatch[4] ? Number(isoMatch[4]) : 0,
            isoMatch[5] ? Number(isoMatch[5]) : 0,
            isoMatch[6] ? Number(isoMatch[6]) : 0,
            fallback
        );
    }

    // 3. Handle DD/MM/YYYY or DD-MM-YYYY (Thai standard date format, supports both ค.ศ. and พ.ศ.)
    const dmyMatch = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (dmyMatch) {
        return formatIsoDateTimeParts(
            Number(dmyMatch[3]),
            Number(dmyMatch[2]),
            Number(dmyMatch[1]),
            0,
            0,
            0,
            fallback
        );
    }

    // 4. Fallback generic JS Date parser with strict C# year bounds (0001..9999)
    const parsed = new Date(raw);
    if (isNaN(parsed.getTime())) return fallback;
    return formatIsoDateTimeParts(
        parsed.getUTCFullYear(),
        parsed.getUTCMonth() + 1,
        parsed.getUTCDate(),
        parsed.getUTCHours(),
        parsed.getUTCMinutes(),
        parsed.getUTCSeconds(),
        fallback
    );
}

function mapProvinceText(codeOrName: string | undefined | null): string {
    const val = (codeOrName || "").trim();
    if (!val) return "";
    return PROVINCE_CODE_TO_NAME[val] || val;
}

export async function GET(req: Request) {
    try {
        const { errorResponse } = await checkStaffAuth();
        if (errorResponse) return errorResponse;

        const { searchParams } = new URL(req.url);
        const courseId = searchParams.get("courseId");
        const courseName = searchParams.get("courseName");
        const userIdsParam = searchParams.get("userIds");
        const selectedUserIds = userIdsParam
            ? new Set(userIdsParam.split(",").map((s) => s.trim()).filter(Boolean))
            : null;
        const mode = searchParams.get("mode") || "training"; // "training" | "test" | "all"
        const format = searchParams.get("format"); // "json" | "csv"
        const schema = searchParams.get("schema") || "jsonobj"; // "jsonobj" | "courseobj" | "datacenter"
        const unitCode = searchParams.get("unitCode") || "950000000000000";
        const unitText = searchParams.get("unitText") || "สถาบันพัฒนาฝีมือแรงงาน 24 ยะลา";
        const trainingCode = searchParams.get("trainingCode") || (mode === "test" ? "01" : "02");

        // ─── Schema: courseobj (matching C# registerDsd.courseobj) ───────────────
        if (schema === "courseobj") {
            let courseOutput: any = null;

            if (mode === "test") {
                const branch = courseId
                    ? await prisma.masterBranch.findUnique({ where: { id: courseId } })
                    : await prisma.masterBranch.findFirst({ orderBy: { createdAt: "desc" } });
                if (branch) {
                    courseOutput = {
                        department: unitText,
                        regist_training: "0",
                        regist_testing: "1",
                        regist_training_title: "",
                        regist_testing_title: branch.branchName,
                        regist_training_hours: "",
                        regist_testing_level: branch.levels || "1",
                        fromDate: toValidIsoDateTime(branch.Date, new Date().toISOString().slice(0, 19)),
                        toDate: toValidIsoDateTime(branch.DateEnd || branch.Date, new Date().toISOString().slice(0, 19)),
                        coursename: branch.branchName,
                        generation: "1",
                        coursetype: "ทดสอบมาตรฐาน",
                        courseupload: false,
                    };
                }
            } else {
                const course = courseId
                    ? await prisma.masterCourse.findUnique({ where: { id: courseId } })
                    : await prisma.masterCourse.findFirst({ orderBy: { createdAt: "desc" } });
                if (course) {
                    courseOutput = {
                        department: unitText,
                        regist_training: "1",
                        regist_testing: "0",
                        regist_training_title: course.courseName,
                        regist_testing_title: "",
                        regist_training_hours: String((course.durationDays || 1) * 6),
                        regist_testing_level: "",
                        fromDate: toValidIsoDateTime(course.Date, new Date().toISOString().slice(0, 19)),
                        toDate: toValidIsoDateTime(course.DateEnd || course.Date, new Date().toISOString().slice(0, 19)),
                        coursename: course.courseName,
                        generation: "1",
                        coursetype: "ฝึกอบรม",
                        courseupload: false,
                    };
                }
            }

            if (!courseOutput) {
                return NextResponse.json({ error: "ไม่พบข้อมูลหลักสูตรหรือสาขา" }, { status: 404 });
            }

            const safeCourseName = (courseName || courseOutput.coursename || "DSD_Course")
                .replace(/[^ก-๙a-zA-Z0-9_ ]/g, "")
                .trim()
                .replace(/ /g, "_");
            const filename = `${safeCourseName}_courseobj.json`;

            return new NextResponse(JSON.stringify(courseOutput, null, 0), {
                status: 200,
                headers: {
                    "Content-Type": "application/json; charset=utf-8",
                    "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
                },
            });
        }

        let users: any[] = [];

        if (courseId) {
            // Fetch members who have a booking entry for this specific course or matching itemName
            const bookings = await prisma.queueBooking.findMany({
                where: {
                    OR: [
                        { itemId: courseId },
                        ...(courseName ? [{ itemName: { equals: courseName, mode: "insensitive" as const } }] : [])
                    ],
                    ...(mode !== "all" ? { bookingType: mode } : {}),
                },
                include: {
                    user: true,
                },
                orderBy: { queueNumber: "asc" },
            });

            // Deduplicate by userId and ignore records without user
            const seen = new Set<string>();
            users = bookings
                .filter((q) => {
                    if (!q.user) return false;
                    if (seen.has(q.userId)) return false;
                    seen.add(q.userId);
                    return true;
                })
                .map((q) => q.user);
        } else {
            // No filter → export ALL members (role = "member")
            users = await prisma.user.findMany({
                where: { role: "member" },
                orderBy: { createdAt: "desc" },
            });
        }

        if (selectedUserIds && selectedUserIds.size > 0) {
            users = users.filter((u: any) => selectedUserIds.has(u.id));
        }

        // Transform each user into a clean DSD 50-field object
        const output = users.map((user: any) => {
            // 1. Parse & hydrate the profile data through our jsonEngine
            const profile = parseProfileJson(user.profileJson || null, {
                createdAt: user.createdAt,
            });

            // 2. Merge key fields from the user table that might not be in profileJson
            if (!profile.reg_citizenid && user.idCard) {
                profile.reg_citizenid = user.idCard;
            }
            if (!profile.reg_telephone && user.phoneNumber) {
                profile.reg_telephone = user.phoneNumber;
            }
            if (!profile.reg_email && user.email) {
                profile.reg_email = user.email;
            }
            if (!profile.regist_date && user.createdAt) {
                profile.regist_date = new Date(user.createdAt).toISOString();
            }

            // Extract name if missing in profile
            if ((!profile.reg_firstname || !profile.reg_lastname) && user.fullName) {
                let name = user.fullName.trim();
                let title = profile.reg_title || "001";
                if (name.startsWith("001") || name.startsWith("นาย ")) {
                    title = "001";
                    name = name.replace(/^001\s*/, "").replace(/^นาย\s*/, "");
                } else if (name.startsWith("003") || name.startsWith("นางสาว ")) {
                    title = "003";
                    name = name.replace(/^003\s*/, "").replace(/^นางสาว\s*/, "");
                } else if (name.startsWith("002") || name.startsWith("นาง ")) {
                    title = "002";
                    name = name.replace(/^002\s*/, "").replace(/^นาง\s*/, "");
                }
                profile.reg_title = title;

                const parts = name.split(/\s+/);
                if (parts.length >= 2) {
                    if (!profile.reg_firstname) profile.reg_firstname = parts[0];
                    if (!profile.reg_lastname) profile.reg_lastname = parts.slice(1).join(" ");
                } else if (parts.length === 1 && !profile.reg_firstname) {
                    profile.reg_firstname = parts[0];
                }
            }

            // 3. Strip "data:image/...;base64," prefix from profileImage (DSD standard = raw Base64 only)
            if (profile.profileImage && typeof profile.profileImage === "string" && profile.profileImage.startsWith("data:")) {
                profile.profileImage = profile.profileImage.replace(/^data:image\/\w+;base64,/, "");
            }

            // 4. Build the output object in the requested schema
            if (schema === "datacenter") {
                return {
                    unitCode,
                    unitText,
                    trainingCode,
                    course: courseName || "",
                    id: profile.reg_citizenid || "",
                    title: profile.reg_title || "001",
                    firstname: profile.reg_firstname || "",
                    lastname: profile.reg_lastname || "",
                    provinceText: mapProvinceText(profile.reg_address_province),
                    districtText: profile.reg_address_district || "",
                    subdistrictText: profile.reg_address_subdistrict || "",
                    educationCode: profile.reg_education || "",
                    laborStatusTypeCode: profile.work_state || "0",
                };
            }

            // Default: strict 50-field jsonobj.cs schema (with valid ISO DateTime & DOPA 2-digit address codes)
            const { provinceCode: provCode, districtCode: distCode, subdistrictCode: subCode } = resolveDopaAddressCodes(
                profile.reg_address_province,
                profile.reg_address_district,
                profile.reg_address_subdistrict
            );
            const workProvCode = resolveProvinceCode(profile.work_province);

            const ordered: Record<string, any> = {};
            for (const field of DSD_FIELD_ORDER) {
                if (field === "reg_birth") {
                    ordered[field] = toValidIsoDateTime((profile as any)[field], "0001-01-01T00:00:00");
                } else if (field === "regist_date") {
                    ordered[field] = toValidIsoDateTime((profile as any)[field], new Date().toISOString().slice(0, 19));
                } else if (field === "reg_address_province") {
                    ordered[field] = provCode;
                } else if (field === "reg_address_district") {
                    ordered[field] = distCode;
                } else if (field === "reg_address_subdistrict") {
                    ordered[field] = subCode;
                } else if (field === "work_province") {
                    ordered[field] = workProvCode;
                } else {
                    ordered[field] = (profile as any)[field] ?? "";
                }
            }

            return ordered;
        });

        // Build filename from courseName or a default
        const safeName = courseName
            ? courseName.replace(/[^ก-๙a-zA-Z0-9_ ]/g, "").trim().replace(/ /g, "_")
            : "DSD_Export";

        if (format === "csv") {
            const headers = schema === "datacenter"
                ? ["unitCode", "unitText", "trainingCode", "course", "id", "title", "firstname", "lastname", "provinceText", "districtText", "subdistrictText", "educationCode", "laborStatusTypeCode"]
                : [...DSD_FIELD_ORDER];
            const escapeCsv = (val: any) => `"${String(val ?? "").replace(/"/g, '""')}"`;
            const csvRows: string[] = [
                headers.map(escapeCsv).join(","),
            ];
            output.forEach((row: any) => {
                csvRows.push(headers.map((f) => escapeCsv(row[f])).join(","));
            });

            const csvContent = "\uFEFF" + csvRows.join("\r\n");
            const filename = `${safeName}.csv`;

            return new NextResponse(csvContent, {
                status: 200,
                headers: {
                    "Content-Type": "text/csv; charset=utf-8",
                    "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
                },
            });
        }

        const filename = schema === "datacenter" ? `${safeName}_datacenter.json` : `${safeName}.json`;

        return new NextResponse(JSON.stringify(output, null, 0), {
            status: 200,
            headers: {
                "Content-Type": "application/json; charset=utf-8",
                "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
            },
        });
    } catch (error: any) {
        console.error("[export-json] Error:", error);
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}
