import request from "supertest";
import bcrypt from "bcryptjs";
import {
  setupTestEnvironment,
  teardownTestEnvironment,
  clearDatabase,
} from "./setup";
import { User, Shed, Batch, DailyRecord } from "../models";
import { Express } from "express";

describe("RBAC & Shed Boundary Enforcement Tests", () => {
  let app: Express;
  let adminToken: string;
  let worker1Token: string;
  let adminUserId: string;
  let workerUserId: string;
  let shed1Id: string;
  let shed2Id: string;
  let batch1Id: string;
  let batch2Id: string;

  beforeAll(async () => {
    const env = await setupTestEnvironment();
    app = env.app;
  });

  afterAll(async () => {
    await teardownTestEnvironment();
  });

  beforeEach(async () => {
    await clearDatabase();

    // Use high shed numbers to avoid colliding with live Neon sheds 1–6
    const suffix = Date.now() % 100000;
    const shed1 = await Shed.create({
      name: `RBAC Test Shed A ${suffix}`,
      shedNumber: 900000 + (suffix % 1000),
      capacity: 5000,
      status: "active",
    });
    const shed2 = await Shed.create({
      name: `RBAC Test Shed B ${suffix}`,
      shedNumber: 901000 + (suffix % 1000),
      capacity: 5000,
      status: "active",
    });
    shed1Id = shed1._id.toString();
    shed2Id = shed2._id.toString();

    // Create Batch 1 in Shed 1
    const batch1 = await Batch.create({
      batchNumber: "FLOCK-S1-TEST",
      shedId: shed1._id,
      chicksPlaced: 5000,
      placementDate: "2026-03-01",
      expectedCloseDate: "2026-04-10",
      supplier: "National Hatchery",
      breed: "Cobb 500",
      chickRate: 110,
      initialCost: 550000,
      status: "active",
    });
    batch1Id = batch1._id.toString();
    shed1.currentBatchId = batch1._id as any;
    await shed1.save();

    // Create Batch 2 in Shed 2
    const batch2 = await Batch.create({
      batchNumber: "FLOCK-S2-TEST",
      shedId: shed2._id,
      chicksPlaced: 5000,
      placementDate: "2026-03-05",
      expectedCloseDate: "2026-04-15",
      supplier: "National Hatchery",
      breed: "Ross 308",
      chickRate: 110,
      initialCost: 550000,
      status: "active",
    });
    batch2Id = batch2._id.toString();
    shed2.currentBatchId = batch2._id as any;
    await shed2.save();

    // Unique usernames so tests do not collide with live Neon users (admin/worker1)
    const adminUser = `rbac_admin_${suffix}`;
    const workerUser = `rbac_worker_${suffix}`;
    const adminPassHash = await bcrypt.hash("admin123", 10);
    const adminDoc = await User.create({
      username: adminUser,
      passwordHash: adminPassHash,
      name: "Owner Admin",
      phone: "03001111111",
      role: "admin",
      isActive: true,
    });
    adminUserId = String(adminDoc._id || adminDoc.id);

    const workerPassHash = await bcrypt.hash("worker123", 10);
    const workerDoc = await User.create({
      username: workerUser,
      passwordHash: workerPassHash,
      name: "Worker Shed 1",
      phone: "03002222222",
      role: "worker",
      assignedShedId: shed1._id,
      isActive: true,
    });
    workerUserId = String(workerDoc._id || workerDoc.id);

    const adminLogin = await request(app)
      .post("/api/auth/login")
      .send({ username: adminUser, password: "admin123" });
    adminToken = adminLogin.body.data.accessToken;

    const workerLogin = await request(app)
      .post("/api/auth/login")
      .send({ username: workerUser, password: "worker123" });
    worker1Token = workerLogin.body.data.accessToken;
  });

  it("strictly forbids worker from accessing financial endpoints (expenses)", async () => {
    const res = await request(app)
      .get("/api/expenses")
      .set("Authorization", `Bearer ${worker1Token}`);

    expect(res.status).toBe(403);
    expect(res.body.error).toContain("Admin access required");
  });

  it("strictly forbids worker from accessing sales endpoints", async () => {
    const res = await request(app)
      .get("/api/sales")
      .set("Authorization", `Bearer ${worker1Token}`);

    expect(res.status).toBe(403);
    expect(res.body.error).toContain("Admin access required");
  });

  it("strictly forbids worker from accessing the admin dashboard", async () => {
    const res = await request(app)
      .get("/api/dashboard")
      .set("Authorization", `Bearer ${worker1Token}`);

    expect(res.status).toBe(403);
    expect(res.body.error).toContain("Admin access required");
  });

  it("forbids worker from creating a daily record for another shed (Shed 2)", async () => {
    const todayStr = new Date().toISOString().split("T")[0];
    const res = await request(app)
      .post("/api/daily-records")
      .set("Authorization", `Bearer ${worker1Token}`)
      .send({
        batchId: batch2Id,
        shedId: shed2Id,
        date: todayStr,
        mortalityCount: 5,
        culls: 0,
        feedUsedBags: 6,
        feedType: "starter",
        litterCondition: "normal",
      });

    expect(res.status).toBe(403);
    expect(res.body.error).toContain("assigned shed");
  });

  it("allows worker to create a daily record for their assigned shed (Shed 1)", async () => {
    const todayStr = new Date().toISOString().split("T")[0];
    const res = await request(app)
      .post("/api/daily-records")
      .set("Authorization", `Bearer ${worker1Token}`)
      .send({
        batchId: batch1Id,
        shedId: shed1Id,
        date: todayStr,
        mortalityCount: 3,
        culls: 1,
        feedUsedBags: 7,
        feedType: "starter",
        litterCondition: "normal",
      });

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.feedUsedKg).toBe(350); // 7 bags * 50kg = 350kg
  });

  it("never locks records: worker edits and deletes a legacy locked record", async () => {
    const record = await DailyRecord.create({
      batchId: batch1Id,
      shedId: shed1Id,
      date: "2026-03-02",
      ageInDays: 1,
      mortalityCount: 2,
      culls: 0,
      feedUsedBags: 5,
      feedUsedKg: 250,
      feedType: "starter",
      litterCondition: "normal",
      isLocked: true,
      createdBy: workerUserId as any,
    });

    // Legacy isLocked=true must not block the assigned shed's worker.
    const editRes = await request(app)
      .put(`/api/daily-records/${record._id}`)
      .set("Authorization", `Bearer ${worker1Token}`)
      .send({ mortalityCount: 4, shedId: shed1Id });

    expect(editRes.status).toBe(200);
    expect(editRes.body.data.mortalityCount).toBe(4);
    expect(editRes.body.data.isLocked).toBe(false);

    // Re-saving the same date updates the same row (no duplicate).
    const againRes = await request(app)
      .post(`/api/daily-records`)
      .set("Authorization", `Bearer ${worker1Token}`)
      .send({
        batchId: batch1Id,
        shedId: shed1Id,
        date: "2026-03-02",
        mortalityDayShift: 3,
        mortalityNightShift: 2,
        mortalityCount: 5,
        feedUsedDayShiftBags: 5,
        feedUsedBags: 5,
      });
    expect(againRes.status).toBe(200);
    expect(String(againRes.body.data._id || againRes.body.data.id)).toBe(
      String(record._id),
    );
    expect(againRes.body.data.mortalityCount).toBe(5);

    // Delete is not locked either.
    const deleteRes = await request(app)
      .delete(`/api/daily-records/${record._id}`)
      .set("Authorization", `Bearer ${worker1Token}`);
    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.data.deleted).toBe(true);
  });

  it("forbids worker GET /sheds/:id for another shed (params.id hardening)", async () => {
    const res = await request(app)
      .get(`/api/sheds/${shed2Id}`)
      .set("Authorization", `Bearer ${worker1Token}`);

    expect(res.status).toBe(403);
    expect(res.body.error).toContain("assigned shed");
  });

  it("allows worker GET /sheds/:id for assigned shed", async () => {
    const res = await request(app)
      .get(`/api/sheds/${shed1Id}`)
      .set("Authorization", `Bearer ${worker1Token}`);

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it("forbids worker weight create without shedId/batchId context", async () => {
    const res = await request(app)
      .post("/api/weights")
      .set("Authorization", `Bearer ${worker1Token}`)
      .send({
        date: "2026-03-10",
        ageInDays: 10,
        sampleSize: 50,
        averageWeightGrams: 280,
      });

    expect([400, 403]).toContain(res.status);
    expect(res.status).not.toBe(201);
  });

  it("forbids worker from updating another shed daily record by id alone", async () => {
    const foreign = await DailyRecord.create({
      batchId: batch2Id,
      shedId: shed2Id,
      date: "2026-03-06",
      ageInDays: 1,
      mortalityCount: 1,
      culls: 0,
      feedUsedBags: 4,
      feedUsedKg: 200,
      feedType: "starter",
      litterCondition: "normal",
      isLocked: false,
      createdBy: adminUserId as any,
    });

    const res = await request(app)
      .put(`/api/daily-records/${foreign._id}`)
      .set("Authorization", `Bearer ${worker1Token}`)
      .send({ mortalityCount: 99 });

    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/assigned shed|Forbidden/i);
  });

  it("allows admin GET any shed", async () => {
    const res = await request(app)
      .get(`/api/sheds/${shed2Id}`)
      .set("Authorization", `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
  });
});
