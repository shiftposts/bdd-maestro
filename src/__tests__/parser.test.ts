import { describe, it, expect } from "vitest";
import { parseFeatureContent } from "../parser.js";

describe("parseFeatureContent", () => {
  it("parses a simple scenario", () => {
    const content = `
Feature: Login
  Scenario: Successful login
    Given the app is running
    When I tap on "Login"
    Then I should see "Dashboard"
`;
    const result = parseFeatureContent(content);
    expect(result.name).toBe("Login");
    expect(result.scenarios).toHaveLength(1);
    expect(result.scenarios[0].name).toBe("Successful login");
    expect(result.scenarios[0].steps).toHaveLength(3);
    expect(result.scenarios[0].steps[0].text).toBe("the app is running");
    expect(result.scenarios[0].steps[0].keyword).toBe("Given");
  });

  it("parses tags", () => {
    const content = `
@regression
Feature: Login
  @smoke
  Scenario: Successful login
    Given the app is running
`;
    const result = parseFeatureContent(content);
    expect(result.tags).toEqual(["regression"]);
    expect(result.scenarios[0].tags).toEqual(["regression", "smoke"]);
  });

  it("prepends background steps to scenarios", () => {
    const content = `
Feature: Login
  Background:
    Given the app is running

  Scenario: Login
    When I tap on "Login"

  Scenario: Register
    When I tap on "Register"
`;
    const result = parseFeatureContent(content);
    expect(result.scenarios).toHaveLength(2);
    // Both scenarios should start with the background step
    expect(result.scenarios[0].steps[0].text).toBe("the app is running");
    expect(result.scenarios[0].steps[1].text).toBe('I tap on "Login"');
    expect(result.scenarios[1].steps[0].text).toBe("the app is running");
    expect(result.scenarios[1].steps[1].text).toBe('I tap on "Register"');
  });

  it("expands Scenario Outlines", () => {
    const content = `
Feature: Login
  Scenario Outline: Login with <username>
    Given the app is running
    When I enter "<username>" into "Username"
    And I enter "<password>" into "Password"

    Examples:
      | username | password |
      | admin    | pass123  |
      | user     | pass456  |
`;
    const result = parseFeatureContent(content);
    expect(result.scenarios).toHaveLength(2);
    expect(result.scenarios[0].name).toBe(
      "Login with <username> (admin, pass123)"
    );
    expect(result.scenarios[0].steps[1].text).toBe(
      'I enter "admin" into "Username"'
    );
    expect(result.scenarios[1].name).toBe(
      "Login with <username> (user, pass456)"
    );
    expect(result.scenarios[1].steps[1].text).toBe(
      'I enter "user" into "Username"'
    );
  });

  it("handles empty feature", () => {
    const content = `Feature: Empty`;
    const result = parseFeatureContent(content);
    expect(result.name).toBe("Empty");
    expect(result.scenarios).toHaveLength(0);
  });
});
