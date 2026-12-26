import { createHash } from "crypto";
import { AuditLog, Batch, Buyer, BuyerPayment, Sale } from "../models";
import {
  normalizeBuyerName,
  roundTo,
  summarizeBuyers,
  summarizeSales,
} from "@broiler/shared";

export { normalizeBuyerName };

/**
 * Buyer master records. A buyer exists independently of any sale
 * (zero-row buyer in Buyer Khata); sales/payments only carry the
 * name. Identity is the normalized name, and the row id is
 * deterministic from it, so create / backfill / concurrent ensures
 * all converge on ONE row per buyer instead of duplicates that
 * split the khata balance across spellings.
 */
export function buyerIdFor(name: string): string {
  const nameKey = normalizeBuyerName(name);
  const hash = createHash("sha256").update(nameKey).digest("hex");
  return `buyer_${hash.slice(0, 24)}`;
}

function displayName(name: any): string {
  return String(name || "")
    .trim()
    .replace(/\s+/g, " ");
}

async function updateBuyerPhone(
  buyer: any,
  phone?: string | null,
): Promise<any> {
  const next = String(phone || "").trim();
  if (!buyer || !next) return buyer;
  if (String(buyer.buyerPhone || "").trim() === next) return buyer;
  buyer.buyerPhone = next;
  if (typeof buyer.save === "function") {
    await buyer.save();
    return buyer;
  }
  const id = String(buyer._id || buyer.id || "");
  if (id) {
    return (
      (await Buyer.findByIdAndUpdate(id, { buyerPhone: next })) || buyer
    );
  }
  return buyer;
}

export async function ensureBuyer(
  name: string,
  phone?: string | null,
  userId?: string | null,
): Promise<{ buyer: any; created: boolean }> {
  const buyerName = displayName(name);
  const nameKey = normalizeBuyerName(buyerName);
  if (!nameKey) throw new Error("Buyer name is required");
  const id = buyerIdFor(buyerName);

  const existing =
    (await Buyer.findById(id).catch(() => null)) ||
    (await Buyer.findOne({ nameKey }).catch(() => null));
  if (existing) {
    return { buyer: await updateBuyerPhone(existing, phone), created: false };
  }

  try {
    const buyer = await Buyer.create({
      id,
      buyerName,
      nameKey,
      buyerPhone: String(phone || "").trim(),
      ...(userId ? { createdBy: String(userId) } : {}),
    });
    return { buyer, created: true };
  } catch (err) {
    // Conflict (a concurrent ensure/backfill won the insert) or any
    // create error: the row may now exist — fetch it instead of
    // failing the sale/payment that needed this buyer.
    const fetched =
      (await Buyer.findById(id).catch(() => null)) ||
      (await Buyer.findOne({ nameKey }).catch(() => null));
    if (!fetched) throw err;
    return { buyer: await updateBuyerPhone(fetched, phone), created: false };
  }
}

let backfillPromise: Promise<void> | null = null;

/**
 * One-time (per process) backfill of buyer master rows from every
 * name the farm has ever billed or taken payment from — including
 * names that only survive in audit history (sale/payment deleted),
 * so those buyers reappear in Buyer Khata instead of vanishing.
 * Idempotent across processes via deterministic ids.
 */
export function backfillBuyersOnce(): Promise<void> {
  if (!backfillPromise) {
    backfillPromise = (async () => {
      const found = new Map<string, { name: string; phone?: string }>();
      const add = (nameRaw: any, phoneRaw?: any) => {
        const name = displayName(nameRaw);
        const key = normalizeBuyerName(name);
        if (!key) return;
        const cur = found.get(key);
        if (!cur) {
          found.set(key, { name, phone: String(phoneRaw || "").trim() });
        } else if (!cur.phone && phoneRaw) {
          cur.phone = String(phoneRaw).trim();
        }
      };

      const [sales, payments] = await Promise.all([
        Sale.find({}),
        BuyerPayment.find({}),
      ]);
      for (const s of sales as any[]) add(s.buyerName, s.buyerPhone);
      for (const p of payments as any[]) add(p.buyerName, p.buyerPhone);

      try {
        const auditRows = await AuditLog.find({
          entityType: { $in: ["Sale", "BuyerPayment"] },
        });
        for (const row of auditRows as any[]) {
          for (const state of [row.newState, row.previousState]) {
            if (state && typeof state === "object") {
              add(state.buyerName, state.buyerPhone);
            }
          }
        }
      } catch {
        // Audit history is a bonus source; sales/payments above
        // already cover every live buyer.
      }

      for (const { name, phone } of found.values()) {
        await ensureBuyer(name, phone);
      }
    })().catch((err) => {
      // Let the next caller retry instead of caching the failure
      // for the life of the process.
      backfillPromise = null;
      throw err;
    });
  }
  return backfillPromise;
}

export interface BuyerBalancesResult {
  buyers: ReturnType<typeof summarizeBuyers>;
  summary: {
    lotsCount: number;
    revenue: number;
    cashReceived: number;
    receivables: number;
  };
}

/**
 * THE buyer list + totals. Orphan sales (batch gone) are excluded
 * from both the per-buyer billed amounts and the summary, matching
 * GET /sales — otherwise Buyer Khata billed a lot Sales never shows.
 * Payments all count: deleting a sale preserves its payments.
 */
export async function listBuyerBalances(): Promise<BuyerBalancesResult> {
  await backfillBuyersOnce();
  const [buyers, sales, payments, batches] = await Promise.all([
    Buyer.find({}),
    Sale.find({}),
    BuyerPayment.find({}),
    Batch.find({}),
  ]);
  const batchIds = new Set(
    (batches as any[]).map((b) => String(b._id || b.id)).filter(Boolean),
  );
  const visibleSales = (sales as any[]).filter((s) => {
    const bid = String(s.batchId?._id || s.batchId?.id || s.batchId || "");
    return bid !== "" && batchIds.has(bid);
  });
  const salesSummary = summarizeSales(visibleSales);
  return {
    buyers: summarizeBuyers(
      buyers as any[],
      visibleSales,
      payments as any[],
    ),
    summary: {
      lotsCount: visibleSales.length,
      revenue: salesSummary.revenue,
      cashReceived: salesSummary.cashReceived,
      receivables: salesSummary.receivables,
    },
  };
}

/** What this buyer still owes the farm (billed − paid), 0 if unknown. */
export async function buyerBalanceDue(name: string): Promise<number> {
  const key = normalizeBuyerName(name);
  if (!key) return 0;
  const { buyers } = await listBuyerBalances();
  const row = buyers.find((b) => normalizeBuyerName(b.buyerName) === key);
  return roundTo(row?.balanceDue || 0, 2);
}
