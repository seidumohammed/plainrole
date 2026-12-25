/** Puts everything the live site needs into .next/standalone. */
import { cpSync, rmSync } from "node:fs";
import { build } from "esbuild";

const out = ".next/standalone";
cpSync(".next/static", `${out}/.next/static`, { recursive: true });
cpSync("drizzle", `${out}/drizzle`, { recursive: true });
// Next.js copies .env as well. Passwords do not belong in a build.
rmSync(`${out}/.env`, { force: true });
await build({
  entryPoints: ["scripts/prepare.ts"],
  outfile: `${out}/prepare.cjs`,
  bundle: true,
  platform: "node",
  target: "node22",
  external: ["pg-native"],
  logLevel: "warning",
});
