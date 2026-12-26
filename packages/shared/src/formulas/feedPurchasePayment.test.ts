import {
  summarizeFeedPurchase,
  applyFeedPurchasePayment,
  summarizeFeedSupplierLedger,
} from "./index";

describe("feed purchase payment (supplier khata)", () => {
  it("derives Paid/Balance/status from amounts, ignoring stale stored balance", () => {
    expect(
      summarizeFeedPurchase({ totalAmount: 420000, amountPaid: 200000, balanceAmount: 999 }),
    ).toMatchObject({ amountPaid: 200000, paidAmount: 200000, balanceAmount: 220000, paymentStatus: "partial", status: "PARTIAL" });
    expect(summarizeFeedPurchase({ totalAmount: 100, amountPaid: 0 }).status).toBe("PENDING");
    expect(summarizeFeedPurchase({ totalAmount: 100, amountPaid: 150 })).toMatchObject({ amountPaid: 100, balanceAmount: 0, status: "PAID" });
  });

  it("partial payment stays PARTIAL, final payment becomes PAID", () => {
    const p = { totalAmount: 420000, amountPaid: 200000 };
    expect(applyFeedPurchasePayment(p, 100000)).toMatchObject({ ok: true, amountPaid: 300000, balanceAmount: 120000, status: "PARTIAL" });
    expect(applyFeedPurchasePayment(p, 220000)).toMatchObject({ ok: true, amountPaid: 420000, balanceAmount: 0, paymentStatus: "paid", status: "PAID" });
  });

  it("rejects zero, over-balance and already-paid payments", () => {
    const p = { totalAmount: 1000, amountPaid: 400 };
    expect(applyFeedPurchasePayment(p, 0).ok).toBe(false);
    expect(applyFeedPurchasePayment(p, 601).ok).toBe(false);
    expect(applyFeedPurchasePayment({ totalAmount: 1000, amountPaid: 1000 }, 1).ok).toBe(false);
  });

  it("supplier ledger totals equal sum of purchases (no double count)", () => {
    const ledger = summarizeFeedSupplierLedger([
      { supplier: "Mill A", totalAmount: 420000, amountPaid: 420000 },
      { supplier: "Mill A", totalAmount: 100000, amountPaid: 40000 },
      { supplier: "Mill B", totalAmount: 50000, amountPaid: 0 },
    ]);
    expect(ledger).toMatchObject({ totalAmount: 570000, paidAmount: 460000, balanceAmount: 110000, payableAmount: 110000 });
    expect(ledger.suppliers[0]).toMatchObject({ supplier: "Mill A", purchases: 2, balanceAmount: 60000 });
  });
});
