import { PrismaClient as EdgePrismaClient } from "@prisma/client/edge";
import { withAccelerate } from "@prisma/extension-accelerate";
import { PrismaClient as WasmPrismaClient } from "@prisma/client/wasm";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { env } from "cloudflare:workers";

function getConnectionString(): string | undefined {
    const cfEnv = env as unknown as {
        PRISMA_ACCELERATE_URL?: string;
        HYPERDRIVE?: { connectionString?: string };
        DATABASE_URL?: string;
    };
    return (
        cfEnv?.PRISMA_ACCELERATE_URL ||
        process.env.PRISMA_ACCELERATE_URL ||
        cfEnv?.HYPERDRIVE?.connectionString ||
        cfEnv?.DATABASE_URL ||
        process.env.DATABASE_URL
    );
}

function createPrismaClient() {
    const connectionString = getConnectionString();
    if (!connectionString) {
        console.error("[Prisma] Missing PRISMA_ACCELERATE_URL / DATABASE_URL");
    }

    // Use Prisma Accelerate over HTTPS when prisma:// or prisma+postgres:// URL is configured
    if (connectionString && (connectionString.startsWith("prisma://") || connectionString.startsWith("prisma+postgres://"))) {
        return new EdgePrismaClient({
            datasourceUrl: connectionString,
        }).$extends(withAccelerate()) as unknown as WasmPrismaClient;
    }

    // Fallback to pg driver adapter (e.g. Hyperdrive or direct PostgreSQL)
    const pool = new Pool({
        connectionString,
        max: 1,
        ssl: connectionString && !connectionString.includes("localhost")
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
export const prisma = new Proxy({} as WasmPrismaClient, {
    get(_target, prop) {
        const client = createPrismaClient();
        const value = Reflect.get(client, prop, client);
        return typeof value === "function" ? value.bind(client) : value;
    },
});
