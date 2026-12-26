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
