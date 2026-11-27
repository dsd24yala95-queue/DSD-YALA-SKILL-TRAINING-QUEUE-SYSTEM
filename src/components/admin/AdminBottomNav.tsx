"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const adminNavItems = [
    { href: "/admin", label: "แดชบอร์ด", icon: "fa-chart-pie" },
    { href: "/admin/queue", label: "จัดการคิว", icon: "fa-list-check" },
    { href: "/admin/walkin", label: "Walk-in", icon: "fa-person-walking-arrow-right" },
    { href: "/admin/line-chat", label: "แชทสด", icon: "fa-comments" },
];

export default function AdminBottomNav({ onOpenDrawer }: { onOpenDrawer?: () => void }) {
    const pathname = usePathname();

    const isLinkActive = (href: string) => {
        if (href === "/admin") return pathname === "/admin";
        return pathname.startsWith(href);
    };

    return (
        <div className="fixed bottom-0 left-0 right-0 z-50 lg:hidden print:hidden">
            <div className="bg-[#071B3A]/95 backdrop-blur-2xl border-t border-[#D9A62E]/30 shadow-[0_-8px_30px_rgba(7,27,58,0.4)] px-2 py-1.5 flex items-center justify-around h-16 safe-bottom">
                {adminNavItems.map((item) => {
                    const active = isLinkActive(item.href);

                    return (
                        <Link
                            key={item.href}
                            href={item.href}
                            className={`relative flex flex-col items-center justify-center flex-1 py-1.5 rounded-xl transition-all active:scale-95 ${
                                active
                                    ? "text-[#F5C451] font-bold"
                                    : "text-blue-200/75 hover:text-white"
                            }`}
                        >
                            {active && (
                                <span className="absolute -top-1.5 w-6 h-0.5 rounded-full bg-[#F5C451] shadow-[0_0_8px_rgba(245,196,81,0.9)]" />
                            )}
                            <i className={`fa-solid ${item.icon} text-sm mb-1`}></i>
                            <span className="text-[11px] leading-none">{item.label}</span>
                        </Link>
                    );
                })}

                <button
                    type="button"
                    onClick={() => {
                        if (onOpenDrawer) {
                            onOpenDrawer();
                        } else {
                            window.dispatchEvent(new CustomEvent("open-admin-drawer"));
                        }
                    }}
                    className="flex flex-col items-center justify-center flex-1 py-1.5 rounded-xl text-blue-200/75 hover:text-white transition-all active:scale-95"
                >
                    <div className="w-6 h-6 rounded-lg bg-[#F5C451]/15 text-[#F5C451] flex items-center justify-center mb-0.5 border border-[#D9A62E]/40">
                        <i className="fa-solid fa-bars text-[11px]"></i>
                    </div>
                    <span className="text-[11px] leading-none">เมนู</span>
                </button>
            </div>
        </div>
    );
}
