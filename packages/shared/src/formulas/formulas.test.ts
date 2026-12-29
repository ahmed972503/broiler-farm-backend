import {
  calculateBirdsRemaining,
  calculateMortalityPercent,
  calculateDailyMortalityPercent,
  calculateFCR,
  calculateCostPerKg,
  calculateBatchProfit,
  calculateAverageDailyGain,
  calculateLivabilityPercent,
  calculateEPEF,
  bagsToKg,
  kgToBags,
  calculateEstimatedLiveWeightKg,
  compareWithTargetWeight,
  calculateBuyerBalance,
  buildBuyerKhataRows,
  buildKharchaRunningTotals,
  calculateMedicineSheetStock,
  calculateSalaryMonth,
  roundTo,
} from "./index";

describe("Broiler Business Formulas Unit Tests", () => {
  describe("roundTo", () => {
    it("rounds to specified decimals", () => {
      expect(roundTo(1.2345, 2)).toBe(1.23);
      expect(roundTo(1.2355, 2)).toBe(1.24);
      expect(roundTo(NaN)).toBe(0);
      expect(roundTo(Infinity)).toBe(0);
      expect(roundTo(-Infinity)).toBe(0);
    });
  });

  describe("calculateBirdsRemaining", () => {
    it("calculates remaining birds correctly", () => {
      const placed = 5000;
      const mortality = 120;
      const culls = 30;
      const sold = 1000;
      // Culls are not deducted: 5000 - 120 - 1000 = 3880
      expect(calculateBirdsRemaining(placed, mortality, culls, sold)).toBe(
        3880,
      );
    });

    it("handles zero parameters gracefully", () => {
      expect(calculateBirdsRemaining(5000)).toBe(5000);
      expect(calculateBirdsRemaining(0)).toBe(0);
      expect(calculateBirdsRemaining(-500)).toBe(0);
    });

    it("never returns negative numbers if mortality exceeds placed", () => {
      expect(calculateBirdsRemaining(100, 150, 10, 0)).toBe(0);
    });
  });

  describe("calculateMortalityPercent", () => {
    it("calculates mortality percentage using remaining birds", () => {
      // 5000 placed, 4850 remaining -> 150 dead -> 3.0%
      expect(calculateMortalityPercent(5000, 4850, true)).toBe(3.0);
    });

    it("calculates mortality percentage using cumulative dead count", () => {
      // 5000 placed, 175 dead -> 3.5%
      expect(calculateMortalityPercent(5000, 175, false)).toBe(3.5);
    });

    it("handles zero or negative placed count without error", () => {
      expect(calculateMortalityPercent(0, 10)).toBe(0);
      expect(calculateMortalityPercent(-100, 10)).toBe(0);
    });

    it("clamps to 100% maximum", () => {
      expect(calculateMortalityPercent(1000, 1500, false)).toBe(100);
      expect(calculateMortalityPercent(1000, -100, true)).toBe(100);
    });
  });

  describe("calculateDailyMortalityPercent", () => {
    it("calculates daily mortality rate", () => {
      // 25 dead on 5000 birds -> 0.5%
      expect(calculateDailyMortalityPercent(25, 5000)).toBe(0.5);
    });

    it("returns 0 when bird count is zero or dead count is zero", () => {
      expect(calculateDailyMortalityPercent(10, 0)).toBe(0);
      expect(calculateDailyMortalityPercent(0, 5000)).toBe(0);
      expect(calculateDailyMortalityPercent(-5, 5000)).toBe(0);
    });
  });

  describe("calculateFCR (Feed Conversion Ratio)", () => {
    it("computes FCR with 3 decimal precision", () => {
      // 15,500 kg feed consumed for 10,000 kg live weight -> 1.55 FCR
      expect(calculateFCR(15500, 10000)).toBe(1.55);
      // Realistic high-efficiency broiler: 8100 kg feed for 5300 kg live weight -> 1.528
      expect(calculateFCR(8100, 5300)).toBe(1.528);
    });

    it("handles zero live weight or zero feed safely", () => {
      expect(calculateFCR(0, 5000)).toBe(0);
      expect(calculateFCR(5000, 0)).toBe(0);
      expect(calculateFCR(-100, -200)).toBe(0);
    });
  });

  describe("calculateCostPerKg", () => {
    it("computes production cost per kg live weight", () => {
      // Total batch cost Rs. 2,500,000 for 10,000 kg sold -> Rs. 250/kg
      expect(calculateCostPerKg(2500000, 10000)).toBe(250);
    });

    it("returns 0 when live weight sold is 0 or negative", () => {
      expect(calculateCostPerKg(500000, 0)).toBe(0);
      expect(calculateCostPerKg(-500, 100)).toBe(0);
    });
  });

  describe("calculateBatchProfit", () => {
    it("computes net profit correctly", () => {
      // Revenue 3,200,000 - Cost 2,650,000 -> 550,000
      expect(calculateBatchProfit(3200000, 2650000)).toBe(550000);
      expect(calculateBatchProfit(0, 0)).toBe(0);
    });

    it("returns negative value if flock made a loss", () => {
      // Revenue 2,000,000 - Cost 2,300,000 -> -300,000
      expect(calculateBatchProfit(2000000, 2300000)).toBe(-300000);
    });
  });

  describe("calculateAverageDailyGain (ADG)", () => {
    it("computes daily weight gain in grams", () => {
      // 2100g at Day 35 (initial 42g): (2100 - 42) / 35 = 58.8g/day
      expect(calculateAverageDailyGain(2100, 42, 35)).toBe(58.8);
      // Default initial weight test
      expect(calculateAverageDailyGain(2100, undefined, 35)).toBe(58.8);
    });

    it("handles day zero or negative days safely", () => {
      expect(calculateAverageDailyGain(500, 42, 0)).toBe(0);
      expect(calculateAverageDailyGain(0, 42, 10)).toBe(0);
      expect(calculateAverageDailyGain(30, 42, 10)).toBe(0);
    });
  });

  describe("calculateLivabilityPercent", () => {
    it("calculates flock livability accurately", () => {
      // 5000 placed, 4850 remaining + 0 sold -> 97%
      expect(calculateLivabilityPercent(5000, 4850, 0)).toBe(97);
      // 5000 placed, 2000 remaining + 2800 sold -> 96%
      expect(calculateLivabilityPercent(5000, 2000, 2800)).toBe(96);
    });

    it("returns 0 if placed is 0 or negative", () => {
      expect(calculateLivabilityPercent(0, 500)).toBe(0);
      expect(calculateLivabilityPercent(-10, 500)).toBe(0);
    });
  });

  describe("calculateEPEF (European Production Efficiency Factor)", () => {
    it("computes standard broiler EPEF correctly", () => {
      // Livability 96.5%, Avg Weight 2.1 kg, Age 35 days, FCR 1.55
      // (96.5 * 2.1) / (35 * 1.55) * 100 = 202.65 / 54.25 * 100 = 373.5
      expect(calculateEPEF(96.5, 2.1, 35, 1.55)).toBe(373.5);
    });

    it("returns 0 if age, fcr or weight are zero", () => {
      expect(calculateEPEF(95, 2.0, 0, 1.5)).toBe(0);
      expect(calculateEPEF(95, 2.0, 35, 0)).toBe(0);
      expect(calculateEPEF(95, 0, 35, 1.5)).toBe(0);
      expect(calculateEPEF(0, 2.0, 35, 1.5)).toBe(0);
    });
  });

  describe("bagsToKg and kgToBags", () => {
    it("converts bags to kg using default 50kg bag weight", () => {
      expect(bagsToKg(10)).toBe(500);
      expect(bagsToKg(2.5)).toBe(125);
      expect(bagsToKg(-5)).toBe(0);
    });

    it("converts bags to kg using custom bag weight", () => {
      expect(bagsToKg(10, 25)).toBe(250);
      expect(bagsToKg(10, 0)).toBe(500); // defaults back to 50
    });

    it("converts kg to bags", () => {
      expect(kgToBags(500)).toBe(10);
      expect(kgToBags(125, 50)).toBe(2.5);
      expect(kgToBags(-50)).toBe(0);
      expect(kgToBags(100, 0)).toBe(2); // defaults back to 50
    });
  });

  describe("calculateEstimatedLiveWeightKg", () => {
    it("calculates total flock biomass from sample weight", () => {
      // 4500 birds * 1850 grams = 8325 kg
      expect(calculateEstimatedLiveWeightKg(4500, 1850)).toBe(8325);
    });

    it("returns 0 for zero birds or weight", () => {
      expect(calculateEstimatedLiveWeightKg(0, 1850)).toBe(0);
      expect(calculateEstimatedLiveWeightKg(4500, 0)).toBe(0);
      expect(calculateEstimatedLiveWeightKg(-10, 1850)).toBe(0);
    });
  });

  describe("compareWithTargetWeight", () => {
    it("identifies on-target performance", () => {
      // Day 21 target is 1060g
      const result = compareWithTargetWeight(21, 1070);
      expect(result.targetGrams).toBe(1060);
      expect(result.performanceStatus).toBe("on_target");
    });

    it("identifies above-target performance (>5% ahead)", () => {
      const result = compareWithTargetWeight(21, 1150);
      expect(result.performanceStatus).toBe("above_target");
    });

    it("identifies below-target performance (>5% behind)", () => {
      const result = compareWithTargetWeight(21, 950);
      expect(result.performanceStatus).toBe("below_target");
    });

    it("clamps age to 0-42 range", () => {
      const resOld = compareWithTargetWeight(50, 3900);
      expect(resOld.targetGrams).toBe(3820); // day 42
      const resYoung = compareWithTargetWeight(-5, 42);
      expect(resYoung.targetGrams).toBe(42); // day 0
    });
  });

  describe("calculateBuyerBalance", () => {
    it("calculates ledger balance accurately", () => {
      const result = calculateBuyerBalance(1500000, 1000000);
      expect(result.totalSaleAmount).toBe(1500000);
      expect(result.totalPaymentsReceived).toBe(1000000);
      expect(result.balanceAmount).toBe(500000);
    });

    it("handles negative or zero parameters", () => {
      const result = calculateBuyerBalance(0, 0);
      expect(result.balanceAmount).toBe(0);
    });
  });

  describe("buildBuyerKhataRows", () => {
    it("applies debit/credit running balance like Excel sample", () => {
      const rows = buildBuyerKhataRows(
        [
          {
            id: "1",
            date: "2026-11-14",
            kind: "sale",
            credit: 7799055,
            weight: 21485,
            rate: 363,
          },
          {
            id: "2",
            date: "2026-11-17",
            kind: "payment",
            debit: 5000000,
            description: "Paid Online",
          },
        ],
        1478547,
      );
      expect(rows[0].balance).toBe(1478547 - 7799055);
      expect(rows[1].balance).toBe(1478547 - 7799055 + 5000000);
    });

    it("sorts same-date rows by createdAt and defaults opening balance", () => {
      const rows = buildBuyerKhataRows([
        {
          id: "later",
          date: "2026-11-14",
          kind: "payment",
          debit: 100,
          createdAt: "2026-11-14T12:00:00.000Z",
        },
        {
          id: "earlier",
          date: "2026-11-14",
          kind: "sale",
          credit: 50,
          createdAt: "2026-11-14T08:00:00.000Z",
        },
        {
          id: "no-ts",
          date: "2026-11-13",
          kind: "sale",
          credit: 10,
        },
      ]);
      expect(rows.map((r) => r.id)).toEqual(["no-ts", "earlier", "later"]);
      expect(rows[0].balance).toBe(-10);
      expect(rows[1].balance).toBe(-60);
      expect(rows[2].balance).toBe(-60 + 100);
    });

    it("keeps stable order when createdAt ties or one side missing", () => {
      const rows = buildBuyerKhataRows([
        {
          id: "a",
          date: "2026-11-14",
          kind: "sale",
          credit: 1,
          createdAt: "2026-11-14T10:00:00.000Z",
        },
        {
          id: "b",
          date: "2026-11-14",
          kind: "sale",
          credit: 1,
          createdAt: "2026-11-14T10:00:00.000Z",
        },
        {
          id: "c",
          date: "2026-11-14",
          kind: "sale",
          credit: 1,
        },
      ]);
      expect(rows).toHaveLength(3);
      expect(rows[2].balance).toBe(-3);
    });
  });

  describe("buildKharchaRunningTotals", () => {
    it("adds daily amounts into running and grand total", () => {
      const { rows, grandTotal } = buildKharchaRunningTotals([
        { amount: 8000, date: "2026-11-01" },
        { amount: 4000, date: "2026-11-02" },
      ]);
      expect(rows[0].runningTotal).toBe(8000);
      expect(rows[1].runningTotal).toBe(12000);
      expect(grandTotal).toBe(12000);
    });

    it("sorts missing dates first and treats invalid amounts as 0", () => {
      const { rows, grandTotal } = buildKharchaRunningTotals([
        { amount: Number.NaN, date: "2026-11-02" },
        { amount: 5 },
        { amount: 3, date: "2026-11-01" },
      ]);
      expect(rows[0].amount).toBe(5);
      expect(rows[1].runningTotal).toBe(8);
      expect(rows[2].amount).toBe(0);
      expect(grandTotal).toBe(8);
    });
  });

  describe("calculateMedicineSheetStock", () => {
    it("computes received minus out per medicine", () => {
      const stock = calculateMedicineSheetStock(
        [{ medicineName: "Electrolyte", quantity: 10 }],
        [{ medicineName: "Electrolyte", quantity: 2 }],
      );
      expect(stock[0].balance).toBe(8);
    });

    it("skips blank names, merges case-insensitively, and creates out-only rows", () => {
      const stock = calculateMedicineSheetStock(
        [
          { medicineName: "  ", quantity: 9 },
          { medicineName: "Vitamins", quantity: Number.NaN },
        ],
        [
          { medicineName: "vitamins", quantity: 2 },
          { medicineName: "NewMed", quantity: 1 },
          { medicineName: "", quantity: 4 },
        ],
      );
      const vitamins = stock.find((s) => s.medicineName.toLowerCase() === "vitamins");
      const neu = stock.find((s) => s.medicineName === "NewMed");
      expect(vitamins?.received).toBe(0);
      expect(vitamins?.out).toBe(2);
      expect(vitamins?.balance).toBe(-2);
      expect(neu?.received).toBe(0);
      expect(neu?.out).toBe(1);
    });
  });

  describe("calculateSalaryMonth", () => {
    it("net = salary - previousCarry - advance, excess carries forward", () => {
      const wage = calculateSalaryMonth({
        monthlySalary: 30000,
        joiningDate: "2026-01-01",
        advances: [{ date: "2026-01-10", amount: 35000 }],
        targetMonth: "2026-01",
      });
      expect(wage.salary).toBe(30000);
      expect(wage.netPayable).toBe(0);
      expect(wage.carryNext).toBe(5000);
    });

    it("dailyWage*30 only as fallback when monthlySalary missing", () => {
      const wage = calculateSalaryMonth({
        dailyWage: 1000,
        joiningDate: "2026-01-01",
        advances: [],
        targetMonth: "2026-01",
      });
      expect(wage.salary).toBe(30000);
      expect(wage.netPayable).toBe(30000);
    });

    it("partial payment leaves balance due, carried owed to labour next month", () => {
      const jan = calculateSalaryMonth({
        monthlySalary: 30000,
        joiningDate: "2026-01-01",
        advances: [],
        payments: [{ date: "2026-01-31", month: "2026-01", amount: 20000 }],
        targetMonth: "2026-01",
      });
      expect(jan.netPayable).toBe(30000);
      expect(jan.paid).toBe(20000);
      expect(jan.balanceDue).toBe(10000);
      expect(jan.carryNext).toBe(0);
      const feb = calculateSalaryMonth({
        monthlySalary: 30000,
        joiningDate: "2026-01-01",
        advances: [],
        payments: [{ date: "2026-01-31", month: "2026-01", amount: 20000 }],
        targetMonth: "2026-02",
      });
      expect(feb.previousUnpaid).toBe(10000);
      // Previous unpaid is a SEPARATE line: Feb net is Feb only.
      expect(feb.netPayable).toBe(30000);
      expect(feb.totalOwed).toBe(40000);
      expect(feb.balanceDue).toBe(40000);
    });

    it("Dec partial pay: Jan previous unpaid separate, total owed correct", () => {
      const payments = [
        { date: "2026-12-31", month: "2026-12", amount: 18000 },
        { date: "2027-01-31", month: "2027-01", amount: 42000 },
      ];
      const dec = calculateSalaryMonth({
        monthlySalary: 30000, joiningDate: "2026-12-01",
        advances: [], payments, targetMonth: "2026-12",
      });
      expect(dec.netPayable).toBe(30000);
      expect(dec.previousUnpaid).toBe(0);
      expect(dec.totalOwed).toBe(30000);
      expect(dec.balanceDue).toBe(12000);
      const jan = calculateSalaryMonth({
        monthlySalary: 30000, joiningDate: "2026-12-01",
        advances: [], payments, targetMonth: "2027-01",
      });
      expect(jan.previousUnpaid).toBe(12000);
      expect(jan.netPayable).toBe(30000);
      expect(jan.totalOwed).toBe(42000);
      expect(jan.paid).toBe(42000);
      expect(jan.balanceDue).toBe(0);
      expect(jan.carryNext).toBe(0);
    });

    it("full payment zeroes balance due", () => {
      const wage = calculateSalaryMonth({
        monthlySalary: 30000,
        joiningDate: "2026-01-01",
        advances: [{ date: "2026-01-10", amount: 5000 }],
        payments: [{ date: "2026-01-31", month: "2026-01", amount: 25000 }],
        targetMonth: "2026-01",
      });
      expect(wage.netPayable).toBe(25000);
      expect(wage.balanceDue).toBe(0);
      expect(wage.carryNext).toBe(0);
    });

    it("overpayment joins carryNext and is deducted next month", () => {
      const payments = [
        { date: "2026-01-31", month: "2026-01", amount: 35000 },
      ];
      const jan = calculateSalaryMonth({
        monthlySalary: 30000,
        joiningDate: "2026-01-01",
        advances: [],
        payments,
        targetMonth: "2026-01",
      });
      expect(jan.balanceDue).toBe(0);
      expect(jan.carryNext).toBe(5000);
      const feb = calculateSalaryMonth({
        monthlySalary: 30000,
        joiningDate: "2026-01-01",
        advances: [],
        payments,
        targetMonth: "2026-02",
      });
      expect(feb.previousCarry).toBe(5000);
      expect(feb.netPayable).toBe(25000);
    });

    it("advance + previous carry + payment combined, no double count", () => {
      const wage = calculateSalaryMonth({
        monthlySalary: 30000,
        joiningDate: "2026-01-01",
        advances: [
          { date: "2026-01-10", amount: 40000 },
          { date: "2026-02-05", amount: 5000 },
        ],
        payments: [{ date: "2026-02-28", month: "2026-02", amount: 10000 }],
        targetMonth: "2026-02",
      });
      // Jan: 30000 - 40000 advance => carry 10000.
      // Feb: 30000 - 10000 carry - 5000 advance = 15000 net,
      // paid 10000 => balance 5000, carry 0.
      expect(wage.previousCarry).toBe(10000);
      expect(wage.netPayable).toBe(15000);
      expect(wage.paid).toBe(10000);
      expect(wage.balanceDue).toBe(5000);
      expect(wage.carryNext).toBe(0);
    });

    it("no payments recorded: past unpaid does not accumulate", () => {
      const wage = calculateSalaryMonth({
        monthlySalary: 30000,
        joiningDate: "2026-01-01",
        advances: [],
        targetMonth: "2026-03",
      });
      expect(wage.previousUnpaid).toBe(0);
      expect(wage.netPayable).toBe(30000);
      expect(wage.balanceDue).toBe(30000);
    });

    it("coerces invalid numeric inputs to zero", () => {
      const wage = calculateSalaryMonth({
        monthlySalary: Number.NaN as any,
        targetMonth: "2026-01",
      });
      expect(wage.salary).toBe(0);
      expect(wage.netPayable).toBe(0);
      expect(wage.carryNext).toBe(0);
    });
  });

  describe("calculateLivability edge branches", () => {
    it("treats nullish remaining/sold as zero", () => {
      expect(calculateLivabilityPercent(1000, null as any, undefined as any)).toBe(0);
    });
  });
});
