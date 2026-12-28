export interface NotificationTypeStyle {
    label: string;
    icon: string;
    iconBgClass: string;
    badgeClass: string;
}

export function getNotificationTypeStyle(type?: string): NotificationTypeStyle {
    switch (type) {
        case "appointment":
        case "approved":
            return {
                label: "นัดหมาย",
                icon: "fa-calendar-check",
                iconBgClass: "bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400",
                badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
            };
        case "queue_call":
            return {
                label: "เรียกคิว",
                icon: "fa-bullhorn",
                iconBgClass: "bg-rose-100 text-rose-600 dark:bg-rose-900/30 dark:text-rose-400",
                badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
            };
        case "near_queue":
            return {
                label: "ใกล้ถึงคิว",
                icon: "fa-hourglass-half",
                iconBgClass: "bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400",
                badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
            };
        case "result":
        case "completed":
        case "passed":
            return {
                label: "ผลการประเมิน",
                icon: "fa-trophy",
                iconBgClass: "bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400",
                badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
            };
        case "reminder_d3":
        case "reminder_d1":
        case "reminder_d0":
            return {
                label: "เตือนนัดหมาย",
                icon: "fa-calendar-day",
                iconBgClass: "bg-indigo-100 text-indigo-600 dark:bg-indigo-900/30 dark:text-indigo-400",
                badgeClass: "bg-indigo-50 text-indigo-700 border-indigo-200",
            };
        default:
            return {
                label: "ทั่วไป",
                icon: "fa-bell",
                iconBgClass: "bg-slate-100 text-slate-600 dark:bg-slate-700/50 dark:text-slate-300",
                badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
            };
    }
}

export function formatNotificationDate(raw?: string | null): string {
    if (!raw) return "-";
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return "-";
    return d.toLocaleString("th-TH", {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    }) + " น.";
}
