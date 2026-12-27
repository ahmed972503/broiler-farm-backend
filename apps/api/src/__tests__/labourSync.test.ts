import { pickStaffForWorker } from "../services/labourSync";

describe("labourSync worker matching", () => {
  const workers = [
    { id: "user_worker_001", name: "Bashir Ahmed", phone: "03019876543" },
    { id: "user_worker_003", name: "Ghafar Ali", phone: "03001234567" },
    { id: "user_worker_004", name: "Ahmed Ali", phone: "03001234567" },
    { id: "user_worker_005", name: "Abdullah", phone: "03001234567" },
    { id: "user_worker_006", name: "Abdullah", phone: "03003214567" },
  ];

  it("matches a labour row already linked by userId", () => {
    const staff = [
      { id: "staff_1", name: "Old Name", userId: "user_worker_001" },
    ];
    const picked = pickStaffForWorker(
      staff,
      workers[0],
      workers,
      new Set(),
    );
    expect(picked?.id).toBe("staff_1");
  });

  it("does not collapse workers who share a phone number", () => {
    const staff = [
      {
        id: "staff_ghafar",
        name: "Ghafar Ali",
        phone: "03001234567",
        userId: "user_worker_003",
      },
    ];
    const picked = pickStaffForWorker(
      staff,
      workers[2],
      workers,
      new Set(),
    );
    expect(picked).toBeNull();
  });

  it("does not collapse two workers with the same name", () => {
    const staff = [{ id: "staff_abdullah", name: "Abdullah" }];
    const picked = pickStaffForWorker(
      staff,
      workers[3],
      workers,
      new Set(),
    );
    expect(picked).toBeNull();
  });

  it("links an unlinked labour row when name and phone are unique", () => {
    const staff = [
      {
        id: "staff_bashir",
        name: "Bashir Ahmed",
        phone: "03019876543",
      },
    ];
    const picked = pickStaffForWorker(
      staff,
      workers[0],
      workers,
      new Set(),
    );
    expect(picked?.id).toBe("staff_bashir");
  });

  it("does not reuse a labour row already claimed by another worker", () => {
    const staff = [
      {
        id: "staff_bashir",
        name: "Bashir Ahmed",
        phone: "03019876543",
        userId: "user_worker_001",
      },
    ];
    const picked = pickStaffForWorker(
      staff,
      workers[0],
      workers,
      new Set(["staff_bashir"]),
    );
    expect(picked).toBeNull();
  });
});

import {
  isDeletedStaff,
  labourDeletePlan,
  prepareStaffTombstone,
} from "../services/labourSync";

describe("labour delete", () => {
  it("cascade is only that labour's advances + attendance/leave", () => {
    const plan = labourDeletePlan({ id: "staff_1" });
    expect(plan.cascadeCollections).toEqual(["staff_advances", "attendance"]);
    expect(plan.keepLoginUser).toBe(false);
    expect(plan.tombstoneStaffRow).toBe(true);
    expect(plan.keepExpenseLedger).toBe(true);
  });

  it("linked login user and shed assignment are kept, never deleted", () => {
    const plan = labourDeletePlan({
      id: "staff_2",
      userId: "user_worker_002",
      assignedShedId: "shed_2",
    });
    expect(plan.keepLoginUser).toBe(true);
    expect(plan.keepShedAssignment).toBe(true);
    expect(plan.unlinkStaffShedAssignment).toBe(true);
  });

  it("tombstone unlinks a dangling assignedShedId so save cannot hit the FK", () => {
    // Regression: TEST QA Worker pointed at a test shed deleted
    // directly in the DB; rewriting that id on the tombstone save
    // violated staff_assigned_shed_id_fkey and delete always failed.
    const staff: any = {
      id: "staff_test",
      userId: "user_test",
      assignedShedId: "shed_deleted_test",
      status: "active",
      monthlySalary: 30000,
      dailyWage: 1000,
    };
    prepareStaffTombstone(staff, "2026-12-27T15:30:00.000Z");
    expect(staff.assignedShedId).toBeNull();
    expect(staff.isDeleted).toBe(true);
    expect(staff.deletedAt).toBe("2026-12-27T15:30:00.000Z");
    expect(staff.status).toBe("inactive");
    expect(staff.monthlySalary).toBe(0);
    expect(staff.dailyWage).toBe(0);
    // Login link kept: sync claims the tombstone, never recreates.
    expect(staff.userId).toBe("user_test");
  });

  it("tombstone rows are recognised as deleted (sync must not resurrect)", () => {
    expect(isDeletedStaff({ isDeleted: true })).toBe(true);
    expect(isDeletedStaff({ deletedAt: "2026-12-27T00:00:00.000Z" })).toBe(true);
    expect(isDeletedStaff({ isDeleted: false, deletedAt: "" })).toBe(false);
    expect(isDeletedStaff({})).toBe(false);
    expect(isDeletedStaff(null)).toBe(false);
  });
});
