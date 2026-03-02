import { execSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";

const INSTALL_URL = "https://get.maestro.mobile.dev";

/**
 * Resolve the path to the maestro binary.
 * Checks PATH first, then ~/.maestro/bin/maestro,
 * and auto-installs if not found.
 */
export function resolveMaestro(): string {
  // Check PATH
  const which = spawnSync("which", ["maestro"], { encoding: "utf-8" });
  if (which.status === 0) {
    return which.stdout.trim();
  }

  // Check ~/.maestro/bin/maestro
  const homePath = join(homedir(), ".maestro", "bin", "maestro");
  if (existsSync(homePath)) {
    return homePath;
  }

  // Auto-install
  console.log("Maestro not found. Installing...");
  execSync(`curl -Ls "${INSTALL_URL}" | bash`, {
    stdio: "inherit",
  });

  if (existsSync(homePath)) {
    return homePath;
  }

  throw new Error("Failed to install Maestro");
}
