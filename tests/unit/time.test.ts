import { describe, expect, it } from "vitest";
import { localToUtc, minutesToTime, timeToMinutes, utcToLocalInput } from "@/shared/utils/time";

describe("time helpers", () => {
  it("converts local wall time to UTC for zones without DST", () => {
    expect(localToUtc("2030-01-01T08:00", "America/Manaus")?.toISOString()).toBe("2030-01-01T12:00:00.000Z");
    expect(localToUtc("2030-01-01T08:00", "America/Rio_Branco")?.toISOString()).toBe("2030-01-01T13:00:00.000Z");
  });

  it("follows daylight saving rules", () => {
    expect(localToUtc("2030-01-15T12:00", "America/New_York")?.toISOString()).toBe("2030-01-15T17:00:00.000Z");
    expect(localToUtc("2030-07-15T12:00", "America/New_York")?.toISOString()).toBe("2030-07-15T16:00:00.000Z");
  });

  it("round trips through a local input value", () => {
    const utc = new Date("2030-03-10T23:30:00Z");
    for (const tz of ["America/Manaus", "America/Sao_Paulo", "America/New_York"]) {
      expect(localToUtc(utcToLocalInput(utc, tz), tz)?.toISOString()).toBe(utc.toISOString());
    }
    expect(utcToLocalInput(new Date("2030-01-01T12:00:00Z"), "America/Manaus")).toBe("2030-01-01T08:00");
  });

  it("rejects malformed input", () => {
    expect(localToUtc("2030-01-01 08:00", "America/Manaus")).toBeNull();
    expect(localToUtc("", "America/Manaus")).toBeNull();
  });

  it("converts minutes of the day", () => {
    expect(minutesToTime(510)).toBe("08:30");
    expect(minutesToTime(1440)).toBe("24:00");
    expect(timeToMinutes("22:00")).toBe(1320);
    expect(timeToMinutes("24:00")).toBe(1440);
    expect(timeToMinutes("24:30")).toBeNull();
    expect(timeToMinutes("8:00")).toBeNull();
  });
});
