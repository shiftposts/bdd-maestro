import {
  GherkinClassicTokenMatcher,
  Parser,
  AstBuilder,
} from "@cucumber/gherkin";
import { IdGenerator } from "@cucumber/messages";
import { readFileSync } from "node:fs";
import type { ParsedFeature, ParsedScenario, ParsedStep } from "./types.js";

const newId = IdGenerator.uuid();

export function parseFeatureFile(filePath: string): ParsedFeature {
  const content = readFileSync(filePath, "utf-8");
  return parseFeatureContent(content, filePath);
}

export function parseFeatureContent(
  content: string,
  filePath: string = "<inline>"
): ParsedFeature {
  const builder = new AstBuilder(newId);
  const matcher = new GherkinClassicTokenMatcher();
  const parser = new Parser(builder, matcher);
  const doc = parser.parse(content);

  const feature = doc.feature;
  if (!feature) {
    return { name: "", tags: [], file: filePath, scenarios: [] };
  }

  const featureTags = feature.tags.map((t) => t.name.replace(/^@/, ""));

  // Extract background steps
  const backgroundSteps: ParsedStep[] = [];
  for (const child of feature.children) {
    if (child.background) {
      for (const step of child.background.steps) {
        backgroundSteps.push({
          keyword: step.keyword.trim(),
          text: step.text.trim(),
          line: step.location.line,
        });
      }
    }
  }

  const scenarios: ParsedScenario[] = [];

  for (const child of feature.children) {
    if (!child.scenario) continue;
    const sc = child.scenario;
    const scenarioTags = sc.tags.map((t) => t.name.replace(/^@/, ""));
    const allTags = [...featureTags, ...scenarioTags];

    const baseSteps: ParsedStep[] = sc.steps.map((step) => ({
      keyword: step.keyword.trim(),
      text: step.text.trim(),
      line: step.location.line,
    }));

    if (sc.examples.length > 0) {
      // Scenario Outline — expand for each examples row
      for (const example of sc.examples) {
        const header = example.tableHeader;
        if (!header) continue;
        const columns = header.cells.map((c) => c.value);

        for (const row of example.tableBody) {
          const values = row.cells.map((c) => c.value);
          const substitutions = new Map<string, string>();
          columns.forEach((col, i) => substitutions.set(col, values[i]));

          const label = columns.map((c) => substitutions.get(c)).join(", ");
          const expandedSteps: ParsedStep[] = baseSteps.map((step) => ({
            ...step,
            text: substituteOutlinePlaceholders(step.text, substitutions),
          }));

          scenarios.push({
            name: `${sc.name} (${label})`,
            tags: allTags,
            steps: [...backgroundSteps, ...expandedSteps],
          });
        }
      }
    } else {
      scenarios.push({
        name: sc.name,
        tags: allTags,
        steps: [...backgroundSteps, ...baseSteps],
      });
    }
  }

  return {
    name: feature.name,
    tags: featureTags,
    file: filePath,
    scenarios,
  };
}

function substituteOutlinePlaceholders(
  text: string,
  substitutions: Map<string, string>
): string {
  return text.replace(/<([^>]+)>/g, (_, key) => substitutions.get(key) ?? _);
}
