import { syncAuthorizationError } from "../services/syncService";

const worker = { id: "w1", role: "worker", assignedShedId: "shed_1" };
const admin = { id: "a1", role: "admin" };
const unassigned = { id: "w2", role: "worker" };

describe("sync authorization (P0)", () => {
  it("worker own shed daily/kharcha/weight/vaccine/medicine allowed", () => {
    for (const t of [
      "DAILY_RECORD",
      "WEIGHT_RECORD",
      "VACCINATION_TASK",
      "MEDICINE_RECORD",
      "DAILY_MEDICINE",
      "KHARCHA",
    ]) {
      expect(syncAuthorizationError(worker, t, ["shed_1"])).toBeNull();
    }
  });

  it("worker other shed rejected, even mixed with own shed claim", () => {
    expect(syncAuthorizationError(worker, "DAILY_RECORD", ["shed_2"])).toMatch(
      /assigned shed/,
    );
    expect(
      syncAuthorizationError(worker, "DAILY_RECORD", ["shed_1", "shed_2"]),
    ).toMatch(/assigned shed/);
  });

  it("worker admin domains rejected in any shed", () => {
    for (const t of [
      "SALE",
      "EXPENSE",
      "FEED_ISSUE",
      "FEED_TRANSFER",
      "ATTENDANCE",
      "BATCH",
      "SHED",
      "USER",
    ]) {
      expect(syncAuthorizationError(worker, t, ["shed_1"])).toMatch(
        /requires admin/,
      );
    }
  });

  it("unassigned worker fail-closed; no scope proof fail-closed", () => {
    expect(syncAuthorizationError(unassigned, "DAILY_RECORD", ["shed_1"])).toMatch(
      /no assigned shed/,
    );
    expect(syncAuthorizationError(worker, "DAILY_RECORD", [])).toMatch(
      /required/,
    );
  });

  it("admin unrestricted", () => {
    expect(syncAuthorizationError(admin, "SALE", ["shed_9"])).toBeNull();
    expect(syncAuthorizationError(admin, "DAILY_RECORD", [])).toBeNull();
  });
});
