export type IdPhotoBackgroundOption = "original" | "white" | "blue";
export type CheckStatus = "pass" | "warn" | "fail";

export interface VerificationCheckItem {
    id: string;
    label: string;
    status: CheckStatus;
    detail: string;
    hardBlock?: boolean;
}

export interface IdPhotoAnalysis {
    canProceed: boolean;
    score: number;
    checks: VerificationCheckItem[];
    originalWidth: number;
    originalHeight: number;
    cropRect: { x: number; y: number; width: number; height: number };
    imageElement: HTMLImageElement;
    personMask: Float32Array | null;
    maskWidth: number;
    maskHeight: number;
}

const MEDIAPIPE_WASM_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm";
const FACE_LANDMARKER_MODEL_URL =
    "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";
const SELFIE_SEGMENTER_MODEL_URL =
    "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite";

let faceLandmarkerPromise: Promise<any> | null = null;
let imageSegmenterPromise: Promise<any> | null = null;

async function getVisionModels(): Promise<{ faceLandmarker: any; imageSegmenter: any }> {
    const vision = await import("@mediapipe/tasks-vision");
    const { FilesetResolver, FaceLandmarker, ImageSegmenter } = vision;
    const fileset = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);

    if (!faceLandmarkerPromise) {
        faceLandmarkerPromise = FaceLandmarker.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: FACE_LANDMARKER_MODEL_URL, delegate: "CPU" },
            runningMode: "IMAGE",
            numFaces: 3,
            outputFaceBlendshapes: true,
            outputFacialTransformationMatrixes: true,
        }).catch((err: unknown) => {
            faceLandmarkerPromise = null;
            throw err;
        });
    }

    if (!imageSegmenterPromise) {
        imageSegmenterPromise = ImageSegmenter.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: SELFIE_SEGMENTER_MODEL_URL, delegate: "CPU" },
            runningMode: "IMAGE",
            outputCategoryMask: false,
            outputConfidenceMasks: true,
        }).catch((err: unknown) => {
            imageSegmenterPromise = null;
            throw err;
        });
    }

    const [faceLandmarker, imageSegmenter] = await Promise.all([
        faceLandmarkerPromise,
        imageSegmenterPromise,
    ]);
    return { faceLandmarker, imageSegmenter };
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            URL.revokeObjectURL(url);
            resolve(img);
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error("ไม่สามารถอ่านไฟล์รูปภาพได้ ไฟล์อาจเสียหาย"));
        };
        img.src = url;
    });
}

function computeCenter1to15Crop(w: number, h: number) {
    const targetRatio = 1 / 1.5;
    let cropW = w;
    let cropH = cropW / targetRatio;
    if (cropH > h) {
        cropH = h;
        cropW = cropH * targetRatio;
    }
    return {
        x: Math.max(0, (w - cropW) / 2),
        y: Math.max(0, (h - cropH) / 2),
        width: cropW,
        height: cropH,
    };
}

function computeFaceCrop(
    w: number,
    h: number,
    faceBox: { minX: number; minY: number; maxX: number; maxY: number }
) {
    const faceW = (faceBox.maxX - faceBox.minX) * w;
    const faceH = (faceBox.maxY - faceBox.minY) * h;
    const faceCx = ((faceBox.minX + faceBox.maxX) / 2) * w;
    const faceCy = ((faceBox.minY + faceBox.maxY) / 2) * h;

    // Standard ID photo framing: face width ~ 44-48% of frame width, aspect 1:1.5
    let cropW = Math.max(faceW / 0.45, faceH / 0.46, 300);
    let cropH = cropW * 1.5;

    if (cropW > w) {
        cropW = w;
        cropH = cropW * 1.5;
    }
    if (cropH > h) {
        cropH = h;
        cropW = cropH / 1.5;
    }

    let x = faceCx - cropW / 2;
    let y = faceCy - cropH * 0.42; // 42% from top gives natural headroom & shoulders

    x = Math.max(0, Math.min(w - cropW, x));
    y = Math.max(0, Math.min(h - cropH, y));

    return { x, y, width: cropW, height: cropH };
}

function analyzeCropPixels(
    img: HTMLImageElement,
    cropRect: { x: number; y: number; width: number; height: number },
    personMask: Float32Array | null,
    maskW: number,
    maskH: number
) {
    const sw = 180;
    const sh = 270;
    const canvas = document.createElement("canvas");
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) {
        return { brightness: 128, sharpness: 100, bgStdDev: 20, bgEdgeRatio: 0.03, bgCoverage: 0.35 };
    }

    ctx.drawImage(
        img,
        cropRect.x,
        cropRect.y,
        cropRect.width,
        cropRect.height,
        0,
        0,
        sw,
        sh
    );
    const { data } = ctx.getImageData(0, 0, sw, sh);
    const lum = new Float32Array(sw * sh);

    let sumLum = 0;
    for (let i = 0; i < sw * sh; i++) {
        const idx = i * 4;
        const yVal = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
        lum[i] = yVal;
        sumLum += yVal;
    }
    const brightness = sumLum / (sw * sh);

    // Laplacian variance for sharpness
    let lapSum = 0;
    let lapSqSum = 0;
    let lapCount = 0;
    for (let y = 1; y < sh - 1; y++) {
        for (let x = 1; x < sw - 1; x++) {
            const c = y * sw + x;
            const lap = -4 * lum[c] + lum[c - 1] + lum[c + 1] + lum[c - sw] + lum[c + sw];
            lapSum += lap;
            lapSqSum += lap * lap;
            lapCount++;
        }
    }
    const lapMean = lapSum / Math.max(1, lapCount);
    const sharpness = lapSqSum / Math.max(1, lapCount) - lapMean * lapMean;

    // Background uniformity & edge density using personMask
    let bgStdDev = 20;
    let bgEdgeRatio = 0.03;
    let bgCoverage = 0.35;

    if (personMask && maskW > 0 && maskH > 0) {
        let bgCount = 0;
        let bgLumSum = 0;
        let bgLumSqSum = 0;
        let bgEdgeCount = 0;

        for (let y = 1; y < sh - 1; y++) {
            const origY = cropRect.y + (y / sh) * cropRect.height;
            const my = Math.min(maskH - 1, Math.max(0, Math.round((origY / img.naturalHeight) * maskH)));
            for (let x = 1; x < sw - 1; x++) {
                const origX = cropRect.x + (x / sw) * cropRect.width;
                const mx = Math.min(maskW - 1, Math.max(0, Math.round((origX / img.naturalWidth) * maskW)));
                const personProb = personMask[my * maskW + mx];
                if (personProb < 0.35) {
                    const c = y * sw + x;
                    const v = lum[c];
                    bgLumSum += v;
                    bgLumSqSum += v * v;
                    const gx = Math.abs(lum[c + 1] - lum[c - 1]);
                    const gy = Math.abs(lum[c + sw] - lum[c - sw]);
                    if (gx + gy > 28) bgEdgeCount++;
                    bgCount++;
                }
            }
        }

        bgCoverage = bgCount / (sw * sh);
        if (bgCount > 50) {
            const mean = bgLumSum / bgCount;
            const variance = Math.max(0, bgLumSqSum / bgCount - mean * mean);
            bgStdDev = Math.sqrt(variance);
            bgEdgeRatio = bgEdgeCount / bgCount;
        }
    }

    return { brightness, sharpness, bgStdDev, bgEdgeRatio, bgCoverage };
}

export async function analyzeIdPhoto(file: File): Promise<IdPhotoAnalysis> {
    const checks: VerificationCheckItem[] = [];

    // 1. File type & size
    const allowed = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
    if (!allowed.includes(file.type.toLowerCase())) {
        checks.push({
            id: "file",
            label: "รูปแบบและขนาดไฟล์",
            status: "fail",
            detail: "รองรับเฉพาะไฟล์ .jpg, .jpeg, .png หรือ .webp เท่านั้น",
            hardBlock: true,
        });
        const dummy = new Image();
        return {
            canProceed: false,
            score: 0,
            checks,
            originalWidth: 0,
            originalHeight: 0,
            cropRect: { x: 0, y: 0, width: 400, height: 600 },
            imageElement: dummy,
            personMask: null,
            maskWidth: 0,
            maskHeight: 0,
        };
    }

    if (file.size < 20 * 1024) {
        checks.push({
            id: "file",
            label: "รูปแบบและขนาดไฟล์",
            status: "fail",
            detail: "ขนาดไฟล์เล็กเกินไป (ต้อง ≥ 20 KB)",
            hardBlock: true,
        });
    } else if (file.size > 10 * 1024 * 1024) {
        checks.push({
            id: "file",
            label: "รูปแบบและขนาดไฟล์",
            status: "fail",
            detail: "ขนาดไฟล์ใหญ่เกินไป (ต้อง ≤ 10 MB)",
            hardBlock: true,
        });
    }

    const img = await loadImageFromFile(file);
    const w = img.naturalWidth;
    const h = img.naturalHeight;

    if (!checks.some((c) => c.id === "file")) {
        if (w < 300 || h < 400) {
            checks.push({
                id: "file",
                label: "ความละเอียดภาพ",
                status: "fail",
                detail: `ความละเอียด ${w}×${h} px ต่ำเกินไป (ต้อง ≥ 300×400 px)`,
                hardBlock: true,
            });
        } else {
            checks.push({
                id: "file",
                label: "รูปแบบและความละเอียดไฟล์",
                status: "pass",
                detail: `${w}×${h} px (${Math.round(file.size / 1024)} KB)`,
            });
        }
    }

    let cropRect = computeCenter1to15Crop(w, h);
    let personMask: Float32Array | null = null;
    let maskW = 0;
    let maskH = 0;
    let faceBox: { minX: number; minY: number; maxX: number; maxY: number } | null = null;

    // 2. MediaPipe Face Landmarker + Selfie Segmentation
    try {
        const { faceLandmarker, imageSegmenter } = await getVisionModels();
        const faceResult = faceLandmarker.detect(img);
        const faces = faceResult?.faceLandmarks || [];

        if (faces.length === 0) {
            checks.push({
                id: "face",
                label: "ตรวจจับใบหน้า",
                status: "fail",
                detail: "ไม่พบใบหน้าในรูปภาพ กรุณาเลือกรูปที่เห็นใบหน้าชัดเจน",
                hardBlock: true,
            });
        } else if (faces.length > 1) {
            checks.push({
                id: "face",
                label: "ตรวจจับใบหน้า",
                status: "fail",
                detail: `พบ ${faces.length} ใบหน้า ต้องเป็นรูปถ่ายเดี่ยว 1 คนเท่านั้น`,
                hardBlock: true,
            });
        } else {
            const lm = faces[0] as Array<{ x: number; y: number; z?: number }>;
            let minX = 1, minY = 1, maxX = 0, maxY = 0;
            for (const p of lm) {
                if (p.x < minX) minX = p.x;
                if (p.y < minY) minY = p.y;
                if (p.x > maxX) maxX = p.x;
                if (p.y > maxY) maxY = p.y;
            }
            faceBox = { minX, minY, maxX, maxY };
            cropRect = computeFaceCrop(w, h, faceBox);

            // Head pose check from transformation matrix or landmarks
            let tilted = false;
            const matrixData = faceResult?.facialTransformationMatrixes?.[0]?.data;
            if (matrixData && matrixData.length >= 11) {
                const m00 = matrixData[0], m02 = matrixData[2];
                const m10 = matrixData[4], m11 = matrixData[5], m12 = matrixData[6];
                const m22 = matrixData[10];
                const yaw = Math.abs(Math.atan2(m02, m22) * (180 / Math.PI));
                const pitch = Math.abs(Math.asin(Math.max(-1, Math.min(1, -m12))) * (180 / Math.PI));
                const roll = Math.abs(Math.atan2(m10, m11) * (180 / Math.PI));
                if (yaw > 18 || pitch > 18 || roll > 15) tilted = true;
            }

            checks.push({
                id: "face",
                label: "ใบหน้าตรงและชัดเจน",
                status: tilted ? "warn" : "pass",
                detail: tilted ? "ใบหน้าเอียงเล็กน้อย แนะนำให้ถ่ายหน้าตรง" : "พบ 1 ใบหน้า หน้าตรงเหมาะสม",
            });

            // Eye openness via blendshapes
            const categories = faceResult?.faceBlendshapes?.[0]?.categories as
                | Array<{ categoryName: string; score: number }>
                | undefined;
            const blinkL = categories?.find((c) => c.categoryName === "eyeBlinkLeft")?.score ?? 0;
            const blinkR = categories?.find((c) => c.categoryName === "eyeBlinkRight")?.score ?? 0;
            const eyesClosed = blinkL > 0.55 || blinkR > 0.55;
            checks.push({
                id: "eyes",
                label: "การลืมตา",
                status: eyesClosed ? "warn" : "pass",
                detail: eyesClosed ? "ตรวจพบการหลับตาหรือหรี่ตา กรุณาตรวจสอบอีกครั้ง" : "ลืมตาชัดเจนทั้งสองข้าง",
            });
        }

        // Selfie Segmentation for background analysis
        const segResult = imageSegmenter.segment(img);
        const masks = segResult?.confidenceMasks;
        if (masks && masks.length > 0) {
            const targetMask = masks.length > 1 ? masks[1] : masks[0];
            maskW = targetMask.width;
            maskH = targetMask.height;
            const raw = targetMask.getAsFloat32Array();
            const copy = new Float32Array(raw.length);
            copy.set(raw);

            // Auto-detect mask polarity using center of detected face
            if (faceBox) {
                const fcx = Math.min(maskW - 1, Math.max(0, Math.round(((faceBox.minX + faceBox.maxX) / 2) * maskW)));
                const fcy = Math.min(maskH - 1, Math.max(0, Math.round(((faceBox.minY + faceBox.maxY) / 2) * maskH)));
                if (copy[fcy * maskW + fcx] < 0.5) {
                    for (let i = 0; i < copy.length; i++) copy[i] = 1 - copy[i];
                }
            }
            personMask = copy;
        }
        segResult?.close?.();
    } catch {
        checks.push({
            id: "face",
            label: "ตรวจจับใบหน้า (AI เบราว์เซอร์)",
            status: "warn",
            detail: "ไม่สามารถโหลดโมเดล AI ได้ชั่วคราว ใช้การตรวจไฟล์และครอปพื้นฐานแทน",
        });
    }

    // 3. Brightness, Sharpness & Background Uniformity
    const metrics = analyzeCropPixels(img, cropRect, personMask, maskW, maskH);

    if (metrics.sharpness < 22) {
        checks.push({
            id: "sharpness",
            label: "ความคมชัดของภาพ",
            status: "fail",
            detail: "ภาพเบลอมากเกินไป กรุณาเลือกรูปที่คมชัดกว่านี้",
            hardBlock: true,
        });
    } else if (metrics.sharpness < 60) {
        checks.push({
            id: "sharpness",
            label: "ความคมชัดของภาพ",
            status: "warn",
            detail: "ภาพค่อนข้างนุ่ม/ไม่คมชัดมากนัก",
        });
    } else {
        checks.push({
            id: "sharpness",
            label: "ความคมชัดของภาพ",
            status: "pass",
            detail: "ภาพคมชัดดี",
        });
    }

    if (metrics.brightness < 58) {
        checks.push({
            id: "brightness",
            label: "แสงสว่าง",
            status: "warn",
            detail: "ภาพค่อนข้างมืด แนะนำให้ถ่ายในที่ที่มีแสงสว่างเพียงพอ",
        });
    } else if (metrics.brightness > 225) {
        checks.push({
            id: "brightness",
            label: "แสงสว่าง",
            status: "warn",
            detail: "ภาพสว่างจ้าเกินไป อาจทำให้รายละเอียดใบหน้าหาย",
        });
    } else {
        checks.push({
            id: "brightness",
            label: "แสงสว่าง",
            status: "pass",
            detail: "แสงสว่างเหมาะสม",
        });
    }

    if (personMask) {
        if (metrics.bgCoverage < 0.08) {
            checks.push({
                id: "background",
                label: "พื้นหลังเรียบ",
                status: "warn",
                detail: "ภาพถ่ายระยะใกล้เกินไป เหลือพื้นที่พื้นหลังน้อย",
            });
        } else if (metrics.bgStdDev > 42 || metrics.bgEdgeRatio > 0.14) {
            checks.push({
                id: "background",
                label: "พื้นหลังเรียบ",
                status: "warn",
                detail: "พื้นหลังมีลวดลายหรือสิ่งของ แนะนำพื้นหลังเรียบ หรือกดปรับพื้นหลังสีขาว/น้ำเงินด้านล่าง",
            });
        } else {
            checks.push({
                id: "background",
                label: "พื้นหลังเรียบ",
                status: "pass",
                detail: "พื้นหลังเรียบสะอาดเหมาะสมกับรูปติดบัตร",
            });
        }
    }

    const hasHardBlock = checks.some((c) => c.hardBlock && c.status === "fail");
    let score = 100;
    for (const c of checks) {
        if (c.status === "fail") score -= 35;
        else if (c.status === "warn") score -= 10;
    }
    score = Math.max(0, Math.min(100, score));

    return {
        canProceed: !hasHardBlock,
        score,
        checks,
        originalWidth: w,
        originalHeight: h,
        cropRect,
        imageElement: img,
        personMask,
        maskWidth: maskW,
        maskHeight: maskH,
    };
}

export async function renderProcessedIdPhoto(
    analysis: IdPhotoAnalysis,
    bgOption: IdPhotoBackgroundOption = "original"
): Promise<{ file: File; dataUrl: string }> {
    const outW = 400;
    const outH = 600;
    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas context unavailable");

    const { imageElement: img, cropRect, personMask, maskWidth, maskHeight } = analysis;

    if (bgOption === "original" || !personMask || maskWidth === 0 || maskHeight === 0) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, outW, outH);
        ctx.drawImage(
            img,
            cropRect.x,
            cropRect.y,
            cropRect.width,
            cropRect.height,
            0,
            0,
            outW,
            outH
        );
    } else {
        // Draw background color (royal blue standard #1E5AA8 or white #FFFFFF)
        ctx.fillStyle = bgOption === "blue" ? "#1E5AA8" : "#FFFFFF";
        ctx.fillRect(0, 0, outW, outH);

        // Upscale raw personMask smoothly (bilinear + subtle 1.5px feather) to eliminate stair-step edges
        const rawMaskCanvas = document.createElement("canvas");
        rawMaskCanvas.width = maskWidth;
        rawMaskCanvas.height = maskHeight;
        const rawMaskCtx = rawMaskCanvas.getContext("2d");

        const cropMaskCanvas = document.createElement("canvas");
        cropMaskCanvas.width = outW;
        cropMaskCanvas.height = outH;
        const cropMaskCtx = cropMaskCanvas.getContext("2d");

        const fgCanvas = document.createElement("canvas");
        fgCanvas.width = outW;
        fgCanvas.height = outH;
        const fgCtx = fgCanvas.getContext("2d");

        if (rawMaskCtx && cropMaskCtx && fgCtx) {
            const maskImg = rawMaskCtx.createImageData(maskWidth, maskHeight);
            for (let i = 0; i < personMask.length; i++) {
                const v = Math.max(0, Math.min(255, Math.round(personMask[i] * 255)));
                const idx = i * 4;
                maskImg.data[idx] = v;
                maskImg.data[idx + 1] = v;
                maskImg.data[idx + 2] = v;
                maskImg.data[idx + 3] = 255;
            }
            rawMaskCtx.putImageData(maskImg, 0, 0);

            const sx = (cropRect.x / img.naturalWidth) * maskWidth;
            const sy = (cropRect.y / img.naturalHeight) * maskHeight;
            const sw = (cropRect.width / img.naturalWidth) * maskWidth;
            const sh = (cropRect.height / img.naturalHeight) * maskHeight;

            cropMaskCtx.imageSmoothingEnabled = true;
            cropMaskCtx.imageSmoothingQuality = "high";
            cropMaskCtx.filter = "blur(1.5px)";
            cropMaskCtx.drawImage(rawMaskCanvas, sx, sy, sw, sh, 0, 0, outW, outH);
            cropMaskCtx.filter = "none";

            const smoothMask = cropMaskCtx.getImageData(0, 0, outW, outH).data;

            fgCtx.drawImage(
                img,
                cropRect.x,
                cropRect.y,
                cropRect.width,
                cropRect.height,
                0,
                0,
                outW,
                outH
            );
            const fgData = fgCtx.getImageData(0, 0, outW, outH);
            const pixels = fgData.data;

            for (let i = 0; i < outW * outH; i++) {
                const idx = i * 4;
                const prob = smoothMask[idx] / 255;
                // Slightly tighter inner threshold (0.40..0.78) to prevent light background halo on dark blue
                const alpha = prob <= 0.40 ? 0 : prob >= 0.78 ? 1 : (prob - 0.40) / 0.38;
                pixels[idx + 3] = Math.round(alpha * 255);
            }
            fgCtx.putImageData(fgData, 0, 0);
            ctx.drawImage(fgCanvas, 0, 0);
        }
    }

    const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
    const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
            (b) => (b ? resolve(b) : reject(new Error("ไม่สามารถสร้างไฟล์ภาพได้"))),
            "image/jpeg",
            0.9
        );
    });
    const file = new File([blob], "id-photo.jpg", { type: "image/jpeg" });
    return { file, dataUrl };
}
