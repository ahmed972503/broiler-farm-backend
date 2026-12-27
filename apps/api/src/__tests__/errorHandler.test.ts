import { errorHandler } from "../middleware/errorHandler";

function run(err: any) {
  const res: any = {
    statusCode: 0,
    body: null,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: any) {
      this.body = body;
      return this;
    },
  };
  const spy = jest.spyOn(console, "error").mockImplementation(() => {});
  errorHandler(err, {} as any, res, (() => {}) as any);
  spy.mockRestore();
  return res;
}

describe("errorHandler Postgres constraint messages", () => {
  it("23505 unique violation -> 409 clean, no raw detail", () => {
    const res = run({
      code: "23505",
      detail: "Key (batch_id, date)=(x, 2026-12-27) already exists.",
      message: 'duplicate key value violates unique constraint "daily_records_pkey"',
    });
    expect(res.statusCode).toBe(409);
    expect(res.body.error).toContain("already exists");
    expect(res.body.error).not.toContain("daily_records");
    expect(res.body.error).not.toContain("batch_id");
  });

  it("23503 FK violation -> 409 clean, no raw detail", () => {
    const res = run({
      code: "23503",
      detail: 'Key (id)=(shed_1) is still referenced from table "batches".',
      message: 'update or delete on table "sheds" violates foreign key constraint',
    });
    expect(res.statusCode).toBe(409);
    expect(res.body.error).toContain("linked to another record");
    expect(res.body.error).not.toContain("sheds");
    expect(res.body.error).not.toContain("foreign key");
  });

  it("23514 check violation -> 400 clean, no raw detail", () => {
    const res = run({
      code: "23514",
      message: 'new row for relation "daily_records" violates check constraint "mortality_nonnegative"',
    });
    expect(res.statusCode).toBe(400);
    expect(res.body.error).toContain("not valid");
    expect(res.body.error).not.toContain("daily_records");
    expect(res.body.error).not.toContain("constraint");
  });

  it("unknown 500 does not leak raw message", () => {
    const res = run(new Error("connect ECONNREFUSED 10.0.0.1:5432 password=hunter2"));
    expect(res.statusCode).toBe(500);
    expect(res.body.error).not.toContain("ECONNREFUSED");
    expect(res.body.error).not.toContain("hunter2");
  });

  it("known 4xx message passes through", () => {
    const err: any = new Error("Shed not found");
    err.statusCode = 404;
    const res = run(err);
    expect(res.statusCode).toBe(404);
    expect(res.body.error).toBe("Shed not found");
  });
});
