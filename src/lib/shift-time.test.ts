import { describe, expect, it } from "vitest";
import {
  APP_TIME_ZONE,
  appZoneDay,
  appZoneToday,
  clockMinutes,
  dateKeyIn,
  formatClockTime,
  shiftDateTime,
  shiftEndOrEndOfDay,
  shiftInstants,
  shiftTimesIn,
  shiftTimeLabel,
  shiftTimeZone,
  shiftViewerDate,
  shiftZoneSuffix,
  viewerShiftRange,
  viewerShiftTimes,
} from "./shift-time";

const ny = { date: "2026-11-16", startTime: "09:00 AM", endTime: "05:00 PM", timeZone: "America/New_York" };

describe("shift-time", () => {
  it("reads clock text in 12h and 24h forms", () => {
    expect(clockMinutes("09:00 AM")).toBe(540);
    expect(clockMinutes("12:30 AM")).toBe(30);
    expect(clockMinutes("8.15 PM")).toBe(20 * 60 + 15);
    expect(clockMinutes("14:30")).toBe(870);
    expect(clockMinutes("nope")).toBeNull();
  });

  it("reads shift times in the given zone, whatever the browser zone", () => {
    expect(shiftDateTime("2026-11-16", "09:00 AM", "America/New_York")?.toISOString()).toBe("2026-11-16T14:00:00.000Z");
    expect(shiftDateTime("2026-11-16", "09:00 AM", "America/Los_Angeles")?.toISOString()).toBe("2026-11-16T17:00:00.000Z");
    // Missing zone falls back to New York.
    expect(shiftInstants({ date: "2026-07-01", startTime: "09:00 AM" })?.start.toISOString()).toBe("2026-07-01T13:00:00.000Z");
  });

  it("ends overnight shifts the next day, across DST", () => {
    const span = shiftInstants({ date: "2026-10-31", startTime: "10:00 PM", endTime: "06:00 AM" });
    expect(span?.start.toISOString()).toBe("2026-11-01T02:00:00.000Z");
    expect(span?.end?.toISOString()).toBe("2026-11-01T11:00:00.000Z");
    expect(shiftEndOrEndOfDay({ date: "2026-11-16", timeZone: "America/New_York" })?.toISOString()).toBe("2026-11-17T04:59:59.000Z");
  });

  it("keeps the agency's times for a viewer in the same zone", () => {
    const t = viewerShiftTimes(ny, "America/New_York");
    expect(t.converted).toBe(false);
    expect(t.startLabel).toBe("9:00 AM");
    expect(t.endLabel).toBe("5:00 PM");
    expect(t.agencyLabel).toBeNull();
    expect(shiftTimeLabel(ny, ny.startTime, "America/Detroit")).toBe("09:00 AM");
    expect(shiftZoneSuffix(ny, "America/New_York")).toBe("");
  });

  it("shows Eastern times to a viewer in another zone, tagged where the label is raw text", () => {
    const t = viewerShiftTimes(ny, "America/Los_Angeles");
    expect(t.converted).toBe(false);
    expect(viewerShiftRange(ny, "America/Los_Angeles")).toBe("9:00 AM – 5:00 PM");
    expect(t.startMinutes).toBe(540);
    expect(t.endMinutes).toBe(17 * 60);
    expect(t.agencyLabel).toBeNull();
    expect(shiftTimeLabel(ny, ny.startTime, "America/Los_Angeles")).toBe("09:00 AM EST");
    expect(shiftZoneSuffix(ny, "America/Los_Angeles")).toBe(" EST");
  });

  it("keeps the shift on its Eastern calendar day for every viewer", () => {
    const late = { date: "2026-11-16", startTime: "10:00 PM", endTime: "11:30 PM", timeZone: "America/New_York" };
    expect(shiftViewerDate(late, "Europe/London")).toBe("2026-11-16");
    expect(shiftViewerDate(late, "America/New_York")).toBe("2026-11-16");
    const t = viewerShiftTimes({ ...late, endTime: "02:00 AM" }, "America/Chicago");
    expect(t.startMinutes).toBe(22 * 60);
    expect(t.endMinutes).toBe(26 * 60); // ends 2:00 AM Eastern the next day
  });

  it("ignores a zone stamped on an older shift", () => {
    const stamped = { ...ny, timeZone: "America/Los_Angeles" };
    expect(shiftTimeZone(stamped)).toBe(APP_TIME_ZONE);
    expect(shiftInstants(stamped)?.start.toISOString()).toBe("2026-11-16T14:00:00.000Z");
  });

  it("reads today's date in Eastern time", () => {
    // 03:00 UTC on Nov 16 is still Nov 15 in New York.
    expect(appZoneToday(new Date("2026-11-16T03:00:00Z"))).toBe("2026-11-15");
    expect(dateKeyIn(new Date("2026-11-16T03:00:00Z"))).toBe("2026-11-15");
    expect(formatClockTime(new Date("2026-11-16T14:00:00Z"))).toBe("9:00 AM");
    const day = appZoneDay(new Date("2026-11-16T03:00:00Z"));
    expect([day.getFullYear(), day.getMonth(), day.getDate(), day.getHours()]).toEqual([2026, 10, 15, 0]);
  });
});

describe("shiftTimesIn", () => {
  const shift = (date: string, startTime: string, endTime: string) => ({ date, startTime, endTime });

  it("converts winter EST to a zone ahead (Accra, UTC+0)", () => {
    const t = shiftTimesIn(shift("2026-12-10", "09:00 AM", "05:00 PM"), "Africa/Accra");
    expect([t.dateKey, t.startLabel, t.endLabel, t.startMinutes, t.endMinutes]).toEqual(["2026-12-10", "2:00 PM", "10:00 PM", 840, 1320]);
    expect(t.converted).toBe(true);
  });

  it("converts summer EDT", () => {
    const t = shiftTimesIn(shift("2026-07-01", "09:00 AM", "05:00 PM"), "Africa/Accra");
    expect([t.startLabel, t.endLabel]).toEqual(["1:00 PM", "9:00 PM"]);
  });

  it("converts to a zone behind (Los Angeles) and rolls the date back", () => {
    const t = shiftTimesIn(shift("2026-12-10", "01:00 AM", "05:00 AM"), "America/Los_Angeles");
    expect([t.dateKey, t.startLabel, t.endLabel, t.startMinutes]).toEqual(["2026-12-09", "10:00 PM", "2:00 AM", 1320]);
    expect(t.endMinutes).toBe(26 * 60);
  });

  it("rolls the date forward in a zone far ahead (Kolkata)", () => {
    const t = shiftTimesIn(shift("2026-12-10", "03:00 PM", "11:00 PM"), "Asia/Kolkata");
    expect([t.dateKey, t.startLabel, t.endLabel]).toEqual(["2026-12-11", "1:30 AM", "9:30 AM"]);
  });

  it("uses each date's own offset on DST transition days", () => {
    const before = shiftTimesIn(shift("2026-03-07", "09:00 AM", "10:00 AM"), "Africa/Accra");
    const after = shiftTimesIn(shift("2026-03-09", "09:00 AM", "10:00 AM"), "Africa/Accra");
    expect(before.startLabel).toBe("2:00 PM");
    expect(after.startLabel).toBe("1:00 PM");
    const fall = shiftTimesIn(shift("2026-11-01", "09:00 AM", "10:00 AM"), "Africa/Accra");
    expect(fall.startLabel).toBe("2:00 PM");
  });

  it("is not converted when the zone is Eastern, and viewerShiftTimes stays Eastern", () => {
    const s = shift("2026-12-10", "09:00 AM", "05:00 PM");
    expect(shiftTimesIn(s, "America/New_York").converted).toBe(false);
    expect(viewerShiftTimes(s).startLabel).toBe("9:00 AM");
  });

  it("reads the DST change days with the right offset", () => {
    const spring = shiftTimesIn(shift("2026-03-08", "09:00 AM", "10:00 AM"), "Africa/Accra");
    expect(spring.startLabel).toBe("1:00 PM");
    const fall = shiftTimesIn(shift("2026-11-01", "01:30 AM", "03:00 AM"), "Africa/Accra");
    expect([fall.startLabel, fall.endLabel]).toEqual(["5:30 AM", "8:00 AM"]);
  });

  it("keeps the stored text when the time cannot be read", () => {
    const t = shiftTimesIn({ date: "2026-12-10", startTime: "soon", endTime: "later" }, "Africa/Accra");
    expect([t.dateKey, t.startLabel, t.endLabel]).toEqual(["2026-12-10", "soon", "later"]);
  });
});
