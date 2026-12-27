import { buildLabourHistory } from "../services/labourHistory";

describe("labour history", () => {
  it("Ahmed fixture reconciles with the Labour table (50000/25000/0/25000)", () => {
    const history = buildLabourHistory(
      {
        _id: "staff_ahmed",
        name: "Ahmed",
        phone: "03001234567",
        joiningDate: "2026-12-01",
        status: "active",
        monthlySalary: 50000,
        dailyWage: 1666,
      },
      [
        {
          _id: "adv_1",
          staffId: "staff_ahmed",
          date: "2026-12-10",
          amount: 10000,
          reason: "Ghar kharcha",
          status: "pending",
        },
        {
          _id: "adv_2",
          staffId: "staff_ahmed",
          date: "2026-12-20",
          amount: 15000,
          reason: "",
          status: "pending",
        },
        // Another labour with the same name must never leak in.
        {
          _id: "adv_other",
          staffId: "staff_other_ahmed",
          date: "2026-12-15",
          amount: 99999,
          reason: "wrong labour",
        },
        // Previous month counts in all-time, not in the month summary.
        {
          _id: "adv_nov",
          staffId: "staff_ahmed",
          date: "2026-11-25",
          amount: 5000,
          reason: "November",
        },
      ],
      [],
      "2026-12",
    );

    // Joining month is Dec; the Nov advance is pre-joining and
    // excluded from the ledger (still listed in history below).
    expect(history.summary).toEqual({
      salary: 50000,
      monthlyRate: 50000,
      workedDays: 31,
      daysInMonth: 31,
      previousCarry: 0,
      advance: 25000,
      advances: 25000,
      netPayable: 25000,
      carryNext: 0,
    });
    // Newest first, running total is chronological cumulative.
    expect(history.advances.map((a) => a.id)).toEqual([
      "adv_2",
      "adv_1",
      "adv_nov",
    ]);
    expect(history.advances.map((a) => a.runningTotal)).toEqual([
      30000, 15000, 5000,
    ]);
    expect(history.advanceMonthSubtotals).toEqual([
      { month: "2026-12", total: 25000, count: 2 },
      { month: "2026-11", total: 5000, count: 1 },
    ]);
    expect(history.totals.advancesAllTime).toBe(30000);
    expect(history.leave).toEqual([]);
  });

  it("groups consecutive leave days into one range, absent separate", () => {
    const history = buildLabourHistory(
      {
        _id: "staff_1",
        name: "Abdullah",
        joiningDate: "2026-11-30",
        monthlySalary: 0,
        dailyWage: 0,
      },
      [],
      [
        { _id: "a1", staffId: "staff_1", date: "2026-12-05", status: "leave", notes: "Bimar" },
        { _id: "a2", staffId: "staff_1", date: "2026-12-06", status: "leave", notes: "" },
        { _id: "a3", staffId: "staff_1", date: "2026-12-07", status: "leave", notes: "" },
        { _id: "a4", staffId: "staff_1", date: "2026-12-12", status: "absent", notes: "" },
        { _id: "a5", staffId: "staff_1", date: "2026-12-13", status: "present", notes: "" },
        { _id: "a6", staffId: "staff_other", date: "2026-12-14", status: "leave", notes: "" },
      ],
      "2026-12",
    );

    expect(history.leave).toEqual([
      {
        id: "a4",
        fromDate: "2026-12-12",
        toDate: "2026-12-12",
        days: 1,
        status: "absent",
        reason: "",
      },
      {
        id: "a1",
        fromDate: "2026-12-05",
        toDate: "2026-12-07",
        days: 3,
        status: "leave",
        reason: "Bimar",
      },
    ]);
    // Leave no longer affects salary; summary has no leaveDays.
    expect((history.summary as any).leaveDays).toBeUndefined();
    expect(history.leaveMonthSubtotals).toEqual([
      { month: "2026-12", total: 4, count: 4 },
    ]);
  });

  it("empty labour has empty sections and zero summary advances", () => {
    const history = buildLabourHistory(
      { _id: "staff_new", name: "New", monthlySalary: 30000, dailyWage: 1000 },
      [],
      [],
      "2026-12",
    );
    expect(history.summary).toEqual({
      salary: 30000,
      monthlyRate: 30000,
      workedDays: 31,
      daysInMonth: 31,
      previousCarry: 0,
      advance: 0,
      advances: 0,
      netPayable: 30000,
      carryNext: 0,
    });
    expect(history.advances).toEqual([]);
    expect(history.leave).toEqual([]);
    expect(history.advanceMonthSubtotals).toEqual([]);
  });

  it("history summary carries excess advance into next month", () => {
    const staff = {
      _id: "staff_carry",
      name: "Carry",
      joiningDate: "2026-01-01",
      monthlySalary: 30000,
      dailyWage: 1000,
    };
    const advances = [
      { _id: "a1", staffId: "staff_carry", date: "2026-01-20", amount: 35000 },
    ];
    expect(buildLabourHistory(staff, advances, [], "2026-01").summary)
      .toMatchObject({ salary: 30000, advance: 35000, netPayable: 0, carryNext: 5000 });
    expect(buildLabourHistory(staff, advances, [], "2026-02").summary)
      .toMatchObject({ salary: 30000, previousCarry: 5000, advance: 0, netPayable: 25000, carryNext: 0 });
  });
});
