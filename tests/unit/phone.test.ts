import { describe, expect, it } from "vitest";
import { normalizeBrazilianMobile } from "@/shared/utils/phone";

describe("normalizeBrazilianMobile", () => {
  it.each([
    ["(68) 99999-1234", "+5568999991234"],
    ["68999991234", "+5568999991234"],
    ["+55 68 99999-1234", "+5568999991234"],
    ["5568999991234", "+5568999991234"],
  ])("normalizes %s", (input, expected) => {
    expect(normalizeBrazilianMobile(input)).toBe(expected);
  });

  it.each(["", "abc", "6832221234", "(68) 9999-1234", "0699991234", "+1 415 555 2671", "689999912345"])(
    "rejects %s",
    (input) => {
      expect(normalizeBrazilianMobile(input)).toBeNull();
    },
  );
});
