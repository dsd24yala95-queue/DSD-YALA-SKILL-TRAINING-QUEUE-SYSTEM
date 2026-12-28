import fs from "node:fs";
import path from "node:path";

const rootDir = process.cwd();
const now = new Date();
const pad = (n) => String(n).padStart(2, "0");
const version = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}-${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`;

const versionJsonPath = path.join(rootDir, "public", "version.json");
const swPath = path.join(rootDir, "public", "sw.js");

const payload = {
  version,
  builtAt: now.toISOString(),
};
fs.writeFileSync(versionJsonPath, JSON.stringify(payload, null, 2) + "\n", "utf8");

if (fs.existsSync(swPath)) {
  const swContent = fs.readFileSync(swPath, "utf8");
  const updated = swContent.replace(
    /const CACHE_NAME = ['"`][^'"`]+['"`];/,
    `const CACHE_NAME = 'dsd-yala-pwa-${version}';`
  );
  if (updated !== swContent) {
    fs.writeFileSync(swPath, updated, "utf8");
  }
}

console.log(`[PWA] Stamped version ${version} into public/version.json and public/sw.js`);
