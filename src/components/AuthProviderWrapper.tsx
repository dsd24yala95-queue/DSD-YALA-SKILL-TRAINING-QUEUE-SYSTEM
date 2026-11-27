"use client";

import { AuthProvider } from "@/context/AuthContext";
import { SessionProvider } from "@/lib/auth-client";

export default function AuthProviderWrapper({ children }: { children: React.ReactNode }) {
    return (
        <SessionProvider>
            <AuthProvider>{children}</AuthProvider>
        </SessionProvider>
    );
}