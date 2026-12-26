import { Batch } from "../models";

describe("NeonQuery Promise helpers", () => {
  it("supports catch/finally like a real Promise", () => {
    const query: any = Batch.findById("batch_missing");
    expect(typeof query.then).toBe("function");
    expect(typeof query.catch).toBe("function");
    expect(typeof query.finally).toBe("function");
  });

  it("keeps catch/finally after sort/populate/select/lean/limit/skip chains", () => {
    // Regression: "Batch.findById(...).catch is not a function" on
    // delete entries — every chain step must stay promise-like.
    const chains: any[] = [
      Batch.find({}),
      Batch.findOne({}),
      Batch.findById("batch_missing").populate("shedId"),
      Batch.find({}).sort({ date: 1 }),
      Batch.find({}).sort({ date: 1 }).limit(5).skip(0),
      Batch.findById("batch_missing").select("shedId"),
      Batch.find({}).lean(),
    ];
    for (const query of chains) {
      expect(typeof query.then).toBe("function");
      expect(typeof query.catch).toBe("function");
      expect(typeof query.finally).toBe("function");
    }
  });
});
