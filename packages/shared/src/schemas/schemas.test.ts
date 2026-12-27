import {
  LoginSchema,
  CreateUserSchema,
  CreateShedSchema,
  CreateBatchSchema,
  CloseBatchSchema,
  CreateDailyRecordSchema,
  CreateWeightRecordSchema,
  CompleteVaccinationTaskSchema,
  CreateMedicineRecordSchema,
  CreateFeedPurchaseSchema,
  CreateFeedIssueSchema,
  CreateInventoryItemSchema,
  CreateExpenseSchema,
  CreateSaleSchema,
  CreateBuyerPaymentSchema,
  CreateStaffSchema,
  RecordAttendanceSchema,
  CreateStaffAdvanceSchema,
  SyncPacketSchema,
  UpdateFarmSettingsSchema,
  DailyMedicineItemSchema,
  CreateDailyMedicineSheetSchema,
  CreateFeedTransferSchema,
  HistoricalRegisterRowSchema,
  HistoricalRegisterImportSchema,
} from "./index";

describe("Zod Schemas Validation Tests", () => {
  it("validates LoginSchema correctly", () => {
    const valid = LoginSchema.safeParse({
      username: "admin",
      password: "password123",
    });
    expect(valid.success).toBe(true);

    const invalid = LoginSchema.safeParse({ username: "ad", password: "1" });
    expect(invalid.success).toBe(false);
  });

  it("validates CreateUserSchema correctly", () => {
    const valid = CreateUserSchema.safeParse({
      username: "worker1",
      password: "password123",
      name: "Bashir Ahmed",
      phone: "03001234567",
      role: "worker",
      assignedShedId: "shed-1",
    });
    expect(valid.success).toBe(true);

    const invalidRole = CreateUserSchema.safeParse({
      username: "worker1",
      password: "123",
      name: "B",
      phone: "123",
      role: "invalid_role",
    });
    expect(invalidRole.success).toBe(false);
  });

  it("validates CreateShedSchema correctly", () => {
    const valid = CreateShedSchema.safeParse({
      name: "Shed 1 - East Wing",
      shedNumber: 1,
      capacity: 5000,
      status: "active",
    });
    expect(valid.success).toBe(true);

    const invalidCapacity = CreateShedSchema.safeParse({
      name: "Shed 1",
      shedNumber: 1,
      capacity: -50,
    });
    expect(invalidCapacity.success).toBe(false);
  });

  it("validates CreateBatchSchema correctly", () => {
    const valid = CreateBatchSchema.safeParse({
      batchNumber: "FLOCK-S1-2026-01",
      shedId: "shed-1",
      chicksPlaced: 5000,
      placementDate: "2026-03-01",
      expectedCloseDate: "2026-04-10",
      supplier: "Jadeed Chicks",
      breed: "Cobb 500",
      chickRate: 115,
    });
    expect(valid.success).toBe(true);
  });

  it("validates CloseBatchSchema correctly", () => {
    const valid = CloseBatchSchema.safeParse({
      closedAt: "2026-04-10",
      finalMortalityAdjustment: 5,
      notes: "All birds sold",
    });
    expect(valid.success).toBe(true);
  });

  it("validates CreateDailyRecordSchema correctly", () => {
    const valid = CreateDailyRecordSchema.safeParse({
      batchId: "batch-1",
      shedId: "shed-1",
      date: "2026-03-15",
      mortalityCount: 6,
      culls: 1,
      feedUsedBags: 8.5,
      feedType: "grower",
      litterCondition: "normal",
    });
    expect(valid.success).toBe(true);

    const invalidRecord = CreateDailyRecordSchema.safeParse({
      batchId: "batch-1",
      shedId: "shed-1",
      date: "2026-03-15",
      mortalityCount: -1, // Mortality cannot be negative
      feedUsedBags: 5,
      feedType: "grower",
    });
    expect(invalidRecord.success).toBe(false);
  });

  it("daily record payload carries no water/temperature keys (removed totally)", () => {
    const parsed = CreateDailyRecordSchema.safeParse({
      batchId: "batch-1",
      shedId: "shed-1",
      date: "2026-03-15",
      mortalityCount: 6,
      feedUsedBags: 8.5,
      // Legacy keys from old app versions must be dropped, never stored.
      waterLiters: 1200,
      waterUsed: 1200,
      minTemp: 28,
      maxTemp: 33,
      temperature: 30,
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      const keys = Object.keys(parsed.data);
      for (const k of ["waterLiters", "waterUsed", "minTemp", "maxTemp", "temperature"])
        expect(keys).not.toContain(k);
    }
  });

  it("validates CreateWeightRecordSchema correctly", () => {
    const valid = CreateWeightRecordSchema.safeParse({
      batchId: "batch-1",
      shedId: "shed-1",
      date: "2026-03-21",
      ageInDays: 21,
      sampleSize: 50,
      averageWeightGrams: 1050,
    });
    expect(valid.success).toBe(true);

    const tooSmallSample = CreateWeightRecordSchema.safeParse({
      batchId: "batch-1",
      shedId: "shed-1",
      date: "2026-03-21",
      ageInDays: 21,
      sampleSize: 2, // minimum is 5
      averageWeightGrams: 1050,
    });
    expect(tooSmallSample.success).toBe(false);
  });

  it("validates CompleteVaccinationTaskSchema and CreateMedicineRecordSchema", () => {
    const validVaccine = CompleteVaccinationTaskSchema.safeParse({
      taskId: "task-1",
      notes: "Administered in morning water",
    });
    expect(validVaccine.success).toBe(true);

    const validMedicine = CreateMedicineRecordSchema.safeParse({
      batchId: "batch-1",
      shedId: "shed-1",
      date: "2026-03-10",
      medicineName: "Colistin Sulfate",
      dosage: "1g per 4L water",
      route: "drinking_water",
      reason: "Mild bacterial enteritis",
      withdrawalPeriodDays: 3,
    });
    expect(validMedicine.success).toBe(true);
  });

  it("validates Feed Purchases and Issues", () => {
    const validPurchase = CreateFeedPurchaseSchema.safeParse({
      supplier: "National Feeds",
      date: "2026-03-01",
      feedType: "starter",
      bags: 100,
      bagWeightKg: 50,
      ratePerBag: 4200,
      paymentStatus: "paid",
      amountPaid: 420000,
    });
    expect(validPurchase.success).toBe(true);

    const validIssue = CreateFeedIssueSchema.safeParse({
      date: "2026-03-02",
      shedId: "shed-1",
      batchId: "batch-1",
      feedType: "starter",
      bags: 6,
    });
    expect(validIssue.success).toBe(true);
  });

  it("validates Inventory, Expenses, Sales, and Staff", () => {
    const validInventory = CreateInventoryItemSchema.safeParse({
      category: "medicine",
      name: "Enrofloxacin 10%",
      quantity: 10,
      unit: "bottles",
      expiryDate: "2027-01-01",
      reorderLevel: 2,
    });
    expect(validInventory.success).toBe(true);

    const validExpense = CreateExpenseSchema.safeParse({
      category: "electricity",
      amount: 45000,
      date: "2026-03-10",
      description: "Monthly WAPDA bill for farm",
      paymentMethod: "bank_transfer",
    });
    expect(validExpense.success).toBe(true);

    const validSale = CreateSaleSchema.safeParse({
      batchId: "batch-1",
      shedId: "shed-1",
      buyerName: "Haji Aslam Chicken Merchant",
      date: "2026-04-05",
      birdsSold: 2500,
      totalLiveWeightKg: 5500,
      ratePerKg: 380, // editable
      amountPaid: 1500000,
      paymentStatus: "partial",
    });
    expect(validSale.success).toBe(true);

    const validStaff = CreateStaffSchema.safeParse({
      name: "Rashid Khan",
      phone: "03123456789",
      role: "worker",
      dailyWage: 1200,
      joiningDate: "2025-01-01",
    });
    expect(validStaff.success).toBe(true);

    const monthlyOnlyStaff = CreateStaffSchema.safeParse({
      name: "Sajid Ali",
      phone: "03001234567",
      monthlySalary: 45000,
      joiningDate: "2025-06-01",
      leavingDate: "",
    });
    expect(monthlyOnlyStaff.success).toBe(true);

    const missingWageStaff = CreateStaffSchema.safeParse({
      name: "No Wage",
      phone: "03001112233",
      joiningDate: "2025-06-01",
    });
    expect(missingWageStaff.success).toBe(false);

    const validAttendance = RecordAttendanceSchema.safeParse({
      staffId: "staff-1",
      date: "2026-03-15",
      status: "present",
      advanceDeduction: 0,
    });
    expect(validAttendance.success).toBe(true);

    const validAdvance = CreateStaffAdvanceSchema.safeParse({
      staffId: "staff-1",
      date: "2026-03-15",
      amount: 3000,
      reason: "Family emergency",
    });
    expect(validAdvance.success).toBe(true);
  });

  it("validates SyncPacketSchema correctly", () => {
    const validSync = SyncPacketSchema.safeParse({
      deviceId: "device-worker-phone-1",
      userId: "user-worker-1",
      items: [
        {
          clientMutationId: "a1b2c3d4-e5f6-4a1b-9c2d-3e4f5a6b7c8d",
          entityType: "DAILY_RECORD",
          action: "CREATE",
          payload: { mortalityCount: 4, feedUsedBags: 7 },
          clientTimestamp: "2026-03-15T18:00:00.000Z",
        },
      ],
    });
    expect(validSync.success).toBe(true);
  });

  it("validates UpdateFarmSettingsSchema with batchScope", () => {
    const validSettings = UpdateFarmSettingsSchema.safeParse({
      farmName: "Bismillah Poultry Farm",
      batchScope: "per_shed",
      alertThresholds: {
        mortalitySpikePercentDaily: 1.0,
        weeklyMortalityAlertPercent: 3.0,
        stockShortageAlert: true,
        missedShiftEntryAlert: true,
        lowFeedStockBags: 25,
      },
    });
    expect(validSettings.success).toBe(true);
  });

  it("treats blank farmName as omitted on settings update", () => {
    const parsed = UpdateFarmSettingsSchema.safeParse({
      farmName: "   ",
      showFeedBrandManagement: false,
    });
    expect(parsed.success).toBe(true);
    expect(parsed.data?.farmName).toBeUndefined();
  });

  it("validates Day/Night shift fields on Daily Record Schema", () => {
    const validShiftRecord = CreateDailyRecordSchema.safeParse({
      batchId: "batch-1",
      shedId: "shed-1",
      date: "2026-04-10",
      openingFeedStockBags: 120,
      feedUsedDayShiftBags: 14,
      feedUsedNightShiftBags: 16,
      feedReceivedBags: 50,
      feedTransferredOutBags: 0,
      closingFeedStockBags: 140,
      feedRemarks: "Received 50 bags Star Starter",
      openingBirds: 19800,
      mortalityDayShift: 6,
      mortalityDayCause: "Ascites",
      mortalityNightShift: 8,
      mortalityNightCause: "Crushed / Weak",
      culls: 2,
      liftedBirds: 0,
      feedType: "starter",
      litterCondition: "normal",
      shift: "full",
    });
    expect(validShiftRecord.success).toBe(true);
  });

  it("validates Daily Medicine Sheet and multi-item entries with autocomplete support", () => {
    const validSheet = CreateDailyMedicineSheetSchema.safeParse({
      batchId: "batch-1",
      shedId: "shed-1",
      date: "2026-04-10",
      items: [
        {
          name: "Enrofloxacin 10%",
          category: "antibiotic",
          isVaccine: false,
          dosage: "1ml per 2L water",
          quantity: 2,
          unit: "liters",
          cost: 3200,
          route: "drinking_water",
        },
        {
          name: "ND + IB Live Vaccine",
          category: "vaccine",
          isVaccine: true,
          dosage: "1000 doses/vial",
          route: "eye_drop",
        },
      ],
    });
    expect(validSheet.success).toBe(true);
  });

  it("validates Feed Transfer Schema (in and out between farms)", () => {
    const validTransferIn = CreateFeedTransferSchema.safeParse({
      date: "2026-04-11",
      partyName: "Chenab Poultry Farm",
      type: "transfer_in",
      brand: "Star Feed",
      feedType: "grower",
      bags: 25,
      bagWeightKg: 50,
      notes: "Borrowed 25 bags grower, will return next Monday",
    });
    expect(validTransferIn.success).toBe(true);

    const validTransferOut = CreateFeedTransferSchema.safeParse({
      date: "2026-04-12",
      partyName: "Haji Aslam Farm",
      type: "transfer_out",
      brand: "Chenab Feed",
      feedType: "finisher",
      bags: 15,
      bagWeightKg: 50,
      notes: "Lent 15 bags finisher",
    });
    expect(validTransferOut.success).toBe(true);
  });

  it("validates Partial Lifting Lot with manual override and reason", () => {
    const validLifting = CreateSaleSchema.safeParse({
      batchId: "batch-1",
      shedId: "shed-1",
      lotNumber: 1,
      buyerName: "Al-Rehman Chicken Traders",
      date: "2026-04-14",
      totalLiveWeightKg: 3475,
      averageWeightKg: 2.25,
      birdsSold: 1540, // Overridden from 1544
      isManualBirdCountOverride: true,
      overrideReason: "4 DOA culled at scale",
      ratePerKg: 390,
      amountPaid: 1000000,
      paymentStatus: "partial",
    });
    expect(validLifting.success).toBe(true);
  });

  it("validates Historical Register CSV Import schema with row validation", () => {
    const validImport = HistoricalRegisterImportSchema.safeParse({
      batchId: "batch-historical-1",
      shedId: "shed-1",
      rows: [
        {
          date: "2026-01-01",
          dayNumber: 1,
          openingFeedStockBags: 100,
          feedUsedDayShiftBags: 2,
          feedUsedNightShiftBags: 2,
          closingFeedStockBags: 96,
          openingBirds: 19888,
          mortalityDayShift: 10,
          mortalityNightShift: 12,
          feedRemarks: "First day placement Star Starter",
        },
        {
          date: "2026-01-02",
          dayNumber: 2,
          openingFeedStockBags: 96,
          feedUsedDayShiftBags: 3,
          feedUsedNightShiftBags: 3,
          closingFeedStockBags: 90,
          openingBirds: 19866,
          mortalityDayShift: 8,
          mortalityNightShift: 9,
        },
      ],
    });
    expect(validImport.success).toBe(true);
  });
});
