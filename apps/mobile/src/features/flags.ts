/**
 * Feature flags — temporary product switches without deleting code.
 *
 * Re-enable a feature by flipping the flag to `true`.
 * Related source stays in place under components/worker/history (ExpenseSection, etc.).
 *
 * See also: docs/WORKER_COMMENTED_FEATURES.md
 */

/** Worker Ledger → "Roz-Marra Kharcha" / daily expenses tab. */
export const ROZ_MARRA_LEDGER_ENABLED = false;

/**
 * Worker History → Stock IN / Stock OUT tabs, Feed Entry form, stock summary cards.
 * Also gates Today → Feed form Stock IN/OUT movement UI.
 * Set true to restore. Code kept; see docs/WORKER_COMMENTED_FEATURES.md
 */
export const WORKER_STOCK_INOUT_ENABLED = true;

/**
 * Worker Daily Entry → starter / grower / finisher feed-type chips.
 * Set true to restore. Code kept; see docs/WORKER_COMMENTED_FEATURES.md
 */
export const WORKER_FEED_TYPE_SELECTOR_ENABLED = false;

/**
 * Worker Daily Entry → Water Consumed, Min/Max Temp, Catching & Sales Calculation.
 * Set true to restore. Code kept; see docs/WORKER_COMMENTED_FEATURES.md
 */
export const WORKER_DAILY_EXTRA_FIELDS_ENABLED = false;

/**
 * Worker Today Feed/Chooza forms → TIME WINDOW (Morning/Afternoon/Night/Full 24h + Start/End time).
 * Also gates Daily Entry Day/Night/Full shift tabs.
 * Set true to restore. Code kept; see docs/WORKER_COMMENTED_FEATURES.md
 */
export const WORKER_SHIFT_TIME_ENABLED = false;
