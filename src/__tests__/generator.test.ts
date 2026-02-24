import { describe, it, expect } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { generate, writeFlows } from "../generator.js";
import type { Config, MaestroFlow } from "../types.js";

describe("generate", () => {
  it("generates flows from feature files", async () => {
    const tmp = mkdtempSync(join(tmpdir(), "bdd-maestro-test-"));
    try {
      // Write a feature file
      const { writeFileSync, mkdirSync } = await import("node:fs");
      mkdirSync(join(tmp, "features"), { recursive: true });
      writeFileSync(
        join(tmp, "features/login.feature"),
        `Feature: Login
  @smoke
  Scenario: Successful login
    Given the app is running
    When I tap on "Login"
    Then I should see "Dashboard"
`
      );

      const config: Config = {
        appId: "com.example.app",
        features: ["features/**/*.feature"],
        steps: [],
        outputDir: "output",
        useDefaultProviders: true,
      };

      const result = await generate(config, tmp);
      expect(result.unmatched).toHaveLength(0);
      expect(result.flows).toHaveLength(1);
      expect(result.flows[0].appId).toBe("com.example.app");
      expect(result.flows[0].tags).toEqual(["smoke"]);
      expect(result.flows[0].commands).toEqual([
        "launchApp",
        { tapOn: "Login" },
        { assertVisible: "Dashboard" },
      ]);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it("reports unmatched steps", async () => {
    const tmp = mkdtempSync(join(tmpdir(), "bdd-maestro-test-"));
    try {
      const { writeFileSync, mkdirSync } = await import("node:fs");
      mkdirSync(join(tmp, "features"), { recursive: true });
      writeFileSync(
        join(tmp, "features/test.feature"),
        `Feature: Test
  Scenario: Unknown step
    Given I do something completely unknown
`
      );

      const config: Config = {
        features: ["features/**/*.feature"],
        steps: [],
        outputDir: "output",
        useDefaultProviders: true,
      };

      const result = await generate(config, tmp);
      expect(result.unmatched).toHaveLength(1);
      expect(result.unmatched[0].text).toBe(
        "I do something completely unknown"
      );
      expect(result.flows).toHaveLength(0);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

describe("writeFlows", () => {
  it("writes flow files to disk", () => {
    const tmp = mkdtempSync(join(tmpdir(), "bdd-maestro-write-"));
    try {
      const flows: MaestroFlow[] = [
        {
          fileName: "login-test",
          appId: "com.example.app",
          tags: ["smoke"],
          commands: ["launchApp", { tapOn: "Login" }],
        },
      ];

      const written = writeFlows(flows, "flows", tmp);
      expect(written).toHaveLength(1);

      const content = readFileSync(written[0], "utf-8");
      expect(content).toContain("appId:");
      expect(content).toContain("launchApp");
      expect(content).toContain("tapOn:");
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
