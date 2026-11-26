const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000;

/**
 * Returns the UTC Date range [startOfDay, endOfDay) corresponding to
 * midnight-to-midnight in Asia/Bangkok (UTC+7) for the given date (default: now).
 */
export function getBangkokDayRange(date: Date = new Date()): { startOfDay: Date; endOfDay: Date } {
    const bangkokNow = new Date(date.getTime() + BANGKOK_OFFSET_MS);
    const y = bangkokNow.getUTCFullYear();
    const m = bangkokNow.getUTCMonth();
    const d = bangkokNow.getUTCDate();

    const startOfDay = new Date(Date.UTC(y, m, d, 0, 0, 0, 0) - BANGKOK_OFFSET_MS);
    const endOfDay = new Date(startOfDay.getTime() + 24 * 60 * 60 * 1000);

    return { startOfDay, endOfDay };
}
