import { PrismaClient as WasmPrismaClient } from "@prisma/client/wasm";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { env } from "cloudflare:workers";

function getConnectionInfo(): { connectionString?: string; isHyperdrive: boolean } {
    const cfEnv = env as unknown as {
        HYPERDRIVE?: { connectionString?: string };
        DATABASE_URL?: string;
    };
    if (cfEnv?.HYPERDRIVE?.connectionString) {
        return { connectionString: cfEnv.HYPERDRIVE.connectionString, isHyperdrive: true };
    }
    return {
        connectionString: cfEnv?.DATABASE_URL || process.env.DATABASE_URL,
        isHyperdrive: false,
    };
}

function createPrismaClient() {
    const { connectionString, isHyperdrive } = getConnectionInfo();
    if (!connectionString) {
        console.error("[Prisma] Missing HYPERDRIVE / DATABASE_URL");
    }

    // Hyperdrive terminates TLS internally to Supabase, so disable SSL on the local Worker hop.
    const pool = new Pool({
        connectionString,
        max: 1,
        connectionTimeoutMillis: 10000,
        ssl:
            !isHyperdrive && connectionString && !connectionString.includes("localhost")
                ? { rejectUnauthorized: false }
                : undefined,
    });
    const adapter = new PrismaPg(pool);
    return new WasmPrismaClient({
        adapter,
        log: process.env.NODE_ENV === "development" ? ["query"] : [],
    });
}

// Lazy proxy so PrismaClient is never instantiated at module top-level in workerd
// and TCP sockets are never shared across Cloudflare Worker requests.
export const prisma = new Proxy({} as WasmPrismaClient, {
    get(_target, prop) {
        const client = createPrismaClient();
        const value = Reflect.get(client, prop, client);
        return typeof value === "function" ? value.bind(client) : value;
    },
});
