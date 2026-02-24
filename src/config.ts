import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import yaml from "js-yaml";
import type { Config } from "./types.js";

const CONFIG_FILE = "bdd-maestro.config.yaml";

const DEFAULTS: Config = {
  features: ["features/**/*.feature"],
  steps: [],
  outputDir: "maestro/flows",
  useDefaultProviders: true,
};

export function loadConfig(cwd: string = process.cwd()): Config {
  const configPath = resolve(cwd, CONFIG_FILE);
  let raw: Record<string, unknown> = {};

  try {
    const content = readFileSync(configPath, "utf-8");
    raw = (yaml.load(content) as Record<string, unknown>) ?? {};
  } catch (err: unknown) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
      throw err;
    }
    // No config file — use defaults
  }

  return {
    appId: typeof raw.appId === "string" ? raw.appId : DEFAULTS.appId,
    features: Array.isArray(raw.features) ? raw.features : DEFAULTS.features,
    steps: Array.isArray(raw.steps) ? raw.steps : DEFAULTS.steps,
    outputDir:
      typeof raw.outputDir === "string" ? raw.outputDir : DEFAULTS.outputDir,
    useDefaultProviders:
      typeof raw.useDefaultProviders === "boolean"
        ? raw.useDefaultProviders
        : DEFAULTS.useDefaultProviders,
  };
}
