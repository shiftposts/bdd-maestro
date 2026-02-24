import { mkdirSync, writeFileSync } from "node:fs";
import { glob } from "node:fs/promises";
import { resolve, basename, dirname } from "node:path";
import yaml from "js-yaml";
import type {
  Config,
  ParsedFeature,
  MaestroFlow,
  MaestroCommand,
  UnmatchedStep,
  StepDefinition,
} from "./types.js";
import { parseFeatureFile } from "./parser.js";
import {
  loadStepDefinitions,
  loadDefaultProviders,
  compileSteps,
  matchStep,
  substituteCommands,
} from "./matcher.js";

export interface GenerateResult {
  flows: MaestroFlow[];
  unmatched: UnmatchedStep[];
}

/**
 * Generate Maestro flow files from feature files based on config.
 */
export async function generate(
  config: Config,
  cwd: string = process.cwd()
): Promise<GenerateResult> {
  // Load step definitions
  const allSteps: StepDefinition[] = [];
  if (config.useDefaultProviders) {
    allSteps.push(...(await loadDefaultProviders()));
  }
  if (config.steps.length > 0) {
    allSteps.push(...(await loadStepDefinitions(config.steps, cwd)));
  }

  const compiled = compileSteps(allSteps);

  // Parse feature files
  const features: ParsedFeature[] = [];
  for (const pattern of config.features) {
    for await (const file of glob(pattern, { cwd })) {
      features.push(parseFeatureFile(resolve(cwd, file)));
    }
  }

  const flows: MaestroFlow[] = [];
  const unmatched: UnmatchedStep[] = [];

  for (const feature of features) {
    for (const scenario of feature.scenarios) {
      const commands: MaestroCommand[] = [];
      let hasUnmatched = false;

      for (const step of scenario.steps) {
        const result = matchStep(step.text, compiled);
        if (result) {
          commands.push(
            ...substituteCommands(result.definition.maestro, result.captures)
          );
        } else {
          unmatched.push({
            file: feature.file,
            line: step.line,
            text: step.text,
          });
          hasUnmatched = true;
        }
      }

      if (hasUnmatched) continue;

      const tags =
        scenario.tags.length > 0 ? scenario.tags : undefined;

      flows.push({
        fileName: sanitizeFileName(scenario.name),
        appId: config.appId,
        tags,
        commands,
      });
    }
  }

  return { flows, unmatched };
}

/**
 * Write generated flows to disk.
 */
export function writeFlows(
  flows: MaestroFlow[],
  outputDir: string,
  cwd: string = process.cwd()
): string[] {
  const outPath = resolve(cwd, outputDir);
  mkdirSync(outPath, { recursive: true });

  const written: string[] = [];
  for (const flow of flows) {
    const filePath = resolve(outPath, `${flow.fileName}.yaml`);
    const content = serializeFlow(flow);
    mkdirSync(dirname(filePath), { recursive: true });
    writeFileSync(filePath, content, "utf-8");
    written.push(filePath);
  }
  return written;
}

function serializeFlow(flow: MaestroFlow): string {
  const parts: string[] = [];

  // Front matter
  const frontMatter: Record<string, unknown> = {};
  if (flow.appId) frontMatter.appId = flow.appId;
  if (flow.tags) frontMatter.tags = flow.tags;

  if (Object.keys(frontMatter).length > 0) {
    parts.push(
      yaml.dump(frontMatter, { lineWidth: -1, quotingType: '"' }).trimEnd()
    );
    parts.push("---");
  }

  // Commands
  parts.push(
    yaml.dump(flow.commands, { lineWidth: -1, quotingType: '"' }).trimEnd()
  );

  return parts.join("\n") + "\n";
}

function sanitizeFileName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
