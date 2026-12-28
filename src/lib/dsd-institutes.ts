export type DsdRegion =
    | "เหนือ"
    | "อีสาน"
    | "กลาง"
    | "ตะวันออก"
    | "ตะวันตก"
    | "ใต้"
    | "ส่วนกลาง";

export interface DsdInstitute {
    orgCode: string;
    name: string;
    shortName: string;
    province: string;
    region: DsdRegion;
}

export interface ThailandProvinceGeo {
    name: string;
    region: Exclude<DsdRegion, "ส่วนกลาง">;
    /** Longitude/Latitude mapped to SVG viewBox 0 0 440 760 */
    x: number;
    y: number;
}

export const DEFAULT_TELEMETRY_KEY = "dsd24-yala-skill-queue-telemetry-2026";

/**
 * 77 Provinces of Thailand with geographic coordinates projected onto a 440x760 SVG canvas
 * (lon 97.3..105.7 -> x 36..404, lat 20.5..5.6 -> y 34..726)
 */
export const THAILAND_PROVINCES: ThailandProvinceGeo[] = [
    // ภาคเหนือ (9 จังหวัด)
    { name: "เชียงราย", region: "เหนือ", x: 147, y: 63 },
    { name: "แม่ฮ่องสอน", region: "เหนือ", x: 66, y: 92 },
    { name: "เชียงใหม่", region: "เหนือ", x: 109, y: 112 },
    { name: "พะเยา", region: "เหนือ", x: 149, y: 95 },
    { name: "น่าน", region: "เหนือ", x: 187, y: 112 },
    { name: "ลำพูน", region: "เหนือ", x: 112, y: 132 },
    { name: "ลำปาง", region: "เหนือ", x: 136, y: 138 },
    { name: "แพร่", region: "เหนือ", x: 162, y: 144 },
    { name: "อุตรดิตถ์", region: "เหนือ", x: 163, y: 170 },

    // ภาคตะวันออกเฉียงเหนือ / อีสาน (20 จังหวัด)
    { name: "เลย", region: "อีสาน", x: 229, y: 174 },
    { name: "หนองคาย", region: "อีสาน", x: 278, y: 158 },
    { name: "บึงกาฬ", region: "อีสาน", x: 314, y: 136 },
    { name: "หนองบัวลำภู", region: "อีสาน", x: 263, y: 187 },
    { name: "อุดรธานี", region: "อีสาน", x: 279, y: 177 },
    { name: "สกลนคร", region: "อีสาน", x: 334, y: 191 },
    { name: "นครพนม", region: "อีสาน", x: 360, y: 179 },
    { name: "มุกดาหาร", region: "อีสาน", x: 358, y: 218 },
    { name: "กาฬสินธุ์", region: "อีสาน", x: 316, y: 222 },
    { name: "ขอนแก่น", region: "อีสาน", x: 279, y: 225 },
    { name: "ชัยภูมิ", region: "อีสาน", x: 243, y: 252 },
    { name: "มหาสารคาม", region: "อีสาน", x: 302, y: 237 },
    { name: "ร้อยเอ็ด", region: "อีสาน", x: 319, y: 243 },
    { name: "ยโสธร", region: "อีสาน", x: 338, y: 251 },
    { name: "อำนาจเจริญ", region: "อีสาน", x: 357, y: 247 },
    { name: "อุบลราชธานี", region: "อีสาน", x: 365, y: 277 },
    { name: "ศรีสะเกษ", region: "อีสาน", x: 343, y: 286 },
    { name: "สุรินทร์", region: "อีสาน", x: 309, y: 294 },
    { name: "บุรีรัมย์", region: "อีสาน", x: 285, y: 292 },
    { name: "นครราชสีมา", region: "อีสาน", x: 245, y: 293 },

    // ภาคกลาง (22 จังหวัด)
    { name: "สุโขทัย", region: "กลาง", x: 147, y: 196 },
    { name: "พิษณุโลก", region: "กลาง", x: 168, y: 204 },
    { name: "เพชรบูรณ์", region: "กลาง", x: 207, y: 222 },
    { name: "กำแพงเพชร", region: "กลาง", x: 134, y: 224 },
    { name: "พิจิตร", region: "กลาง", x: 170, y: 227 },
    { name: "นครสวรรค์", region: "กลาง", x: 162, y: 257 },
    { name: "อุทัยธานี", region: "กลาง", x: 142, y: 270 },
    { name: "ชัยนาท", region: "กลาง", x: 158, y: 283 },
    { name: "สิงห์บุรี", region: "กลาง", x: 172, y: 295 },
    { name: "ลพบุรี", region: "กลาง", x: 189, y: 296 },
    { name: "อ่างทอง", region: "กลาง", x: 173, y: 311 },
    { name: "สุพรรณบุรี", region: "กลาง", x: 156, y: 316 },
    { name: "พระนครศรีอยุธยา", region: "กลาง", x: 180, y: 325 },
    { name: "สระบุรี", region: "กลาง", x: 203, y: 314 },
    { name: "นครนายก", region: "กลาง", x: 217, y: 327 },
    { name: "ปทุมธานี", region: "กลาง", x: 181, y: 340 },
    { name: "นนทบุรี", region: "กลาง", x: 174, y: 347 },
    { name: "นครปฐม", region: "กลาง", x: 155, y: 350 },
    { name: "กรุงเทพมหานคร", region: "กลาง", x: 180, y: 357 },
    { name: "สมุทรปราการ", region: "กลาง", x: 188, y: 367 },
    { name: "สมุทรสาคร", region: "กลาง", x: 165, y: 366 },
    { name: "สมุทรสงคราม", region: "กลาง", x: 151, y: 373 },

    // ภาคตะวันออก (7 จังหวัด)
    { name: "ปราจีนบุรี", region: "ตะวันออก", x: 233, y: 334 },
    { name: "สระแก้ว", region: "ตะวันออก", x: 264, y: 345 },
    { name: "ฉะเชิงเทรา", region: "ตะวันออก", x: 217, y: 355 },
    { name: "ชลบุรี", region: "ตะวันออก", x: 207, y: 379 },
    { name: "ระยอง", region: "ตะวันออก", x: 225, y: 397 },
    { name: "จันทบุรี", region: "ตะวันออก", x: 256, y: 404 },
    { name: "ตราด", region: "ตะวันออก", x: 277, y: 423 },

    // ภาคตะวันตก (5 จังหวัด)
    { name: "ตาก", region: "ตะวันตก", x: 96, y: 205 },
    { name: "กาญจนบุรี", region: "ตะวันตก", x: 112, y: 324 },
    { name: "ราชบุรี", region: "ตะวันตก", x: 136, y: 364 },
    { name: "เพชรบุรี", region: "ตะวันตก", x: 137, y: 397 },
    { name: "ประจวบคีรีขันธ์", region: "ตะวันตก", x: 133, y: 453 },

    // ภาคใต้ (14 จังหวัด)
    { name: "ชุมพร", region: "ใต้", x: 120, y: 506 },
    { name: "ระนอง", region: "ใต้", x: 100, y: 528 },
    { name: "สุราษฎร์ธานี", region: "ใต้", x: 128, y: 560 },
    { name: "พังงา", region: "ใต้", x: 95, y: 583 },
    { name: "ภูเก็ต", region: "ใต้", x: 89, y: 612 },
    { name: "กระบี่", region: "ใต้", x: 115, y: 604 },
    { name: "นครศรีธรรมราช", region: "ใต้", x: 152, y: 595 },
    { name: "ตรัง", region: "ใต้", x: 139, y: 632 },
    { name: "พัทลุง", region: "ใต้", x: 157, y: 634 },
    { name: "สตูล", region: "ใต้", x: 155, y: 668 },
    { name: "สงขลา", region: "ใต้", x: 180, y: 658 },
    { name: "ปัตตานี", region: "ใต้", x: 207, y: 666 },
    { name: "ยะลา", region: "ใต้", x: 202, y: 691 },
    { name: "นราธิวาส", region: "ใต้", x: 229, y: 690 },
];

const PROVINCE_REGION_MAP = new Map<string, DsdRegion>(
    THAILAND_PROVINCES.map((p) => [p.name, p.region])
);

export const DSD_INSTITUTES: DsdInstitute[] = [
    // สถาบันพัฒนาฝีมือแรงงาน 1 - 45 (45 แห่ง)
    { orgCode: "600000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 1 สมุทรปราการ", shortName: "สพร.1 สมุทรปราการ", province: "สมุทรปราการ", region: "กลาง" },
    { orgCode: "700000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 2 สุพรรณบุรี", shortName: "สพร.2 สุพรรณบุรี", province: "สุพรรณบุรี", region: "กลาง" },
    { orgCode: "800000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 3 ชลบุรี", shortName: "สพร.3 ชลบุรี", province: "ชลบุรี", region: "ตะวันออก" },
    { orgCode: "900000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 4 ราชบุรี", shortName: "สพร.4 ราชบุรี", province: "ราชบุรี", region: "ตะวันตก" },
    { orgCode: "1000000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 5 นครราชสีมา", shortName: "สพร.5 นครราชสีมา", province: "นครราชสีมา", region: "อีสาน" },
    { orgCode: "1100000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 6 ขอนแก่น", shortName: "สพร.6 ขอนแก่น", province: "ขอนแก่น", region: "อีสาน" },
    { orgCode: "1200000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 7 อุบลราชธานี", shortName: "สพร.7 อุบลราชธานี", province: "อุบลราชธานี", region: "อีสาน" },
    { orgCode: "1300000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 8 นครสวรรค์", shortName: "สพร.8 นครสวรรค์", province: "นครสวรรค์", region: "กลาง" },
    { orgCode: "1400000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 9 พิษณุโลก", shortName: "สพร.9 พิษณุโลก", province: "พิษณุโลก", region: "กลาง" },
    { orgCode: "1500000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 10 ลำปาง", shortName: "สพร.10 ลำปาง", province: "ลำปาง", region: "เหนือ" },
    { orgCode: "1600000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 11 สุราษฎร์ธานี", shortName: "สพร.11 สุราษฎร์ธานี", province: "สุราษฎร์ธานี", region: "ใต้" },
    { orgCode: "1700000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 12 สงขลา", shortName: "สพร.12 สงขลา", province: "สงขลา", region: "ใต้" },
    { orgCode: "601000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 13 กรุงเทพมหานคร", shortName: "สพร.13 กรุงเทพมหานคร", province: "กรุงเทพมหานคร", region: "กลาง" },
    { orgCode: "603000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 14 ปทุมธานี", shortName: "สพร.14 ปทุมธานี", province: "ปทุมธานี", region: "กลาง" },
    { orgCode: "703000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 15 พระนครศรีอยุธยา", shortName: "สพร.15 พระนครศรีอยุธยา", province: "พระนครศรีอยุธยา", region: "กลาง" },
    { orgCode: "903000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 16 นครปฐม", shortName: "สพร.16 นครปฐม", province: "นครปฐม", region: "กลาง" },
    { orgCode: "801000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 17 ระยอง", shortName: "สพร.17 ระยอง", province: "ระยอง", region: "ตะวันออก" },
    { orgCode: "1101000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 18 อุดรธานี", shortName: "สพร.18 อุดรธานี", province: "อุดรธานี", region: "อีสาน" },
    { orgCode: "1503000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 19 เชียงใหม่", shortName: "สพร.19 เชียงใหม่", province: "เชียงใหม่", region: "เหนือ" },
    { orgCode: "1502000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 20 เชียงราย", shortName: "สพร.20 เชียงราย", province: "เชียงราย", region: "เหนือ" },
    { orgCode: "1605000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 21 ภูเก็ต", shortName: "สพร.21 ภูเก็ต", province: "ภูเก็ต", region: "ใต้" },
    { orgCode: "1602000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 22 นครศรีธรรมราช", shortName: "สพร.22 นครศรีธรรมราช", province: "นครศรีธรรมราช", region: "ใต้" },
    { orgCode: "1701000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 23 ปัตตานี", shortName: "สพร.23 ปัตตานี", province: "ปัตตานี", region: "ใต้" },
    { orgCode: "1703000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 24 ยะลา", shortName: "สพร.24 ยะลา", province: "ยะลา", region: "ใต้" },
    { orgCode: "1702000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 25 นราธิวาส", shortName: "สพร.25 นราธิวาส", province: "นราธิวาส", region: "ใต้" },
    { orgCode: "602000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 26 นนทบุรี", shortName: "สพร.26 นนทบุรี", province: "นนทบุรี", region: "กลาง" },
    { orgCode: "902000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 27 สมุทรสาคร", shortName: "สพร.27 สมุทรสาคร", province: "สมุทรสาคร", region: "กลาง" },
    { orgCode: "701000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 28 สระบุรี", shortName: "สพร.28 สระบุรี", province: "สระบุรี", region: "กลาง" },
    { orgCode: "802000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 29 ฉะเชิงเทรา", shortName: "สพร.29 ฉะเชิงเทรา", province: "ฉะเชิงเทรา", region: "ตะวันออก" },
    { orgCode: "804000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 30 ปราจีนบุรี", shortName: "สพร.30 ปราจีนบุรี", province: "ปราจีนบุรี", region: "ตะวันออก" },
    { orgCode: "806000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 31 สระแก้ว", shortName: "สพร.31 สระแก้ว", province: "สระแก้ว", region: "ตะวันออก" },
    { orgCode: "803000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 32 จันทบุรี", shortName: "สพร.32 จันทบุรี", province: "จันทบุรี", region: "ตะวันออก" },
    { orgCode: "805000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 33 ตราด", shortName: "สพร.33 ตราด", province: "ตราด", region: "ตะวันออก" },
    { orgCode: "905000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 34 กาญจนบุรี", shortName: "สพร.34 กาญจนบุรี", province: "กาญจนบุรี", region: "ตะวันตก" },
    { orgCode: "904000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 35 เพชรบุรี", shortName: "สพร.35 เพชรบุรี", province: "เพชรบุรี", region: "ตะวันตก" },
    { orgCode: "906000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 36 ประจวบคีรีขันธ์", shortName: "สพร.36 ประจวบคีรีขันธ์", province: "ประจวบคีรีขันธ์", region: "ตะวันตก" },
    { orgCode: "1003000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 37 บุรีรัมย์", shortName: "สพร.37 บุรีรัมย์", province: "บุรีรัมย์", region: "อีสาน" },
    { orgCode: "1203000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 38 ศรีสะเกษ", shortName: "สพร.38 ศรีสะเกษ", province: "ศรีสะเกษ", region: "อีสาน" },
    { orgCode: "1204000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 39 ร้อยเอ็ด", shortName: "สพร.39 ร้อยเอ็ด", province: "ร้อยเอ็ด", region: "อีสาน" },
    { orgCode: "1206000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 40 มุกดาหาร", shortName: "สพร.40 มุกดาหาร", province: "มุกดาหาร", region: "อีสาน" },
    { orgCode: "1202000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 41 นครพนม", shortName: "สพร.41 นครพนม", province: "นครพนม", region: "อีสาน" },
    { orgCode: "1103000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 42 หนองคาย", shortName: "สพร.42 หนองคาย", province: "หนองคาย", region: "อีสาน" },
    { orgCode: "1305000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 43 ตาก", shortName: "สพร.43 ตาก", province: "ตาก", region: "ตะวันตก" },
    { orgCode: "1606000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 44 ระนอง", shortName: "สพร.44 ระนอง", province: "ระนอง", region: "ใต้" },
    { orgCode: "1604000000000000", name: "สถาบันพัฒนาฝีมือแรงงาน 45 กระบี่", shortName: "สพร.45 กระบี่", province: "กระบี่", region: "ใต้" },

    // สำนักงานพัฒนาฝีมือแรงงานจังหวัด (32 แห่ง)
    { orgCode: "1104000000000000", name: "สำนักงานพัฒนาฝีมือแรงงานกาฬสินธุ์", shortName: "สนพ.กาฬสินธุ์", province: "กาฬสินธุ์", region: "อีสาน" },
    { orgCode: "1301000000000000", name: "สำนักงานพัฒนาฝีมือแรงงานกำแพงเพชร", shortName: "สนพ.กำแพงเพชร", province: "กำแพงเพชร", region: "กลาง" },
    { orgCode: "1304000000000000", name: "สำนักงานพัฒนาฝีมือแรงงานชัยนาท", shortName: "สนพ.ชัยนาท", province: "ชัยนาท", region: "กลาง" },
    { orgCode: "1002000000000000", name: "สำนักงานพัฒนาฝีมือแรงงานชัยภูมิ", shortName: "สนพ.ชัยภูมิ", province: "ชัยภูมิ", region: "อีสาน" },
    { orgCode: "1601000000000000", name: "สำนักงานพัฒนาฝีมือแรงงานชุมพร", shortName: "สนพ.ชุมพร", province: "ชุมพร", region: "ใต้" },
    { orgCode: "1706000000000000", name: "สำนักงานพัฒนาฝีมือแรงงานตรัง", shortName: "สนพ.ตรัง", province: "ตรัง", region: "ใต้" },
    { orgCode: "1005000000000000", name: "สำนักงานพัฒนาฝีมือแรงงานนครนายก", shortName: "สนพ.นครนายก", province: "นครนายก", region: "กลาง" },
    { orgCode: "1405000000000000", name: "สำนักงานพัฒนาฝีมือแรงงานน่าน", shortName: "สนพ.น่าน", province: "น่าน", region: "เหนือ" },
    { orgCode: "1108000000000000", name: "สำนักงานพัฒนาฝีมือแรงงานบึงกาฬ", shortName: "สนพ.บึงกาฬ", province: "บึงกาฬ", region: "อีสาน" },
    { orgCode: "1501000000000000", name: "สำนักงานพัฒนาฝีมือแรงงานพะเยา", shortName: "สนพ.พะเยา", province: "พะเยา", region: "เหนือ" },
    { orgCode: "1603000000000000", name: "สำนักงานพัฒนาฝีมือแรงงานพังงา", shortName: "สนพ.พังงา", province: "พังงา", region: "ใต้" },
    { orgCode: "1705000000000000", name: "สำนักงานพัฒนาฝีมือแรงงานพัทลุง", shortName: "สนพ.พัทลุง", province: "พัทลุง", region: "ใต้" },
    { orgCode: "1302000000000000", name: "สำนักงานพัฒนาฝีมือแรงงานพิจิตร", shortName: "สนพ.พิจิตร", province: "พิจิตร", region: "กลาง" },
    { orgCode: "1004000000000000", name: "สำนักงานพัฒนาฝีมือแรงงานมหาสารคาม", shortName: "สนพ.มหาสารคาม", province: "มหาสารคาม", region: "อีสาน" },
    { orgCode: "1201000000000000", name: "สำนักงานพัฒนาฝีมือแรงงานยโสธร", shortName: "สนพ.ยโสธร", province: "ยโสธร", region: "อีสาน" },
    { orgCode: "705000000000000", name: "สำนักงานพัฒนาฝีมือแรงงานลพบุรี", shortName: "สนพ.ลพบุรี", province: "ลพบุรี", region: "กลาง" },
    { orgCode: "1504000000000000", name: "สำนักงานพัฒนาฝีมือแรงงานลำพูน", shortName: "สนพ.ลำพูน", province: "ลำพูน", region: "เหนือ" },
    { orgCode: "1105000000000000", name: "สำนักงานพัฒนาฝีมือแรงงานสกลนคร", shortName: "สนพ.สกลนคร", province: "สกลนคร", region: "อีสาน" },
    { orgCode: "1704000000000000", name: "สำนักงานพัฒนาฝีมือแรงงานสตูล", shortName: "สนพ.สตูล", province: "สตูล", region: "ใต้" },
    { orgCode: "901000000000000", name: "สำนักงานพัฒนาฝีมือแรงงานสมุทรสงคราม", shortName: "สนพ.สมุทรสงคราม", province: "สมุทรสงคราม", region: "กลาง" },
    { orgCode: "704000000000000", name: "สำนักงานพัฒนาฝีมือแรงงานสิงห์บุรี", shortName: "สนพ.สิงห์บุรี", province: "สิงห์บุรี", region: "กลาง" },
    { orgCode: "1001000000000000", name: "สำนักงานพัฒนาฝีมือแรงงานสุรินทร์", shortName: "สนพ.สุรินทร์", province: "สุรินทร์", region: "อีสาน" },
    { orgCode: "1401000000000000", name: "สำนักงานพัฒนาฝีมือแรงงานสุโขทัย", shortName: "สนพ.สุโขทัย", province: "สุโขทัย", region: "กลาง" },
    { orgCode: "1106000000000000", name: "สำนักงานพัฒนาฝีมือแรงงานหนองบัวลำภู", shortName: "สนพ.หนองบัวลำภู", province: "หนองบัวลำภู", region: "อีสาน" },
    { orgCode: "1205000000000000", name: "สำนักงานพัฒนาฝีมือแรงงานอำนาจเจริญ", shortName: "สนพ.อำนาจเจริญ", province: "อำนาจเจริญ", region: "อีสาน" },
    { orgCode: "1404000000000000", name: "สำนักงานพัฒนาฝีมือแรงงานอุตรดิตถ์", shortName: "สนพ.อุตรดิตถ์", province: "อุตรดิตถ์", region: "เหนือ" },
    { orgCode: "1303000000000000", name: "สำนักงานพัฒนาฝีมือแรงงานอุทัยธานี", shortName: "สนพ.อุทัยธานี", province: "อุทัยธานี", region: "กลาง" },
    { orgCode: "702000000000000", name: "สำนักงานพัฒนาฝีมือแรงงานอ่างทอง", shortName: "สนพ.อ่างทอง", province: "อ่างทอง", region: "กลาง" },
    { orgCode: "1402000000000000", name: "สำนักงานพัฒนาฝีมือแรงงานเพชรบูรณ์", shortName: "สนพ.เพชรบูรณ์", province: "เพชรบูรณ์", region: "กลาง" },
    { orgCode: "1102000000000000", name: "สำนักงานพัฒนาฝีมือแรงงานเลย", shortName: "สนพ.เลย", province: "เลย", region: "อีสาน" },
    { orgCode: "1403000000000000", name: "สำนักงานพัฒนาฝีมือแรงงานแพร่", shortName: "สนพ.แพร่", province: "แพร่", region: "เหนือ" },
    { orgCode: "1505000000000000", name: "สำนักงานพัฒนาฝีมือแรงงานแม่ฮ่องสอน", shortName: "สนพ.แม่ฮ่องสอน", province: "แม่ฮ่องสอน", region: "เหนือ" },

    // สถาบันเฉพาะทาง & หน่วยงานส่วนกลาง (19 แห่ง)
    { orgCode: "1506000000000000", name: "สถาบันพัฒนาทรัพยากรมนุษย์สำหรับอุตสาหกรรมบริการสุขภาพ", shortName: "สถาบันฯ บริการสุขภาพ", province: "เชียงใหม่", region: "ส่วนกลาง" },
    { orgCode: "7900000000000000", name: "สถาบันพัฒนาบุคคลากรในอุตสาหกรรมยานยนต์และชิ้นส่วนอะไหล่ยานยนต์", shortName: "AHRDA (ยานยนต์)", province: "สมุทรปราการ", region: "ส่วนกลาง" },
    { orgCode: "3600000000000000", name: "สถาบันพัฒนาบุคลากรสาขาเทคโนโลยีการผลิตอัตโนมัติและหุ่นยนต์", shortName: "MARA (หุ่นยนต์)", province: "ชลบุรี", region: "ส่วนกลาง" },
    { orgCode: "3300000000000000", name: "สถาบันพัฒนาฝีมือแรงงานนานาชาติ", shortName: "สพร.นานาชาติ (เชียงแสน)", province: "เชียงราย", region: "ส่วนกลาง" },
    { orgCode: "00000", name: "กรมพัฒนาฝีมือแรงงาน", shortName: "กพร. (ส่วนกลาง)", province: "กรุงเทพมหานคร", region: "ส่วนกลาง" },
    { orgCode: "3000000000000000", name: "กลุ่มกฏหมาย", shortName: "กลุ่มกฎหมาย", province: "กรุงเทพมหานคร", region: "ส่วนกลาง" },
    { orgCode: "2700000000000000", name: "กลุ่มตรวจสอบภายใน", shortName: "กลุ่มตรวจสอบภายใน", province: "กรุงเทพมหานคร", region: "ส่วนกลาง" },
    { orgCode: "2600000000000000", name: "กลุ่มพัฒนาระบบบริหาร", shortName: "กพร. (กลุ่มพัฒนาระบบบริหาร)", province: "กรุงเทพมหานคร", region: "ส่วนกลาง" },
    { orgCode: "3100000000000000", name: "กองบริหารการคลัง", shortName: "กองบริหารการคลัง", province: "กรุงเทพมหานคร", region: "ส่วนกลาง" },
    { orgCode: "8888888888888880", name: "กองบริหารทรัพยากรบุคคล", shortName: "กองบริหารทรัพยากรบุคคล", province: "กรุงเทพมหานคร", region: "ส่วนกลาง" },
    { orgCode: "2400000000000000", name: "กองพัฒนาศักยภาพแรงงานและผู้ประกอบการ", shortName: "กศผ.", province: "กรุงเทพมหานคร", region: "ส่วนกลาง" },
    { orgCode: "7777777777777770", name: "กองวิเทศสัมพันธ์", shortName: "กองวิเทศสัมพันธ์", province: "กรุงเทพมหานคร", region: "ส่วนกลาง" },
    { orgCode: "3700000000000000", name: "กองสื่อสารองค์กร", shortName: "กองสื่อสารองค์กร", province: "กรุงเทพมหานคร", region: "ส่วนกลาง" },
    { orgCode: "2800000000000000", name: "กองส่งเสริมการพัฒนาฝีมือแรงงาน", shortName: "กสพ.", province: "กรุงเทพมหานคร", region: "ส่วนกลาง" },
    { orgCode: "2300000000000000", name: "กองแผนงานและสารสนเทศ", shortName: "กองแผนงานและสารสนเทศ", province: "กรุงเทพมหานคร", region: "ส่วนกลาง" },
    { orgCode: "3400000000000000", name: "ศูนย์ข้อมูลเทคโนโลยีสารสนเทศและการสื่อสาร", shortName: "ศทส.", province: "กรุงเทพมหานคร", region: "ส่วนกลาง" },
    { orgCode: "1566660000000000", name: "สำนักงานรับรองความรู้ความสามารถ", shortName: "สรค.", province: "กรุงเทพมหานคร", region: "ส่วนกลาง" },
    { orgCode: "2200000000000000", name: "สำนักพัฒนาผู้ฝึกและเทคโนโลยีการฝึก", shortName: "สผท.", province: "กรุงเทพมหานคร", region: "ส่วนกลาง" },
    { orgCode: "2100000000000000", name: "สำนักพัฒนามาตรฐานและทดสอบฝีมือแรงงาน", shortName: "สมท.", province: "กรุงเทพมหานคร", region: "ส่วนกลาง" },
];

export function normalizeProvinceName(raw?: string | null): string {
    const cleaned = String(raw || "")
        .trim()
        .replace(/^จังหวัด\s*/, "")
        .replace(/^จ\.\s*/, "")
        .replace(/\s+/g, " ");

    if (!cleaned) return "";
    if (cleaned === "กทม" || cleaned === "กทม." || cleaned === "กรุงเทพ" || cleaned === "กรุงเทพฯ") {
        return "กรุงเทพมหานคร";
    }
    if (cleaned === "อยุธยา") {
        return "พระนครศรีอยุธยา";
    }
    if (cleaned === "โคราช") {
        return "นครราชสีมา";
    }
    if (cleaned === "นครศรีฯ") {
        return "นครศรีธรรมราช";
    }
    return cleaned;
}

export function getRegionByProvince(province?: string | null): DsdRegion {
    const norm = normalizeProvinceName(province);
    return PROVINCE_REGION_MAP.get(norm) || "ส่วนกลาง";
}

export function findDsdInstitute(input: {
    orgCode?: string | null;
    instituteName?: string | null;
    province?: string | null;
}): DsdInstitute | undefined {
    const code = String(input.orgCode || "").trim();
    if (code) {
        const byCode = DSD_INSTITUTES.find((i) => i.orgCode === code);
        if (byCode) return byCode;
    }

    const name = String(input.instituteName || "").trim();
    if (name) {
        const exact = DSD_INSTITUTES.find((i) => i.name === name || i.shortName === name);
        if (exact) return exact;
        const partial = DSD_INSTITUTES.find((i) => name.includes(i.name) || i.name.includes(name));
        if (partial) return partial;
    }

    const normProv = normalizeProvinceName(input.province);
    if (normProv) {
        return DSD_INSTITUTES.find((i) => i.province === normProv && i.region !== "ส่วนกลาง");
    }

    return undefined;
}
