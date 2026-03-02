#!/usr/bin/env node
import { Command } from "commander";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { loadConfig } from "./config.js";
import { generate, writeFlows } from "./generator.js";
import { startWatcher } from "./watcher.js";
import { resolveMaestro } from "./maestro.js";

const program = new Command();

program
  .name("bdd-maestro")
  .description(
    "Convert Gherkin .feature files into Maestro YAML flow files"
  )
  .version("0.1.0")
  .enablePositionalOptions();

program
  .command("generate")
  .description("Parse feature files and generate Maestro YAML flows")
  .action(async () => {
    const config = loadConfig();
    const result = await generate(config);

    if (result.unmatched.length > 0) {
      console.warn(`\n${result.unmatched.length} unmatched step(s):`);
      for (const u of result.unmatched) {
        console.warn(`  ${u.file}:${u.line} — ${u.text}`);
      }
    }

    const written = writeFlows(result.flows, config.outputDir);
    console.log(`Generated ${written.length} flow(s).`);

    if (result.unmatched.length > 0) {
      process.exitCode = 1;
    }
  });

program
  .command("watch")
  .description("Watch for changes and regenerate flows")
  .action(async () => {
    const config = loadConfig();

    // Initial generation
    const result = await generate(config);
    if (result.unmatched.length > 0) {
      console.warn(`\n${result.unmatched.length} unmatched step(s):`);
      for (const u of result.unmatched) {
        console.warn(`  ${u.file}:${u.line} — ${u.text}`);
      }
    }
    const written = writeFlows(result.flows, config.outputDir);
    console.log(`Generated ${written.length} flow(s).`);

    console.log("\nWatching for changes...");
    const watcher = startWatcher(config);

    process.on("SIGINT", async () => {
      await watcher.close();
      process.exit(0);
    });
  });

program
  .command("init")
  .description("Scaffold config and example files")
  .action(() => {
    const cwd = process.cwd();

    // Config
    const configContent = `appId: "com.example.myapp"
features:
  - "features/**/*.feature"
steps:
  - "steps/**/*.yaml"
outputDir: "maestro/flows"
useDefaultProviders: true
`;
    writeFileSync(resolve(cwd, "bdd-maestro.config.yaml"), configContent);
    console.log("Created bdd-maestro.config.yaml");

    // Example feature
    mkdirSync(resolve(cwd, "features"), { recursive: true });
    const featureContent = `Feature: Login
  @smoke
  Scenario: Successful login
    Given the app is running
    When I tap on "Login"
    And I enter "admin" into "Username"
    And I enter "password123" into "Password"
    And I tap on "Submit"
    Then I should see "Dashboard"
`;
    writeFileSync(resolve(cwd, "features/login.feature"), featureContent);
    console.log("Created features/login.feature");

    // Steps directory
    mkdirSync(resolve(cwd, "steps"), { recursive: true });
    const stepsContent = `# Custom step definitions
# These override or extend the built-in providers.
steps: []
`;
    writeFileSync(resolve(cwd, "steps/custom.yaml"), stepsContent);
    console.log("Created steps/custom.yaml");

    // Output directory
    mkdirSync(resolve(cwd, "maestro/flows"), { recursive: true });
    console.log("Created maestro/flows/");

    console.log("\nRun 'bdd-maestro generate' to create Maestro flows.");
  });

program
  .command("execute")
  .description("Generate flows and run them with Maestro")
  .passThroughOptions()
  .allowUnknownOption()
  .argument("[args...]", "Extra arguments forwarded to maestro")
  .action(async (extraArgs: string[]) => {
    const config = loadConfig();
    const result = await generate(config);

    if (result.unmatched.length > 0) {
      console.warn(`\n${result.unmatched.length} unmatched step(s):`);
      for (const u of result.unmatched) {
        console.warn(`  ${u.file}:${u.line} — ${u.text}`);
      }
      process.exitCode = 1;
      return;
    }

    const tmpDir = mkdtempSync(join(tmpdir(), "bdd-maestro-"));
    try {
      writeFlows(result.flows, ".", tmpDir);
      console.log(
        `Generated ${result.flows.length} flow(s) to temp directory.`
      );

      const maestro = resolveMaestro();
      const child = spawnSync(maestro, ["test", tmpDir, ...extraArgs], {
        stdio: "inherit",
      });
      process.exitCode = child.status ?? 1;
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });

program.parse();
