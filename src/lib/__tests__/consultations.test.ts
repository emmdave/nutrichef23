import { describe, expect, it } from "vitest";
import {
  bookingErrorMessage,
  canCancel,
  confirmsDelete,
  deleteErrorMessage,
  dietitianTitle,
  formatSlot,
  formatWhen,
  goalBySlug,
  groupSlotsByDay,
  isUpcoming,
  matchesGoal,
  specialtyLine,
  statusBadge,
} from "@/lib/consultations/core";

// Lagos is UTC+1 all year.
const lagos = (local: string) => new Date(`${local}+01:00`);

describe("goal chips", () => {
  it("matches a dietitian's goals, specialisations and specialty by word", () => {
    expect(matchesGoal(["Weight management", "Diabetes"], "weight-loss")).toBe(true);
    expect(matchesGoal(["Weight management", "Diabetes"], "diabetes")).toBe(true);
    expect(matchesGoal(["Prenatal nutrition"], "pregnancy")).toBe(true);
    expect(matchesGoal(["Weight management"], "heart")).toBe(false);
  });
  it("shows everyone when no goal or an unknown goal is chosen", () => {
    expect(matchesGoal([], null)).toBe(true);
    expect(matchesGoal([], "made-up")).toBe(true);
    expect(goalBySlug("made-up")).toBeNull();
  });
});

describe("dietitian labels", () => {
  it("adds short credentials to the name", () => {
    expect(dietitianTitle(" Amara Obi ", "RD")).toBe("Amara Obi, RD");
    expect(dietitianTitle("Amara Obi", "Registered Dietitian-Nutritionist")).toBe("Amara Obi");
    expect(dietitianTitle("Amara Obi", null)).toBe("Amara Obi");
  });
  it("shows the specialty then specialisations, two at most, without repeats", () => {
    expect(specialtyLine("Weight management", ["weight management", "Diabetes", "Gut health"])).toBe("Weight management · Diabetes");
    expect(specialtyLine(null, [])).toBe("");
  });
});

describe("slots", () => {
  it("groups open times by Lagos day, in order", () => {
    const days = groupSlotsByDay([
      lagos("2026-12-15T09:00:00").toISOString(),
      lagos("2026-12-14T23:30:00").toISOString(), // 22:30 UTC: still the 14th in Lagos
      lagos("2026-12-15T11:30:00").toISOString(),
    ]);
    expect(days.map((d) => [d.key, d.weekday, d.dayNum])).toEqual([
      ["2026-12-14", "Mon", "14"],
      ["2026-12-15", "Tue", "15"],
    ]);
    expect(days[1].slots.map((s) => s.label)).toEqual(["9:00 AM", "11:30 AM"]);
  });
  it("labels the booking button like the canvas", () => {
    expect(formatSlot(lagos("2026-12-07T11:30:00"))).toBe("Mon 7 · 11:30 AM");
  });
  it("says today and tomorrow in Lagos time", () => {
    const now = lagos("2026-12-14T20:00:00");
    expect(formatWhen(lagos("2026-12-14T21:00:00"), now)).toBe("Today, 9:00 PM");
    expect(formatWhen(lagos("2026-12-15T09:00:00"), now)).toBe("Tomorrow, 9:00 AM");
    expect(formatWhen(lagos("2026-12-18T15:30:00"), now)).toBe("Fri 18 Dec, 3:30 PM");
  });
});

describe("appointment state", () => {
  const now = lagos("2026-12-14T10:00:00");
  it("lets patients cancel up to 2 hours before", () => {
    expect(canCancel("booked", lagos("2026-12-14T12:00:00"), now)).toBe(true);
    expect(canCancel("booked", lagos("2026-12-14T11:59:00"), now)).toBe(false);
    expect(canCancel("completed", lagos("2026-12-20T12:00:00"), now)).toBe(false);
    expect(canCancel("pending_payment", lagos("2026-12-14T10:30:00"), now)).toBe(true);
  });
  it("keeps a session under Upcoming until it ends", () => {
    expect(isUpcoming("booked", lagos("2026-12-14T09:45:00"), 30, now)).toBe(true);
    expect(isUpcoming("booked", lagos("2026-12-14T09:00:00"), 30, now)).toBe(false);
    expect(isUpcoming("cancelled", lagos("2026-12-15T09:00:00"), 30, now)).toBe(false);
  });
  it("names each status", () => {
    expect(statusBadge("booked", lagos("2026-12-15T09:00:00"), now)).toEqual({ label: "Booked", tone: "success" });
    expect(statusBadge("cancelled", now, now).label).toBe("Cancelled");
  });
});

describe("messages", () => {
  it("turns database codes into sentences, with a fallback", () => {
    expect(bookingErrorMessage("slot_taken")).toMatch(/Someone just booked/);
    expect(bookingErrorMessage("something else")).toMatch(/couldn't book/);
    expect(deleteErrorMessage("active_orders")).toMatch(/on its way/);
    expect(deleteErrorMessage(undefined)).toMatch(/couldn't delete/);
  });
  it("only deletes after DELETE is typed", () => {
    expect(confirmsDelete("DELETE")).toBe(true);
    expect(confirmsDelete(" delete ")).toBe(true);
    expect(confirmsDelete("DELET")).toBe(false);
    expect(confirmsDelete(null)).toBe(false);
  });
});
