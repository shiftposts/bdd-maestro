import { readFileSync } from "node:fs";
import { glob } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import yaml from "js-yaml";
import type {
  StepDefinition,
  MatchResult,
  MaestroCommand,
} from "./types.js";

interface CompiledStep {
  definition: StepDefinition;
  regex: RegExp;
  placeholders: string[];
}

interface StepFile {
  steps: StepDefinition[];
}

/**
 * Load step definitions from YAML files.
 */
export async function loadStepDefinitions(
  patterns: string[],
  cwd: string = process.cwd()
): Promise<StepDefinition[]> {
  const steps: StepDefinition[] = [];
  for (const pattern of patterns) {
    for await (const file of glob(pattern, { cwd })) {
      const filePath = resolve(cwd, file);
      const content = readFileSync(filePath, "utf-8");
      const parsed = yaml.load(content) as StepFile;
      if (parsed?.steps) {
        steps.push(...parsed.steps);
      }
    }
  }
  return steps;
}

/**
 * Load the built-in default provider step definitions.
 */
export async function loadDefaultProviders(): Promise<StepDefinition[]> {
  const thisDir = dirname(fileURLToPath(import.meta.url));
  const providersDir = resolve(thisDir, "providers");
  return loadStepDefinitions(["*.yaml"], providersDir);
}

/**
 * Compile a list of step definitions into matchers.
 * Later definitions take priority (they appear later in the array and
 * are checked first).
 */
export function compileSteps(definitions: StepDefinition[]): CompiledStep[] {
  return definitions.map((def) => {
    const placeholders: string[] = [];
    const regexStr = def.pattern.replace(
      /\{([^}]+)\}/g,
      (_match, name: string) => {
        placeholders.push(name);
        // Match quoted or unquoted values
        return `"?(.+?)"?`;
      }
    );
    return {
      definition: def,
      regex: new RegExp(`^${regexStr}$`),
      placeholders,
    };
  });
}

/**
 * Strip Gherkin keyword prefix from step text.
 */
function stripKeyword(text: string): string {
  return text.replace(
    /^(Given|When|Then|And|But|\*)\s+/i,
    ""
  );
}

/**
 * Match a step's text against compiled step definitions.
 * Later definitions (user overrides) take priority.
 */
export function matchStep(
  text: string,
  compiled: CompiledStep[]
): MatchResult | null {
  const stripped = stripKeyword(text);

  // Search in reverse so later definitions (overrides) take priority
  for (let i = compiled.length - 1; i >= 0; i--) {
    const step = compiled[i];
    const match = step.regex.exec(stripped);
    if (match) {
      const captures: Record<string, string> = {};
      step.placeholders.forEach((name, idx) => {
        captures[name] = match[idx + 1];
      });
      return { definition: step.definition, captures };
    }
  }
  return null;
}

/**
 * Substitute captured placeholders into Maestro commands.
 */
export function substituteCommands(
  commands: MaestroCommand[],
  captures: Record<string, string>
): MaestroCommand[] {
  return commands.map((cmd) => substituteValue(cmd, captures));
}

function substituteValue(value: unknown, captures: Record<string, string>): any {
  if (typeof value === "string") {
    return value.replace(/\{([^}]+)\}/g, (_, key) => captures[key] ?? _);
  }
  if (Array.isArray(value)) {
    return value.map((v) => substituteValue(v, captures));
  }
  if (value !== null && typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      result[k] = substituteValue(v, captures);
    }
    return result;
  }
  return value;
}
