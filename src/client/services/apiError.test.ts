import { describe, expect, test } from "bun:test";
import { apiErrorMessage } from "./apiError";

describe("apiErrorMessage", () => {
  test("uses the { error } field of domain errors", () => {
    expect(apiErrorMessage({ error: "Vein not found" })).toBe("Vein not found");
  });

  test("unwraps a JSON validation message", () => {
    const message = JSON.stringify({
      type: "validation",
      summary: "Expected string length greater or equal to 1",
    });
    expect(apiErrorMessage({ type: "validation", message })).toBe(
      "Expected string length greater or equal to 1",
    );
  });

  test("passes plain strings and falls back otherwise", () => {
    expect(apiErrorMessage("Nope")).toBe("Nope");
    expect(apiErrorMessage(null)).toMatch(/went wrong/);
  });
});
