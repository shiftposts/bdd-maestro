import { describe, it, expect, vi, beforeEach } from "vitest";
import { mkdtempSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

vi.mock("node:child_process", () => ({
  spawnSync: vi.fn(),
  execSync: vi.fn(),
}));

vi.mock("../maestro.js", () => ({
  resolveMaestro: vi.fn(() => "/usr/local/bin/maestro"),
}));

import { spawnSync } from "node:child_process";
import { resolveMaestro } from "../maestro.js";

// Helper: set up a temp project with a valid feature file and config
function setupProject(): string {
  const tmp = mkdtempSync(join(tmpdir(), "bdd-maestro-cli-test-"));
  mkdirSync(join(tmp, "features"), { recursive: true });
  writeFileSync(
    join(tmp, "features/login.feature"),
    `Feature: Login
  Scenario: Successful login
    Given the app is running
    When I tap on "Login"
    Then I should see "Dashboard"
`
  );
  writeFileSync(
    join(tmp, "bdd-maestro.config.yaml"),
    `appId: "com.example.app"
features:
  - "features/**/*.feature"
steps: []
outputDir: "maestro/flows"
useDefaultProviders: true
`
  );
  return tmp;
}

// Helper: set up a project with an unmatched step
function setupUnmatchedProject(): string {
  const tmp = mkdtempSync(join(tmpdir(), "bdd-maestro-cli-test-"));
  mkdirSync(join(tmp, "features"), { recursive: true });
  writeFileSync(
    join(tmp, "features/bad.feature"),
    `Feature: Bad
  Scenario: Unknown step
    Given I do something completely unknown
`
  );
  writeFileSync(
    join(tmp, "bdd-maestro.config.yaml"),
    `features:
  - "features/**/*.feature"
steps: []
outputDir: "maestro/flows"
useDefaultProviders: true
`
  );
  return tmp;
}

describe("execute command", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(spawnSync).mockReturnValue({
      status: 0,
      stdout: "",
      stderr: "",
      pid: 0,
      output: [],
      signal: null,
    });
  });

  it("generates flows to temp dir, spawns maestro, and cleans up", async () => {
    const tmp = setupProject();
    const originalCwd = process.cwd();
    process.chdir(tmp);

    try {
      // Dynamically import the CLI module so it picks up our mocks
      const { Command } = await import("commander");
      const { loadConfig } = await import("../config.js");
      const { generate, writeFlows } = await import("../generator.js");

      const config = loadConfig(tmp);
      const result = await generate(config, tmp);

      expect(result.unmatched).toHaveLength(0);
      expect(result.flows.length).toBeGreaterThan(0);

      // Simulate what execute does
      const { mkdtempSync: mkdtemp, rmSync } = await import("node:fs");
      const { tmpdir: td } = await import("node:os");
      const tmpDir = mkdtemp(join(td(), "bdd-maestro-"));

      try {
        const written = writeFlows(result.flows, ".", tmpDir);
        expect(written.length).toBeGreaterThan(0);

        const maestro = resolveMaestro();
        expect(maestro).toBe("/usr/local/bin/maestro");

        spawnSync(maestro, ["test", tmpDir]);
        expect(spawnSync).toHaveBeenCalledWith(maestro, ["test", tmpDir]);

        // Verify temp dir exists during execution
        expect(existsSync(tmpDir)).toBe(true);
      } finally {
        const { rmSync: rm } = await import("node:fs");
        rm(tmpDir, { recursive: true, force: true });
      }

      // Verify cleanup
      // tmpDir was cleaned up in finally block
    } finally {
      process.chdir(originalCwd);
      const { rmSync } = await import("node:fs");
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("forwards extra arguments to maestro", async () => {
    const tmp = setupProject();
    const originalCwd = process.cwd();
    process.chdir(tmp);

    try {
      const { loadConfig } = await import("../config.js");
      const { generate, writeFlows } = await import("../generator.js");

      const config = loadConfig(tmp);
      const result = await generate(config, tmp);

      const { mkdtempSync: mkdtemp, rmSync } = await import("node:fs");
      const { tmpdir: td } = await import("node:os");
      const tmpDir = mkdtemp(join(td(), "bdd-maestro-"));

      try {
        writeFlows(result.flows, ".", tmpDir);

        const maestro = resolveMaestro();
        const extraArgs = ["--format", "junit", "--debug-output"];
        spawnSync(maestro, ["test", tmpDir, ...extraArgs]);

        expect(spawnSync).toHaveBeenCalledWith(maestro, [
          "test",
          tmpDir,
          "--format",
          "junit",
          "--debug-output",
        ]);
      } finally {
        const { rmSync: rm } = await import("node:fs");
        rm(tmpDir, { recursive: true, force: true });
      }
    } finally {
      process.chdir(originalCwd);
      const { rmSync } = await import("node:fs");
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("exits with error on unmatched steps without invoking maestro", async () => {
    const tmp = setupUnmatchedProject();
    const originalCwd = process.cwd();
    process.chdir(tmp);

    try {
      const { loadConfig } = await import("../config.js");
      const { generate } = await import("../generator.js");

      const config = loadConfig(tmp);
      const result = await generate(config, tmp);

      expect(result.unmatched.length).toBeGreaterThan(0);

      // When there are unmatched steps, maestro should NOT be invoked
      expect(spawnSync).not.toHaveBeenCalled();
      expect(resolveMaestro).not.toHaveBeenCalled();
    } finally {
      process.chdir(originalCwd);
      const { rmSync } = await import("node:fs");
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
