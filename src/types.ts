/**
 * A step definition mapping a Gherkin step pattern to Maestro commands.
 */
export interface StepDefinition {
  pattern: string;
  maestro: MaestroCommand[];
}

/**
 * A single Maestro command. Can be a simple string (e.g. "launchApp")
 * or an object with a command key and value.
 */
export type MaestroCommand = string | Record<string, unknown>;

/**
 * A parsed Gherkin step with its source location.
 */
export interface ParsedStep {
  keyword: string;
  text: string;
  line: number;
}

/**
 * A parsed scenario (already expanded for Scenario Outlines).
 */
export interface ParsedScenario {
  name: string;
  tags: string[];
  steps: ParsedStep[];
}

/**
 * A parsed feature file containing scenarios.
 */
export interface ParsedFeature {
  name: string;
  tags: string[];
  file: string;
  scenarios: ParsedScenario[];
}

/**
 * A generated Maestro flow ready to be written as YAML.
 */
export interface MaestroFlow {
  fileName: string;
  appId?: string;
  tags?: string[];
  commands: MaestroCommand[];
}

/**
 * Configuration for bdd-maestro.
 */
export interface Config {
  appId?: string;
  features: string[];
  steps: string[];
  outputDir: string;
  useDefaultProviders: boolean;
}

/**
 * Result of matching a step against step definitions.
 */
export interface MatchResult {
  definition: StepDefinition;
  captures: Record<string, string>;
}

/**
 * An unmatched step with context for error reporting.
 */
export interface UnmatchedStep {
  file: string;
  line: number;
  text: string;
}
