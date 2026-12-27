import { describe, expect, it } from "vitest";
import {
  cleanArea,
  cleanAvoided,
  cleanGoals,
  cleanPoint,
  firstName,
  needsDietitian,
  needsOnboarding,
  validateBody,
} from "@/lib/onboarding/core";
import {
  isOwnDocumentPath,
  missingDocuments,
  readyToSend,
  reviewSteps,
  sentAtLabel,
  stepFromParam,
  validateDetails,
  validatePayout,
  validateWork,
  type StoredDocument,
} from "@/lib/applications/core";

const USER = "3d4e5f60-7182-4930-9c4d-5e6f7a8b9c0d";
const APP = "4e5f6071-8293-4a41-8d5e-6f7a8b9c0d1e";

describe("onboarding rules", () => {
  it("sends only brand-new customers to onboarding", () => {
    expect(needsOnboarding({ completedAt: null, roles: ["customer"] })).toBe(true);
    expect(needsOnboarding({ completedAt: "2026-12-14T10:00:00Z", roles: ["customer"] })).toBe(false);
    expect(needsOnboarding({ completedAt: null, roles: ["customer", "chef"] })).toBe(false);
  });

  it("keeps known goals only, once, in list order", () => {
    expect(cleanGoals(["lose_weight", "cure_everything", "eat_healthier", "lose_weight", 4])).toEqual(["eat_healthier", "lose_weight"]);
  });

  it("routes health-condition goals to a dietitian", () => {
    expect(needsDietitian(["manage_blood_sugar"])).toBe(true);
    expect(needsDietitian(["heart_health", "save_time"])).toBe(true);
    expect(needsDietitian(["lose_weight", "build_muscle"])).toBe(false);
  });

  it("cleans foods to avoid", () => {
    expect(cleanAvoided([" Pork ", "pork", "", "<b>Nuts</b>", 3, "A".repeat(50)])).toEqual(["Pork", "bNuts/b", "A".repeat(30)]);
    expect(cleanAvoided(Array.from({ length: 30 }, (_, i) => `Food ${i}`))).toHaveLength(20);
  });

  it("accepts an area and a map point only when usable", () => {
    expect(cleanArea("  Lekki   Phase 1 ")).toBe("Lekki Phase 1");
    expect(cleanArea("a")).toBeNull();
    expect(cleanPoint("6.5095", "3.3711")).toEqual({ lat: 6.5095, lng: 3.3711 });
    expect(cleanPoint("6.5", "")).toBeNull();
    expect(cleanPoint("95", "3")).toBeNull();
    expect(cleanPoint(null, null)).toBeNull();
  });

  it("checks optional body details", () => {
    expect(validateBody({ age: "", heightCm: "", weightKg: "" }).errors).toEqual({});
    const ok = validateBody({ age: "34", sex: "female", heightCm: "165.25", weightKg: "70", activityLevel: "light" });
    expect(ok.errors).toEqual({});
    expect(ok.value).toEqual({ age: 34, sex: "female", heightCm: 165.3, weightKg: 70, activityLevel: "light" });
    const bad = validateBody({ age: "8", heightCm: "500", weightKg: "abc", sex: "robot" });
    expect(Object.keys(bad.errors).sort()).toEqual(["age", "heightCm", "weightKg"]);
    expect(bad.value.sex).toBeNull();
  });

  it("takes a first name for the greeting", () => {
    expect(firstName("David Okafor")).toBe("David");
    expect(firstName("  ")).toBeNull();
    expect(firstName(null)).toBeNull();
  });
});

describe("partner applications", () => {
  const today = new Date("2026-12-14T12:00:00Z");

  it("checks the details step", () => {
    const ok = validateDetails({ full_name: "Ada  Okafor", phone: "0803 123 4567", email: "", date_of_birth: "1990-05-01", address: "12 Herbert Macaulay Way, Yaba" }, today);
    expect(ok.errors).toEqual({});
    expect(ok.value.phone).toBe("+2348031234567");
    const bad = validateDetails({ full_name: "Ada", phone: "123", email: "nope", date_of_birth: "2015-01-01", address: "Yaba" }, today);
    expect(Object.keys(bad.errors).sort()).toEqual(["address", "date_of_birth", "email", "full_name", "phone"]);
  });

  it("checks the role step, including a rider's plate", () => {
    expect(validateWork("chef", { kitchen_name: "Mama Ada", operating_location: "Surulere", cuisines: "Soups" }).errors).toEqual({});
    expect(validateWork("chef", { kitchen_name: "Mama Ada" }).errors).toHaveProperty("cuisines");
    expect(validateWork("chef", { kitchen_name: "A", operating_location: "B", cuisines: "C", years_experience: "-2" }).errors).toHaveProperty("years_experience");
    expect(validateWork("rider", { vehicle_type: "bike", operating_location: "Yaba" }).errors).toHaveProperty("plate_number");
    expect(validateWork("rider", { vehicle_type: "bicycle", operating_location: "Yaba" }).errors).toEqual({});
    expect(validateWork("rider", { vehicle_type: "rocket", operating_location: "Yaba" }).errors).toHaveProperty("vehicle_type");
  });

  it("checks the payout step", () => {
    expect(validatePayout({ bank_name: "GTBank", account_number: "0123 456 789", account_name: "Ada Okafor", agree: "on" }).errors).toEqual({});
    expect(Object.keys(validatePayout({ bank_name: "", account_number: "123", account_name: "" }).errors).sort()).toEqual([
      "account_name",
      "account_number",
      "agree",
      "bank_name",
    ]);
  });

  it("lists missing documents and answers before sending", () => {
    const doc = (kind: string): StoredDocument => ({ kind, label: kind, path: `p/${kind}`, name: "f", size: 1, uploaded_at: "", expires_at: null });
    expect(missingDocuments("chef", [doc("id_card"), doc("kitchen_photos")])).toEqual(["Food handler's health certificate", "Kitchen photos"]);
    expect(missingDocuments("rider", [doc("id_card"), doc("vehicle_photo")])).toEqual([]);
    const missing = readyToSend("dietitian", {
      full_name: "Dr Ada",
      phone: "+2348031234567",
      date_of_birth: null,
      address: "x",
      details: {},
      documents: [doc("id_card"), doc("practising_licence"), doc("qualification")],
    });
    expect(missing).toEqual(["Your details", "Licence details"]);
  });

  it("only attaches files from the applicant's own application folder", () => {
    const folder = `${USER}/applications/${APP}/`;
    expect(isOwnDocumentPath(`${folder}id_card-0123456789abcdef.pdf`, USER, APP, "id_card")).toBe(true);
    expect(isOwnDocumentPath(`${folder}id_card-0123456789abcdef.exe`, USER, APP, "id_card")).toBe(false);
    expect(isOwnDocumentPath(`${folder}kitchen_photos-0123456789abcdef.jpg`, USER, APP, "id_card")).toBe(false);
    expect(isOwnDocumentPath(`${folder}../other/id_card-0123456789abcdef.pdf`, USER, APP, "id_card")).toBe(false);
    expect(isOwnDocumentPath(`${APP}/applications/${APP}/id_card-0123456789abcdef.pdf`, USER, APP, "id_card")).toBe(false);
  });

  it("falls back to the first step for unknown steps", () => {
    expect(stepFromParam("payout")).toBe("payout");
    expect(stepFromParam("admin")).toBe("details");
    expect(stepFromParam(undefined)).toBe("details");
  });

  it("shows where the review is", () => {
    const states = (status: string) => reviewSteps("chef", status, "2026-12-14T16:42:00Z", today).map((s) => s.state);
    expect(states("submitted")).toEqual(["done", "current", "upcoming", "upcoming"]);
    expect(states("approved")).toEqual(["done", "done", "done", "current"]);
    expect(states("activated")).toEqual(["done", "done", "done", "done"]);
    expect(reviewSteps("chef", "submitted", "2026-12-14T16:42:00Z", today)[0].detail).toBe("Today, 5:42 PM");
    expect(sentAtLabel("2026-12-10T08:05:00Z", today)).toBe("10 Dec, 9:05 AM");
  });
});
