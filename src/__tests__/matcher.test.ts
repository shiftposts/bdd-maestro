import { describe, it, expect } from "vitest";
import {
  compileSteps,
  matchStep,
  substituteCommands,
} from "../matcher.js";
import type { StepDefinition } from "../types.js";

describe("compileSteps", () => {
  it("compiles a simple pattern", () => {
    const defs: StepDefinition[] = [
      { pattern: "I tap on {element}", maestro: [{ tapOn: "{element}" }] },
    ];
    const compiled = compileSteps(defs);
    expect(compiled).toHaveLength(1);
    expect(compiled[0].placeholders).toEqual(["element"]);
  });

  it("compiles multiple placeholders", () => {
    const defs: StepDefinition[] = [
      {
        pattern: "I enter {text} into {field}",
        maestro: [{ tapOn: "{field}" }, { inputText: "{text}" }],
      },
    ];
    const compiled = compileSteps(defs);
    expect(compiled[0].placeholders).toEqual(["text", "field"]);
  });
});

describe("matchStep", () => {
  const defs: StepDefinition[] = [
    { pattern: "I tap on {element}", maestro: [{ tapOn: "{element}" }] },
    {
      pattern: "I enter {text} into {field}",
      maestro: [{ tapOn: "{field}" }, { inputText: "{text}" }],
    },
    { pattern: "I go back", maestro: ["back"] },
  ];
  const compiled = compileSteps(defs);

  it("matches a step with keyword stripped", () => {
    const result = matchStep("When I tap on Login", compiled);
    expect(result).not.toBeNull();
    expect(result!.captures).toEqual({ element: "Login" });
  });

  it("matches a step with quoted value", () => {
    const result = matchStep('When I tap on "Login"', compiled);
    expect(result).not.toBeNull();
    expect(result!.captures).toEqual({ element: "Login" });
  });

  it("matches multiple placeholders", () => {
    const result = matchStep(
      'And I enter "admin" into "Username"',
      compiled
    );
    expect(result).not.toBeNull();
    expect(result!.captures).toEqual({ text: "admin", field: "Username" });
  });

  it("matches a no-placeholder step", () => {
    const result = matchStep("Then I go back", compiled);
    expect(result).not.toBeNull();
  });

  it("returns null for unmatched steps", () => {
    const result = matchStep("When I do something unknown", compiled);
    expect(result).toBeNull();
  });

  it("strips Given/When/Then/And/But keywords", () => {
    for (const keyword of ["Given", "When", "Then", "And", "But"]) {
      const result = matchStep(`${keyword} I go back`, compiled);
      expect(result).not.toBeNull();
    }
  });

  it("later definitions take priority", () => {
    const overrideDefs: StepDefinition[] = [
      { pattern: "I tap on {element}", maestro: [{ tapOn: "{element}" }] },
      {
        pattern: "I tap on {element}",
        maestro: [{ customTap: "{element}" }],
      },
    ];
    const overrideCompiled = compileSteps(overrideDefs);
    const result = matchStep("When I tap on Login", overrideCompiled);
    expect(result).not.toBeNull();
    expect(result!.definition.maestro).toEqual([{ customTap: "{element}" }]);
  });
});

describe("substituteCommands", () => {
  it("substitutes placeholders in string values", () => {
    const result = substituteCommands(
      [{ tapOn: "{element}" }],
      { element: "Login" }
    );
    expect(result).toEqual([{ tapOn: "Login" }]);
  });

  it("substitutes placeholders in nested objects", () => {
    const result = substituteCommands(
      [{ scrollUntilVisible: { element: "{el}", direction: "DOWN" } }],
      { el: "Submit" }
    );
    expect(result).toEqual([
      { scrollUntilVisible: { element: "Submit", direction: "DOWN" } },
    ]);
  });

  it("leaves non-placeholder strings unchanged", () => {
    const result = substituteCommands(["back"], {});
    expect(result).toEqual(["back"]);
  });
});
