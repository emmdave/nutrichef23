import { describe, expect, it } from "vitest";
import {
  activePatientCount,
  buildWeek,
  daysLabel,
  greeting,
  hoursLabel,
  licenceState,
  looksLikeContactDetails,
  mondayOf,
  monthGrid,
  nextSession,
  numberVisits,
  rangeLabel,
  readPlanMeals,
  sessionActions,
  sessionLine,
  sessionPhase,
  summarisePatients,
  validateAvailability,
  validatePlan,
  visitLabel,
  worksOn,
  type Session,
} from "@/lib/dietitian/core";

// Mon 7 Dec 2026, 11:05 in Lagos (10:05 UTC).
const NOW = new Date("2026-12-07T10:05:00Z");
const at = (lagos: string) => new Date(`${lagos}+01:00`).toISOString();

function s(over: Partial<Session> & { id: string; scheduledAt: string }): Session {
  return { reference: "DC-1", patientId: "p1", patientName: "Tobi Ade", durationMins: 30, status: "booked", fee: 7500, isTest: false, visitNumber: 1, ...over };
}

describe("session timing (same rules as dietitian_update_session)", () => {
  it("allows start from 15 minutes before, complete from the start, no-show 15 minutes after", () => {
    expect(sessionActions(s({ id: "a", scheduledAt: at("2026-12-07T11:30:00") }), NOW)).toEqual([]);
    expect(sessionActions(s({ id: "a", scheduledAt: at("2026-12-07T11:20:00") }), NOW)).toEqual(["start"]);
    expect(sessionActions(s({ id: "a", scheduledAt: at("2026-12-07T11:00:00") }), NOW)).toEqual(["start", "complete"]);
    expect(sessionActions(s({ id: "a", scheduledAt: at("2026-12-07T10:45:00") }), NOW)).toEqual(["start", "complete", "no_show"]);
    expect(sessionActions(s({ id: "a", scheduledAt: at("2026-12-07T10:45:00"), status: "in_progress" }), NOW)).toEqual(["complete"]);
    expect(sessionActions(s({ id: "a", scheduledAt: at("2026-12-07T10:45:00"), status: "completed" }), NOW)).toEqual([]);
  });

  it("describes the session", () => {
    expect(sessionPhase(s({ id: "a", scheduledAt: at("2026-12-07T11:30:00") }), NOW)).toBe("upcoming");
    expect(sessionLine(s({ id: "a", scheduledAt: at("2026-12-07T11:30:00") }), NOW)).toBe("Starts in 25 min");
    expect(sessionLine(s({ id: "a", scheduledAt: at("2026-12-07T10:57:00") }), NOW)).toBe("Session live · 22 min left");
    expect(sessionLine(s({ id: "a", scheduledAt: at("2026-12-07T10:00:00") }), NOW)).toBe("Time is up · close the session");
    expect(sessionLine(s({ id: "a", scheduledAt: at("2026-12-08T09:00:00") }), NOW)).toBe("Tomorrow, 9:00 AM");
  });

  it("puts a live session ahead of the next one", () => {
    const list = [s({ id: "next", scheduledAt: at("2026-12-07T11:30:00") }), s({ id: "live", scheduledAt: at("2026-12-07T11:00:00") }), s({ id: "old", scheduledAt: at("2026-12-07T09:00:00"), status: "completed" })];
    expect(nextSession(list, NOW)?.id).toBe("live");
    expect(nextSession(list.filter((x) => x.id !== "live"), NOW)?.id).toBe("next");
  });

  it("numbers visits per patient, skipping cancellations", () => {
    const rows = numberVisits([
      { ...s({ id: "3", scheduledAt: at("2026-12-07T11:30:00") }) },
      { ...s({ id: "1", scheduledAt: at("2026-11-01T11:30:00") }) },
      { ...s({ id: "x", scheduledAt: at("2026-11-10T11:30:00"), status: "cancelled" }) },
      { ...s({ id: "2", scheduledAt: at("2026-11-20T11:30:00") }) },
      { ...s({ id: "o", scheduledAt: at("2026-12-07T13:00:00"), patientId: "p2" }) },
    ]);
    expect(Object.fromEntries(rows.map((r) => [r.id, r.visitNumber]))).toEqual({ "3": 3, "1": 1, x: 0, "2": 2, o: 1 });
    expect(visitLabel(1)).toBe("first visit");
    expect(visitLabel(3)).toBe("3rd session");
    expect(visitLabel(11)).toBe("11th session");
  });
});

describe("calendar", () => {
  const availability = { days: ["Mon", "Tue", "Thu", "Fri"], start: "09:00:00", end: "17:00:00" };

  it("builds Mon–Sat with days off and blocks in Lagos time", () => {
    const week = buildWeek("2026-12-07", [s({ id: "a", scheduledAt: at("2026-12-07T11:30:00"), visitNumber: 3 }), s({ id: "b", scheduledAt: at("2026-12-07T13:00:00") })], availability, NOW);
    expect(week.days.map((d) => d.weekday)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]);
    expect(week.days.map((d) => d.working)).toEqual([true, true, false, true, true, false]);
    expect(week.days[0].isToday).toBe(true);
    expect(week.days[0].blocks.map((b) => [b.startMin, b.label])).toEqual([
      [690, "11:30 Chat"],
      [780, "1:00 New"],
    ]);
    expect([week.firstHour, week.lastHour]).toEqual([9, 17]);
  });

  it("widens the hours for a session outside them and shows Sunday when worked", () => {
    const week = buildWeek("2026-12-07", [s({ id: "a", scheduledAt: at("2026-12-13T18:00:00") })], availability, NOW);
    expect(week.days.at(-1)?.weekday).toBe("Sun");
    expect(week.lastHour).toBe(19);
  });

  it("handles week and month edges", () => {
    expect(mondayOf("2026-12-13")).toBe("2026-12-07");
    expect(mondayOf("2026-12-07")).toBe("2026-12-07");
    expect(rangeLabel("2026-12-07", "2026-12-12")).toBe("7 – 12 December");
    expect(rangeLabel("2026-12-28", "2027-01-02")).toBe("28 December – 2 January");
    const grid = monthGrid("2026-12-15");
    expect(grid[0]).toBe("2026-11-30");
    expect(grid).toHaveLength(42);
    expect(worksOn(["monday"], "2026-12-07")).toBe(true);
    expect(worksOn(["Mon"], "2026-12-08")).toBe(false);
  });

  it("labels hours and days", () => {
    expect(hoursLabel("09:00:00", "17:30:00")).toBe("9 AM – 5:30 PM");
    expect(daysLabel(["Mon", "Tue", "Wed", "Thu", "Fri"])).toBe("Mon – Fri");
    expect(daysLabel(["Mon", "Wed", "Fri"])).toBe("Mon, Wed, Fri");
    expect(daysLabel(["sun", "sat", "fri", "thu", "wed", "tue", "mon"])).toBe("Every day");
  });
});

describe("patients", () => {
  it("lists upcoming first and counts active patients", () => {
    const list = summarisePatients(
      [
        s({ id: "1", patientId: "old", patientName: "Old", scheduledAt: at("2026-08-01T10:00:00"), status: "completed" }),
        s({ id: "2", patientId: "recent", patientName: "Recent", scheduledAt: at("2026-12-01T10:00:00"), status: "completed" }),
        s({ id: "3", patientId: "next", patientName: "Next", scheduledAt: at("2026-12-09T10:00:00") }),
      ],
      NOW,
    );
    expect(list.map((p) => p.id)).toEqual(["next", "recent", "old"]);
    expect(activePatientCount(list, NOW)).toBe(2);
  });
});

describe("forms", () => {
  it("validates availability", () => {
    const ok = validateAvailability({ days: ["Mon", "fri", "bogus"], start: "09:00", end: "17:00", duration: "30", notice: "2", fee: "₦7,500" });
    expect(ok.value).toMatchObject({ available_days: ["Mon", "Fri"], consultation_duration: 30, fee_chat: 7500 });
    expect(validateAvailability({ days: [], start: "17:00", end: "09:00", duration: "30", notice: "2", fee: "50" }).errors).toEqual({
      days: "Pick at least one day.",
      hours: "End time must leave room for at least one session.",
      fee: "Enter a fee between ₦1,000 and ₦500,000.",
    });
  });

  it("validates a meal plan and reads it back", () => {
    const r = validatePlan({ title: " Week 3 ", calories: "1,600", instructions: "", meals: { Breakfast: "Oats", Dinner: " Moi moi " } });
    expect(r.value).toEqual({
      title: "Week 3",
      calories_per_day: 1600,
      dietary_instructions: null,
      meals: [
        { slot: "Breakfast", text: "Oats" },
        { slot: "Dinner", text: "Moi moi" },
      ],
    });
    expect(readPlanMeals([{ label: "Every day", meals: r.value!.meals }])).toEqual(r.value!.meals);
    expect(readPlanMeals([{ meals: [{ slot: "Brunch", text: "x" }] }])).toEqual([]);
    expect(validatePlan({ title: "", calories: "90", instructions: "", meals: {} }).errors).toMatchObject({ title: expect.any(String), calories: expect.any(String), meals: "Add at least one meal." });
  });
});

describe("other rules", () => {
  it("spots contact details like the database does", () => {
    expect(looksLikeContactDetails("call 0803 123 4567")).toBe(true);
    expect(looksLikeContactDetails("+234 (803) 123-4567")).toBe(true);
    expect(looksLikeContactDetails("mail me: a.b@example.com")).toBe(true);
    expect(looksLikeContactDetails("1,600 kcal and 10 biscuits at 9")).toBe(false);
  });

  it("reads the licence", () => {
    expect(licenceState("2027-06-01", NOW).state).toBe("valid");
    expect(licenceState("2026-12-20", NOW)).toEqual({ state: "expiring", daysLeft: 13 });
    expect(licenceState("2026-12-06", NOW).state).toBe("expired");
    expect(licenceState(null, NOW).state).toBe("unknown");
  });

  it("greets by the Lagos clock", () => {
    expect(greeting(NOW)).toBe("Good morning");
    expect(greeting(new Date("2026-12-07T12:00:00Z"))).toBe("Good afternoon");
  });
});
