// npm can drop files for other systems when it updates package-lock.json
// beside an existing node_modules (npm/cli issue 4828). This makes the lock
// file in an empty folder, which avoids that. Run it after changing packages,
// then run "npm ci".
import { execSync } from "node:child_process";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const folder = mkdtempSync(join(tmpdir(), "plainrole-lock-"));
cpSync("package.json", join(folder, "package.json"));
execSync("npm install --package-lock-only --prefer-offline --no-audit", {
  cwd: folder,
  stdio: "inherit",
});
cpSync(join(folder, "package-lock.json"), "package-lock.json");
rmSync(folder, { recursive: true });
