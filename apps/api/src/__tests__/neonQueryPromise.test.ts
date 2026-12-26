import { Batch } from "../models";

describe("NeonQuery Promise helpers", () => {
  it("supports catch/finally like a real Promise", () => {
    const query: any = Batch.findById("batch_missing");
    expect(typeof query.then).toBe("function");
    expect(typeof query.catch).toBe("function");
    expect(typeof query.finally).toBe("function");
  });
});
