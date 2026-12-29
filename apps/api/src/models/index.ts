export interface Document {
  id: string;
  _id: string;
  createdAt: Date;
  updatedAt: Date;
  save: () => Promise<any>;
  toObject: () => any;
  toJSON: () => any;
  [key: string]: any;
}
export type ObjectId = string;
export type Model<T> = any;

interface MockSchemaConstructor {
  new <T = any>(definition?: any, options?: any): any;
  Types: {
    ObjectId: any;
    Mixed: any;
  };
}

const Schema: MockSchemaConstructor = class MockSchema {
  static Types = {
    ObjectId: "String",
    Mixed: "Mixed",
  };
  index() {
    return this;
  }
} as any;
import {
  UserRole,
  ShedStatus,
  BatchStatus,
  LitterCondition,
  FeedType,
  VaccineRoute,
  TaskStatus,
  PaymentStatus,
  InventoryCategory,
  ExpenseCategory,
  PaymentMethod,
  StaffRole,
  AttendanceStatus,
  AlertType,
  AlertSeverity,
  AuditAction,
} from "@broiler/shared";

// 1. User
export interface IUser extends Document {
  username: string;
  passwordHash: string;
  name: string;
  phone: string;
  role: UserRole;
  assignedShedId?: string | null;
  refreshToken?: string | null;
  isActive: boolean;
  mustChangePassword?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    username: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    passwordHash: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    role: {
      type: String,
      enum: ["admin", "worker"],
      default: "worker",
      required: true,
    },
    assignedShedId: { type: Schema.Types.ObjectId, ref: "Shed", default: null },
    refreshToken: { type: String, default: null },
    isActive: { type: Boolean, default: true },
    mustChangePassword: { type: Boolean, default: true },
  },
  { timestamps: true },
);

// 2. Shed
export interface IShed extends Document {
  name: string;
  shedNumber: number;
  capacity: number;
  status: ShedStatus;
  assignedWorkerId?: string | null;
  currentBatchId?: string | null;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const ShedSchema = new Schema<IShed>(
  {
    name: { type: String, required: true, trim: true },
    shedNumber: { type: Number, required: true, unique: true, min: 1, max: 20 },
    capacity: { type: Number, required: true, min: 1 },
    status: {
      type: String,
      enum: ["empty", "active", "cleaning"],
      default: "empty",
    },
    assignedWorkerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    currentBatchId: {
      type: Schema.Types.ObjectId,
      ref: "Batch",
      default: null,
    },
    notes: { type: String, default: "" },
  },
  { timestamps: true },
);

// 3. Batch
export interface IBatch extends Document {
  batchNumber: string;
  shedId: string;
  chicksPlaced: number;
  placementDate: string;
  expectedCloseDate: string;
  supplier: string;
  breed: string;
  chickRate: number;
  initialCost: number;
  status: BatchStatus;
  closedAt?: string;
  closeSummary?: any;
  createdAt: Date;
  updatedAt: Date;
}

const BatchSchema = new Schema<IBatch>(
  {
    batchNumber: { type: String, required: true, unique: true, trim: true },
    shedId: {
      type: Schema.Types.ObjectId,
      ref: "Shed",
      required: true,
      index: true,
    },
    chicksPlaced: { type: Number, required: true, min: 1 },
    placementDate: { type: String, required: true },
    expectedCloseDate: { type: String, required: true },
    supplier: { type: String, required: true },
    breed: { type: String, default: "Cobb 500" },
    chickRate: { type: Number, required: true, min: 0 },
    initialCost: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: ["active", "closed"],
      default: "active",
      index: true,
    },
    closedAt: { type: String },
    closeSummary: { type: Schema.Types.Mixed, default: null },
  },
  { timestamps: true },
);

// 4. DailyRecord
export interface IDailyRecord extends Document {
  batchId: string;
  shedId: string;
  date: string;
  ageInDays: number;
  openingFeedStockBags: number;
  openingBirds?: number;
  feedUsedDayShiftBags: number;
  feedUsedNightShiftBags: number;
  feedUsed24hBags: number;
  feedUsedBags: number;
  feedUsedKg: number;
  feedReceivedBags: number;
  feedTransferredOutBags: number;
  cumulativeFeedBags: number;
  closingFeedStockBags: number;
  feedStockDiscrepancyBags: number;
  hasFeedStockShortage: boolean;
  feedRemarks?: string;
  mortalityDayShift: number;
  mortalityDayCause?: string;
  mortalityNightShift: number;
  mortalityNightCause?: string;
  mortality24h: number;
  mortalityCount: number;
  mortalityCause?: string;
  cumulativeMortality: number;
  closingBirds: number;
  culls: number;
  liftedBirds?: number;
  feedType: FeedType;
  litterCondition: LitterCondition;
  notes?: string;
  photoUrl?: string;
  isLocked: boolean;
  lockedAt?: Date;
  createdBy: string;
  updatedBy?: string;
  shift?: "day" | "night" | "full";
  clientUpdatedAt?: string;
  createdAt: Date;
  updatedAt: Date;
}

const DailyRecordSchema = new Schema<IDailyRecord>(
  {
    batchId: {
      type: Schema.Types.ObjectId,
      ref: "Batch",
      required: true,
      index: true,
    },
    shedId: {
      type: Schema.Types.ObjectId,
      ref: "Shed",
      required: true,
      index: true,
    },
    date: { type: String, required: true }, // YYYY-MM-DD
    ageInDays: { type: Number, required: true, min: 0 },
    openingFeedStockBags: { type: Number, default: 0, min: 0 },
    openingBirds: { type: Number },
    feedUsedDayShiftBags: { type: Number, default: 0, min: 0 },
    feedUsedNightShiftBags: { type: Number, default: 0, min: 0 },
    feedUsed24hBags: { type: Number, default: 0, min: 0 },
    feedUsedBags: { type: Number, required: true, min: 0, default: 0 },
    feedUsedKg: { type: Number, min: 0, default: 0 }, // legacy dormant: feed counted in bags only
    feedReceivedBags: { type: Number, default: 0, min: 0 },
    feedTransferredOutBags: { type: Number, default: 0, min: 0 },
    cumulativeFeedBags: { type: Number, default: 0, min: 0 },
    closingFeedStockBags: { type: Number, default: 0 },
    feedStockDiscrepancyBags: { type: Number, default: 0 },
    hasFeedStockShortage: { type: Boolean, default: false },
    feedRemarks: { type: String, default: "" },
    mortalityDayShift: { type: Number, default: 0, min: 0 },
    mortalityDayCause: { type: String, default: "" },
    mortalityNightShift: { type: Number, default: 0, min: 0 },
    mortalityNightCause: { type: String, default: "" },
    mortality24h: { type: Number, default: 0, min: 0 },
    mortalityCount: { type: Number, required: true, min: 0, default: 0 },
    mortalityCause: { type: String, default: "" },
    cumulativeMortality: { type: Number, default: 0, min: 0 },
    closingBirds: { type: Number, default: 0, min: 0 },
    culls: { type: Number, required: true, min: 0, default: 0 },
    liftedBirds: { type: Number, default: 0, min: 0 },
    feedType: {
      type: String,
      enum: ["feed", "starter", "grower", "finisher"],
      required: true,
      default: "feed",
    },
    litterCondition: {
      type: String,
      enum: ["dry", "normal", "wet"],
      default: "normal",
    },
    notes: { type: String, default: "" },
    photoUrl: { type: String, default: "" },
    isLocked: { type: Boolean, default: false },
    lockedAt: { type: Date },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: "User" },
    shift: { type: String, enum: ["day", "night", "full"], default: "full" },
    clientUpdatedAt: { type: String },
  },
  { timestamps: true },
);
DailyRecordSchema.index({ batchId: 1, date: 1 }, { unique: true });

// 5. WeightRecord
export interface IWeightRecord extends Document {
  batchId: string;
  shedId: string;
  date: string;
  ageInDays: number;
  sampleSize: number;
  averageWeightGrams: number;
  targetWeightGrams: number;
  deviationGrams: number;
  notes?: string;
  createdBy: string;
  clientUpdatedAt?: string;
  createdAt: Date;
  updatedAt: Date;
}

const WeightRecordSchema = new Schema<IWeightRecord>(
  {
    batchId: {
      type: Schema.Types.ObjectId,
      ref: "Batch",
      required: true,
      index: true,
    },
    shedId: {
      type: Schema.Types.ObjectId,
      ref: "Shed",
      required: true,
      index: true,
    },
    date: { type: String, required: true },
    ageInDays: { type: Number, required: true, min: 0 },
    sampleSize: { type: Number, required: true, min: 1 },
    averageWeightGrams: { type: Number, required: true, min: 1 },
    targetWeightGrams: { type: Number, required: true },
    deviationGrams: { type: Number, required: true },
    notes: { type: String, default: "" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    clientUpdatedAt: { type: String },
  },
  { timestamps: true },
);

// 6. VaccinationTemplate & Tasks
export interface IVaccinationTemplate extends Document {
  name: string;
  description?: string;
  isDefault: boolean;
  schedule: Array<{
    ageInDays: number;
    vaccineName: string;
    route: VaccineRoute;
    notes?: string;
    isMandatory: boolean;
  }>;
}

const VaccinationTemplateSchema = new Schema<IVaccinationTemplate>(
  {
    name: { type: String, required: true },
    description: { type: String, default: "" },
    isDefault: { type: Boolean, default: false },
    schedule: [
      {
        ageInDays: { type: Number, required: true },
        vaccineName: { type: String, required: true },
        route: { type: String, required: true },
        notes: { type: String, default: "" },
        isMandatory: { type: Boolean, default: true },
      },
    ],
  },
  { timestamps: true },
);

export interface IVaccinationTask extends Document {
  batchId: string;
  shedId: string;
  ageInDays: number;
  dueDate: string;
  vaccineName: string;
  route: VaccineRoute;
  status: TaskStatus;
  completedAt?: string;
  completedBy?: string;
  notes?: string;
  clientUpdatedAt?: string;
  createdAt: Date;
  updatedAt: Date;
}

const VaccinationTaskSchema = new Schema<IVaccinationTask>(
  {
    batchId: {
      type: Schema.Types.ObjectId,
      ref: "Batch",
      required: true,
      index: true,
    },
    shedId: {
      type: Schema.Types.ObjectId,
      ref: "Shed",
      required: true,
      index: true,
    },
    ageInDays: { type: Number, required: true },
    dueDate: { type: String, required: true, index: true },
    vaccineName: { type: String, required: true },
    route: { type: String, required: true },
    status: {
      type: String,
      enum: ["pending", "completed", "skipped"],
      default: "pending",
      index: true,
    },
    completedAt: { type: String },
    completedBy: { type: Schema.Types.ObjectId, ref: "User" },
    notes: { type: String, default: "" },
    clientUpdatedAt: { type: String },
  },
  { timestamps: true },
);

// 7. MedicineRecord & DailyMedicineSheet
export interface IMedicineRecord extends Document {
  batchId: string;
  shedId: string;
  date: string;
  medicineName: string;
  dosage: string;
  route: string;
  reason: string;
  withdrawalPeriodDays: number;
  withdrawalEndDate: string;
  administeredBy: string;
  quantity?: number;
  unit?: string;
  cost?: number;
  category?: string;
  isVaccine?: boolean;
  clientUpdatedAt?: string;
  createdAt: Date;
  updatedAt: Date;
}

const MedicineRecordSchema = new Schema<IMedicineRecord>(
  {
    batchId: {
      type: Schema.Types.ObjectId,
      ref: "Batch",
      required: true,
      index: true,
    },
    shedId: {
      type: Schema.Types.ObjectId,
      ref: "Shed",
      required: true,
      index: true,
    },
    date: { type: String, required: true },
    medicineName: { type: String, required: true },
    dosage: { type: String, default: "As directed" },
    route: { type: String, default: "drinking_water" },
    reason: { type: String, default: "General flock health / supplement" },
    withdrawalPeriodDays: { type: Number, default: 0 },
    withdrawalEndDate: { type: String, default: "" },
    administeredBy: { type: String, default: "Worker" },
    quantity: { type: Number },
    unit: { type: String, default: "" },
    cost: { type: Number, default: 0 },
    category: { type: String, default: "supplement" },
    isVaccine: { type: Boolean, default: false },
    clientUpdatedAt: { type: String },
  },
  { timestamps: true },
);

export interface IDailyMedicineSheet extends Document {
  batchId: string;
  shedId: string;
  date: string;
  items: Array<{
    name: string;
    category: string;
    isVaccine: boolean;
    dosage?: string;
    quantity?: number;
    unit?: string;
    cost?: number;
    route?: string;
    notes?: string;
  }>;
  recordedBy: string;
  clientUpdatedAt?: string;
  createdAt: Date;
  updatedAt: Date;
}

const DailyMedicineSheetSchema = new Schema<IDailyMedicineSheet>(
  {
    batchId: {
      type: Schema.Types.ObjectId,
      ref: "Batch",
      required: true,
      index: true,
    },
    shedId: {
      type: Schema.Types.ObjectId,
      ref: "Shed",
      required: true,
      index: true,
    },
    date: { type: String, required: true, index: true },
    items: [
      {
        name: { type: String, required: true },
        category: { type: String, default: "supplement" },
        isVaccine: { type: Boolean, default: false },
        dosage: { type: String, default: "" },
        quantity: { type: Number },
        unit: { type: String, default: "" },
        cost: { type: Number, default: 0 },
        route: { type: String, default: "drinking_water" },
        notes: { type: String, default: "" },
      },
    ],
    recordedBy: { type: Schema.Types.ObjectId, ref: "User" },
    clientUpdatedAt: { type: String },
  },
  { timestamps: true },
);
DailyMedicineSheetSchema.index({ batchId: 1, date: 1 }, { unique: true });

// 8. Feed Models
export interface IFeedPurchase extends Document {
  supplier: string;
  date: string;
  invoiceNo?: string;
  feedType: FeedType;
  bags: number;
  bagWeightKg: number;
  totalKg: number;
  ratePerBag: number;
  totalAmount: number;
  paymentStatus: PaymentStatus;
  amountPaid: number;
  paidAmount?: number;
  balanceAmount: number;
  status?: "PAID" | "PARTIAL" | "PENDING";
  payments?: Array<{
    amount: number;
    date: string;
    paymentMethod: string;
    notes?: string;
    recordedBy?: string;
    createdAt?: string;
  }>;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const FeedPurchaseSchema = new Schema<IFeedPurchase>(
  {
    supplier: { type: String, required: true },
    date: { type: String, required: true, index: true },
    invoiceNo: { type: String, default: "" },
    feedType: {
      type: String,
      enum: ["feed", "starter", "grower", "finisher"],
      required: true,
    },
    bags: { type: Number, required: true, min: 1 },
    bagWeightKg: { type: Number, default: 50 }, // legacy dormant
    totalKg: { type: Number, default: 0 }, // legacy dormant
    ratePerBag: { type: Number, required: true, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    paymentStatus: {
      type: String,
      enum: ["paid", "partial", "pending"],
      default: "pending",
    },
    amountPaid: { type: Number, default: 0 },
    paidAmount: { type: Number, default: 0 },
    balanceAmount: { type: Number, default: 0 },
    status: { type: String, enum: ["PAID", "PARTIAL", "PENDING"], default: "PENDING" },
    payments: [
      {
        amount: { type: Number, required: true },
        date: { type: String, required: true },
        paymentMethod: { type: String, default: "cash" },
        notes: { type: String, default: "" },
        recordedBy: { type: String, default: "" },
        createdAt: { type: String, default: "" },
      },
    ],
    notes: { type: String, default: "" },
  },
  { timestamps: true },
);

export interface IFeedIssue extends Document {
  date: string;
  shedId: string;
  batchId: string;
  feedType: FeedType;
  bags: number;
  bagWeightKg: number;
  totalKg: number;
  issuedTo?: string;
  issuedBy: string;
  notes?: string;
  clientUpdatedAt?: string;
  createdAt: Date;
  updatedAt: Date;
}

const FeedIssueSchema = new Schema<IFeedIssue>(
  {
    date: { type: String, required: true, index: true },
    shedId: {
      type: Schema.Types.ObjectId,
      ref: "Shed",
      required: true,
      index: true,
    },
    batchId: {
      type: Schema.Types.ObjectId,
      ref: "Batch",
      required: true,
      index: true,
    },
    feedType: {
      type: String,
      enum: ["feed", "starter", "grower", "finisher"],
      required: true,
    },
    bags: { type: Number, required: true, min: 0.1 },
    bagWeightKg: { type: Number, default: 50 }, // legacy dormant
    totalKg: { type: Number, default: 0 }, // legacy dormant
    issuedTo: { type: String, default: "" },
    issuedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    notes: { type: String, default: "" },
    clientUpdatedAt: { type: String },
  },
  { timestamps: true },
);

export interface IFeedStock extends Document {
  feedType: FeedType;
  currentBags: number;
  currentKg: number;
  reorderThresholdBags: number;
  bagWeightKg: number;
  lastUpdated: Date;
}

const FeedStockSchema = new Schema<IFeedStock>(
  {
    feedType: {
      type: String,
      enum: ["feed", "starter", "grower", "finisher"],
      required: true,
      unique: true,
    },
    currentBags: { type: Number, default: 0 },
    currentKg: { type: Number, default: 0 },
    reorderThresholdBags: { type: Number, default: 20 },
    bagWeightKg: { type: Number, default: 50 },
    lastUpdated: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

export interface IFeedTransfer extends Document {
  date: string;
  partyName: string;
  type: "transfer_in" | "transfer_out";
  brand: string;
  feedType: FeedType;
  bags: number;
  bagWeightKg: number;
  notes?: string;
  recordedBy: string;
  clientUpdatedAt?: string;
  createdAt: Date;
  updatedAt: Date;
}

const FeedTransferSchema = new Schema<IFeedTransfer>(
  {
    date: { type: String, required: true, index: true },
    partyName: { type: String, required: true, index: true },
    type: {
      type: String,
      enum: ["transfer_in", "transfer_out"],
      required: true,
      index: true,
    },
    brand: { type: String, required: true },
    feedType: {
      type: String,
      enum: ["feed", "starter", "grower", "finisher"],
      required: true,
    },
    bags: { type: Number, required: true, min: 0.1 },
    bagWeightKg: { type: Number, default: 50.0 }, // legacy dormant
    notes: { type: String, default: "" },
    recordedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    clientUpdatedAt: { type: String },
  },
  { timestamps: true },
);

// 9. InventoryItem
export interface IInventoryItem extends Document {
  category: InventoryCategory;
  name: string;
  quantity: number;
  unit: string;
  expiryDate?: string;
  reorderLevel: number;
  location?: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const InventoryItemSchema = new Schema<IInventoryItem>(
  {
    category: {
      type: String,
      enum: ["medicine", "equipment", "consumable"],
      required: true,
    },
    name: { type: String, required: true },
    quantity: { type: Number, required: true, default: 0 },
    unit: { type: String, required: true },
    expiryDate: { type: String, default: null },
    reorderLevel: { type: Number, default: 5 },
    location: { type: String, default: "" },
    notes: { type: String, default: "" },
  },
  { timestamps: true },
);

// 10. Expense
export interface IExpense extends Document {
  batchId?: string | null;
  category: ExpenseCategory;
  amount: number;
  date: string;
  description: string;
  receiptNo?: string;
  paymentMethod: PaymentMethod;
  paidTo?: string;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const ExpenseSchema = new Schema<IExpense>(
  {
    batchId: {
      type: Schema.Types.ObjectId,
      ref: "Batch",
      default: null,
      index: true,
    },
    category: {
      type: String,
      enum: [
        "chicks",
        "feed",
        "medicine",
        "electricity",
        "labour",
        "fuel_generator",
        "transport",
        "maintenance",
        "food_tea",
        "misc",
      ],
      required: true,
      index: true,
    },
    amount: { type: Number, required: true, min: 0 },
    date: { type: String, required: true, index: true },
    description: { type: String, required: true },
    receiptNo: { type: String, default: "" },
    paymentMethod: {
      type: String,
      enum: ["cash", "bank_transfer", "check", "other"],
      default: "cash",
    },
    paidTo: { type: String, default: "" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

// 11. Sale & BuyerPayment
export interface ISale extends Document {
  batchId: string;
  shedId: string;
  lotNumber: number;
  buyerName: string;
  buyerPhone?: string;
  date: string;
  birdsSold: number;
  isManualBirdCountOverride: boolean;
  overrideReason?: string;
  totalLiveWeightKg: number;
  averageWeightKg: number;
  ratePerKg: number;
  /** Extra charges on same lifting (medicine, crates, etc.) — part of Credit. */
  extraAmount?: number;
  extraDescription?: string;
  totalAmount: number;
  amountPaid: number;
  balanceAmount: number;
  paymentStatus: PaymentStatus;
  vehicleNo?: string;
  notes?: string;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const SaleSchema = new Schema<ISale>(
  {
    batchId: {
      type: Schema.Types.ObjectId,
      ref: "Batch",
      required: true,
      index: true,
    },
    shedId: {
      type: Schema.Types.ObjectId,
      ref: "Shed",
      required: true,
      index: true,
    },
    lotNumber: { type: Number, default: 1 },
    buyerName: { type: String, required: true, index: true },
    buyerPhone: { type: String, default: "" },
    date: { type: String, required: true, index: true },
    birdsSold: { type: Number, required: true, min: 1 },
    isManualBirdCountOverride: { type: Boolean, default: false },
    overrideReason: { type: String, default: "" },
    totalLiveWeightKg: { type: Number, required: true, min: 0.1 },
    averageWeightKg: { type: Number, required: true },
    ratePerKg: { type: Number, required: true, min: 0 }, // Manually editable
    extraAmount: { type: Number, default: 0, min: 0 },
    extraDescription: { type: String, default: "" },
    totalAmount: { type: Number, required: true },
    amountPaid: { type: Number, default: 0 },
    balanceAmount: { type: Number, default: 0 },
    paymentStatus: {
      type: String,
      enum: ["paid", "partial", "pending"],
      default: "pending",
    },
    vehicleNo: { type: String, default: "" },
    notes: { type: String, default: "" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

export interface IBuyerPayment extends Document {
  buyerName: string;
  buyerPhone?: string;
  saleId?: string;
  date: string;
  amount: number;
  paymentMethod: PaymentMethod;
  receiptNo?: string;
  notes?: string;
  receivedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const BuyerPaymentSchema = new Schema<IBuyerPayment>(
  {
    buyerName: { type: String, required: true, index: true },
    buyerPhone: { type: String, default: "" },
    saleId: { type: Schema.Types.ObjectId, ref: "Sale" },
    date: { type: String, required: true },
    amount: { type: Number, required: true, min: 0 },
    paymentMethod: {
      type: String,
      enum: ["cash", "bank_transfer", "check", "other"],
      default: "cash",
    },
    receiptNo: { type: String, default: "" },
    notes: { type: String, default: "" },
    receivedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

// Buyer master record: a buyer exists even before/without any sale
// (zero-row buyer in Buyer Khata). Identity is the normalized name
// (nameKey); the row id is deterministic (buyer_<hash of nameKey>)
// so concurrent creates/backfills converge on one row.
export interface IBuyer extends Document {
  buyerName: string;
  nameKey: string;
  buyerPhone?: string;
  createdBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const BuyerSchema = new Schema<IBuyer>(
  {
    buyerName: { type: String, required: true, trim: true, index: true },
    nameKey: { type: String, required: true, unique: true, index: true },
    buyerPhone: { type: String, default: "" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true },
);
// 12. Staff, Attendance & Advances
export interface IStaff extends Document {
  name: string;
  phone: string;
  role: StaffRole;
  assignedShedId?: string | null;
  /** Login worker this labour row belongs to, when auto-linked. */
  userId?: string | null;
  dailyWage: number;
  /** Current monthly salary rate (latest salaryHistory entry). */
  monthlySalary?: number;
  /** Salary rates by effective month; earlier months never change
   * when a later entry is added. Stored in staff.data JSONB. */
  salaryHistory?: Array<{ effectiveMonth: string; monthlySalary: number }>;
  status: "active" | "inactive";
  joiningDate: string;
  /** When labour left / chor gaya (YYYY-MM-DD). */
  leavingDate?: string;
  notes?: string;
  /** Soft-delete tombstone: labour row removed from every list, but kept
   * so worker-login sync never recreates a deleted linked labour. */
  isDeleted?: boolean;
  deletedAt?: string;
  createdAt: Date;
  updatedAt: Date;
}

const StaffSchema = new Schema<IStaff>(
  {
    name: { type: String, required: true },
    phone: { type: String, required: true },
    role: {
      type: String,
      enum: ["worker", "admin", "other"],
      default: "worker",
    },
    assignedShedId: { type: Schema.Types.ObjectId, ref: "Shed", default: null },
    userId: { type: String, default: null },
    dailyWage: { type: Number, required: true, min: 0 },
    monthlySalary: { type: Number, min: 0, default: 0 },
    salaryHistory: {
      type: [
        {
          effectiveMonth: { type: String, required: true },
          monthlySalary: { type: Number, required: true, min: 0 },
        },
      ],
      default: [],
    },
    status: { type: String, enum: ["active", "inactive"], default: "active" },
    joiningDate: { type: String, required: true },
    leavingDate: { type: String, default: "" },
    notes: { type: String, default: "" },
    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: String, default: "" },
  },
  { timestamps: true },
);

export interface IAttendance extends Document {
  staffId: string;
  date: string;
  status: AttendanceStatus;
  dailyWageAmount: number;
  advanceDeduction: number;
  notes?: string;
  recordedBy: string;
  clientUpdatedAt?: string;
  createdAt: Date;
  updatedAt: Date;
}

const AttendanceSchema = new Schema<IAttendance>(
  {
    staffId: {
      type: Schema.Types.ObjectId,
      ref: "Staff",
      required: true,
      index: true,
    },
    date: { type: String, required: true },
    status: {
      type: String,
      enum: ["present", "absent", "half_day", "leave"],
      required: true,
    },
    dailyWageAmount: { type: Number, default: 0 },
    advanceDeduction: { type: Number, default: 0 },
    notes: { type: String, default: "" },
    recordedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    clientUpdatedAt: { type: String },
  },
  { timestamps: true },
);
AttendanceSchema.index({ staffId: 1, date: 1 }, { unique: true });

export interface IStaffAdvance extends Document {
  staffId: string;
  date: string;
  amount: number;
  reason?: string;
  status: "pending" | "deducted";
  createdAt: Date;
  updatedAt: Date;
}

const StaffAdvanceSchema = new Schema<IStaffAdvance>(
  {
    staffId: {
      type: Schema.Types.ObjectId,
      ref: "Staff",
      required: true,
      index: true,
    },
    date: { type: String, required: true },
    amount: { type: Number, required: true, min: 1 },
    reason: { type: String, default: "" },
    status: { type: String, enum: ["pending", "deducted"], default: "pending" },
  },
  { timestamps: true },
);

export interface IStaffSalaryPayment extends Document {
  staffId: string;
  /** Payment date YYYY-MM-DD. */
  date: string;
  /** Salary month paid for, YYYY-MM. */
  month: string;
  amount: number;
  note?: string;
  createdBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const StaffSalaryPaymentSchema = new Schema<IStaffSalaryPayment>(
  {
    staffId: {
      type: Schema.Types.ObjectId,
      ref: "Staff",
      required: true,
      index: true,
    },
    date: { type: String, required: true },
    month: { type: String, required: true },
    amount: { type: Number, required: true, min: 1 },
    note: { type: String, default: "" },
    createdBy: { type: String, default: "" },
  },
  { timestamps: true },
);

// 13. Alert
export interface IAlert extends Document {
  type: AlertType;
  severity: AlertSeverity;
  title: string;
  message: string;
  shedId?: string;
  shedNumber?: number;
  batchId?: string;
  entityId?: string;
  isResolved: boolean;
  resolvedAt?: Date;
  resolvedBy?: string;
  createdAt: Date;
}

const AlertSchema = new Schema<IAlert>({
  type: {
    type: String,
    enum: [
      "mortality_spike",
      "weekly_mortality_alert",
      "feed_shortage_alert",
      "missed_daily_entry",
      "missed_shift_entry",
      "vaccine_due",
      "vaccine_overdue",
      "low_feed_stock",
      "medicine_near_expiry",
      "pending_payment",
    ],
    required: true,
    index: true,
  },
  severity: {
    type: String,
    enum: ["info", "warning", "critical"],
    default: "info",
  },
  title: { type: String, required: true },
  message: { type: String, required: true },
  shedId: { type: Schema.Types.ObjectId, ref: "Shed" },
  shedNumber: { type: Number },
  batchId: { type: Schema.Types.ObjectId, ref: "Batch" },
  entityId: { type: String },
  isResolved: { type: Boolean, default: false, index: true },
  resolvedAt: { type: Date },
  resolvedBy: { type: Schema.Types.ObjectId, ref: "User" },
  createdAt: { type: Date, default: Date.now, index: true },
});

// 14. AuditLog
export interface IAuditLog extends Document {
  entityType: string;
  entityId: string;
  action: AuditAction;
  performedBy: string;
  previousState?: any;
  newState?: any;
  timestamp: Date;
}

const AuditLogSchema = new Schema<IAuditLog>({
  entityType: { type: String, required: true, index: true },
  entityId: { type: String, required: true, index: true },
  action: {
    type: String,
    enum: ["CREATE", "UPDATE", "DELETE", "SYNC", "UNLOCK"],
    required: true,
  },
  performedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  previousState: { type: Schema.Types.Mixed, default: null },
  newState: { type: Schema.Types.Mixed, default: null },
  timestamp: { type: Date, default: Date.now },
});

// 15. FarmSettings
export interface IFarmSettings extends Document {
  farmName: string;
  location: string;
  ownerName: string;
  phone: string;
  totalSheds: number;
  defaultFeedBagWeightKg: number;
  currency: string;
  defaultLanguage: "en" | "ur";
  batchScope: "per_shed" | "multi_shed";
  showFeedBrandManagement: boolean;
  showHatcheriesBreedsCatalog: boolean;
  alertThresholds: {
    mortalitySpikePercentDaily: number;
    mortalitySpikePercent3Day: number;
    weeklyMortalityAlertPercent: number;
    stockShortageAlert: boolean;
    missedShiftEntryAlert: boolean;
    lowFeedStockBags: number;
    medicineExpiryWarningDays: number;
    paymentOverdueDays: number;
  };
}

const FarmSettingsSchema = new Schema<IFarmSettings>(
  {
    farmName: { type: String, default: "Al-Barakah Broiler Farm" },
    location: { type: String, default: "Okara, Punjab, Pakistan" },
    ownerName: { type: String, default: "Farm Owner" },
    phone: { type: String, default: "0300-1234567" },
    totalSheds: { type: Number, default: 5 },
    defaultFeedBagWeightKg: { type: Number, default: 50.0 },
    currency: { type: String, default: "PKR" },
    defaultLanguage: { type: String, enum: ["en", "ur"], default: "ur" },
    batchScope: {
      type: String,
      enum: ["per_shed", "multi_shed"],
      default: "per_shed",
    },
    showFeedBrandManagement: { type: Boolean, default: true },
    showHatcheriesBreedsCatalog: { type: Boolean, default: true },
    alertThresholds: {
      mortalitySpikePercentDaily: { type: Number, default: 1.0 },
      mortalitySpikePercent3Day: { type: Number, default: 2.0 },
      weeklyMortalityAlertPercent: { type: Number, default: 3.0 },
      stockShortageAlert: { type: Boolean, default: true },
      missedShiftEntryAlert: { type: Boolean, default: true },
      lowFeedStockBags: { type: Number, default: 20 },
      medicineExpiryWarningDays: { type: Number, default: 30 },
      paymentOverdueDays: { type: Number, default: 14 },
    },
  },
  { timestamps: true },
);

// ---------------------------------------------------------------------------
// New Sheets models (REQUIREMENTS §2 / §4) — do not replace existing modules
// ---------------------------------------------------------------------------

export interface IDailyKharchaEntry extends Document {
  date: string;
  description: string;
  amount: number;
  batchId?: string | null;
  notes?: string;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const DailyKharchaEntrySchema = new Schema<IDailyKharchaEntry>(
  {
    date: { type: String, required: true, index: true },
    description: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 0 },
    batchId: { type: Schema.Types.ObjectId, ref: "Batch", default: null },
    notes: { type: String, default: "" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

export interface IMedicineReceive extends Document {
  date: string;
  supplier: string;
  medicineName: string;
  quantity: number;
  unit: string;
  amount: number;
  receivedBy?: string;
  signed?: boolean;
  notes?: string;
  /** Linked farm expense posted when this receive is recorded. */
  expenseId?: string | null;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const MedicineReceiveSchema = new Schema<IMedicineReceive>(
  {
    date: { type: String, required: true, index: true },
    supplier: { type: String, required: true, trim: true },
    medicineName: { type: String, required: true, trim: true, index: true },
    quantity: { type: Number, required: true, min: 0 },
    unit: { type: String, default: "litre" },
    amount: { type: Number, default: 0, min: 0 },
    receivedBy: { type: String, default: "" },
    signed: { type: Boolean, default: false },
    notes: { type: String, default: "" },
    expenseId: { type: String, default: null },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

export interface IMedicineOut extends Document {
  date: string;
  medicineName: string;
  quantity: number;
  unit: string;
  destinationFarm: string;
  reason?: string;
  chargedTo?: string;
  linkReceiveId?: string | null;
  notes?: string;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const MedicineOutSchema = new Schema<IMedicineOut>(
  {
    date: { type: String, required: true, index: true },
    medicineName: { type: String, required: true, trim: true, index: true },
    quantity: { type: Number, required: true, min: 0 },
    unit: { type: String, default: "litre" },
    destinationFarm: { type: String, required: true, trim: true },
    reason: { type: String, default: "" },
    chargedTo: { type: String, default: "" },
    linkReceiveId: {
      type: Schema.Types.ObjectId,
      ref: "MedicineReceive",
      default: null,
    },
    notes: { type: String, default: "" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true },
);

import { createNeonModel, NeonModel } from "../config/neonModel";

export const User: NeonModel<IUser> = createNeonModel<IUser>("users");
export const Shed: NeonModel<IShed> = createNeonModel<IShed>("sheds");
export const Batch: NeonModel<IBatch> = createNeonModel<IBatch>("batches");
export const DailyRecord: NeonModel<IDailyRecord> = createNeonModel<IDailyRecord>("daily_records");
export const WeightRecord: NeonModel<IWeightRecord> = createNeonModel<IWeightRecord>("weight_records");
export const VaccinationTemplate: NeonModel<IVaccinationTemplate> = createNeonModel<IVaccinationTemplate>("vaccination_templates");
export const VaccinationTask: NeonModel<IVaccinationTask> = createNeonModel<IVaccinationTask>("vaccination_tasks");
export const MedicineRecord: NeonModel<IMedicineRecord> = createNeonModel<IMedicineRecord>("medicine_records");
export const DailyMedicineSheet: NeonModel<IDailyMedicineSheet> = createNeonModel<IDailyMedicineSheet>("daily_medicine_sheets");
export const FeedPurchase: NeonModel<IFeedPurchase> = createNeonModel<IFeedPurchase>("feed_purchases");
export const FeedIssue: NeonModel<IFeedIssue> = createNeonModel<IFeedIssue>("feed_issues");
export const FeedStock: NeonModel<IFeedStock> = createNeonModel<IFeedStock>("feed_stock");
export const FeedTransfer: NeonModel<IFeedTransfer> = createNeonModel<IFeedTransfer>("feed_transfers");
export const InventoryItem: NeonModel<IInventoryItem> = createNeonModel<IInventoryItem>("inventory_items");
export const Expense: NeonModel<IExpense> = createNeonModel<IExpense>("expenses");
export const Sale: NeonModel<ISale> = createNeonModel<ISale>("sales");
export const BuyerPayment: NeonModel<IBuyerPayment> = createNeonModel<IBuyerPayment>("buyer_payments");
export const Buyer: NeonModel<IBuyer> = createNeonModel<IBuyer>("buyers");
export const Staff: NeonModel<IStaff> = createNeonModel<IStaff>("staff");
export const Attendance: NeonModel<IAttendance> = createNeonModel<IAttendance>("attendance");
export const StaffAdvance: NeonModel<IStaffAdvance> = createNeonModel<IStaffAdvance>("staff_advances");
// JSONB model like staff_advances: ensureJsonbTable creates the
// staff_salary_payments table on first use, no migration needed.
export const StaffSalaryPayment: NeonModel<IStaffSalaryPayment> =
  createNeonModel<IStaffSalaryPayment>("staff_salary_payments");
export const Alert: NeonModel<IAlert> = createNeonModel<IAlert>("alerts");
export const AuditLog: NeonModel<IAuditLog> = createNeonModel<IAuditLog>("audit_logs");
export const FarmSettings: NeonModel<IFarmSettings> = createNeonModel<IFarmSettings>("farm_settings");
export const DailyKharchaEntry: NeonModel<IDailyKharchaEntry> =
  createNeonModel<IDailyKharchaEntry>("daily_kharcha_entries");
export const MedicineReceive: NeonModel<IMedicineReceive> =
  createNeonModel<IMedicineReceive>("medicine_receives");
export const MedicineOut: NeonModel<IMedicineOut> =
  createNeonModel<IMedicineOut>("medicine_outs");
