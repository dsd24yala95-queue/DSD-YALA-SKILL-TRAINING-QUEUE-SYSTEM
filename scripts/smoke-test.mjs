const BASE_URL = process.env.SMOKE_BASE_URL || "https://dsd-yala-skill-queue.dsd24yala-95.workers.dev";

async function check(name, fn) {
    try {
        await fn();
        console.log(`PASS  ${name}`);
        return true;
    } catch (err) {
        console.error(`FAIL  ${name}: ${err instanceof Error ? err.message : String(err)}`);
        return false;
    }
}

function assert(cond, msg) {
    if (!cond) throw new Error(msg);
}

async function main() {
    console.log(`Running smoke tests against ${BASE_URL}\n`);
    const results = [];

    results.push(
        await check("GET /api/ping -> 200", async () => {
            const res = await fetch(`${BASE_URL}/api/ping`);
            assert(res.status === 200, `expected 200, got ${res.status}`);
        })
    );

    results.push(
        await check("GET /api/system/stats -> 200", async () => {
            const res = await fetch(`${BASE_URL}/api/system/stats`);
            assert(res.status === 200, `expected 200, got ${res.status}`);
            const data = await res.json();
            assert(typeof data.totalMembers === "number", "missing totalMembers");
        })
    );

    results.push(
        await check("GET /api/cron/reminders (no token) -> 401", async () => {
            const res = await fetch(`${BASE_URL}/api/cron/reminders`);
            assert(res.status === 401, `expected 401, got ${res.status}`);
        })
    );

    results.push(
        await check("GET /api/users (unauthenticated) -> 401", async () => {
            const res = await fetch(`${BASE_URL}/api/users`);
            assert(res.status === 401, `expected 401, got ${res.status}`);
        })
    );

    results.push(
        await check("POST /api/notify (unauthenticated) -> 401", async () => {
            const res = await fetch(`${BASE_URL}/api/notify`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ memberId: "test", messageType: "welcome" }),
            });
            assert(res.status === 401, `expected 401, got ${res.status}`);
        })
    );

    results.push(
        await check("POST /api/auth/register (invalid phone/short password) -> 400", async () => {
            const res = await fetch(`${BASE_URL}/api/auth/register`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ phoneNumber: "123", password: "123" }),
            });
            assert(res.status === 400, `expected 400, got ${res.status}`);
        })
    );

    results.push(
        await check("GET /api/tts (>300 chars) -> 400", async () => {
            const longText = "ก".repeat(305);
            const res = await fetch(`${BASE_URL}/api/tts?text=${encodeURIComponent(longText)}`);
            assert(res.status === 400, `expected 400, got ${res.status}`);
        })
    );

    results.push(
        await check("GET /admin (unauthenticated) -> redirects to /login/admin", async () => {
            const res = await fetch(`${BASE_URL}/admin`, { redirect: "manual" });
            assert(
                res.status === 307 || res.status === 302,
                `expected 302/307 redirect, got ${res.status}`
            );
            const loc = res.headers.get("location") || "";
            assert(loc.includes("/login/admin"), `expected redirect to /login/admin, got ${loc}`);
        })
    );

    results.push(
        await check("POST /api/auth/callback/credentials (phone only, no birthDate) -> 401", async () => {
            const res = await fetch(`${BASE_URL}/api/auth/callback/credentials`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ phoneNumber: "0849666536" }),
            });
            assert(res.status === 401 || res.status === 400, `expected 400/401, got ${res.status}`);
        })
    );

    const passed = results.filter(Boolean).length;
    console.log(`\nSummary: ${passed}/${results.length} passed`);
    if (passed !== results.length) {
        process.exit(1);
    }
}

main();
