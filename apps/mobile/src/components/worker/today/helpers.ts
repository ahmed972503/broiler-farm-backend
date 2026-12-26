import { summarizeFlock } from "@broiler/shared";
import type { ChoozaEntry, FeedEntry } from "./types";

// -------------------------------------------------------------------------
// DATE & TIME FORMATTING HELPERS
// -------------------------------------------------------------------------

export function getTodayISO(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Calendar-day difference: laterISO − earlierISO (can be negative). */
export function daysBetweenISO(laterISO: string, earlierISO: string): number {
  const a = String(laterISO || "").slice(0, 10).split("-").map(Number);
  const b = String(earlierISO || "").slice(0, 10).split("-").map(Number);
  if (a.length !== 3 || b.length !== 3) return 0;
  if (a.some((n) => isNaN(n)) || b.some((n) => isNaN(n))) return 0;
  const laterUtc = Date.UTC(a[0], a[1] - 1, a[2]);
  const earlierUtc = Date.UTC(b[0], b[1] - 1, b[2]);
  return Math.round((laterUtc - earlierUtc) / (1000 * 3600 * 24));
}

/**
 * Flock day from placement date: placement day = Day 1.
 * Falls back to 1 when placement is missing.
 */
export function flockDayFromPlacement(
  entryISO: string,
  placementISO?: string | null,
): number {
  if (!placementISO) return 1;
  return Math.max(1, daysBetweenISO(entryISO, placementISO) + 1);
}

/**
 * Auto-increment flock day from the last saved entry.
 * Same calendar date → same day number (one entry / day upsert).
 * Later date → lastDay + day gap (at least +1).
 */
export function nextFlockDay(
  lastDay: number,
  lastDateISO: string,
  entryISO: string,
): number {
  const last = Math.max(1, Number(lastDay) || 1);
  if (!lastDateISO || !entryISO) return last;
  if (String(entryISO).slice(0, 10) === String(lastDateISO).slice(0, 10)) {
    return last;
  }
  const diff = daysBetweenISO(entryISO, lastDateISO);
  if (diff <= 0) return last;
  return last + diff;
}

/**
 * Resolve flock day for a calendar date.
 * Always prefers real placementDate when available (Day 1 = placement day).
 * Without placement, falls back to lastEntry + nextFlockDay, else "1".
 * (Old Nov-2026 demo base removed — it caused Day 50 vs Day 29 mismatches.)
 */
export function calculateFlockDay(
  iso: string,
  placementISO?: string | null,
  lastEntry?: { dayNumber?: number; date?: string } | null,
): string {
  if (placementISO) {
    return `${flockDayFromPlacement(iso, placementISO)}`;
  }
  if (lastEntry?.dayNumber) {
    return `${nextFlockDay(
      Number(lastEntry.dayNumber) || 1,
      toDateKey(String(lastEntry.date || "")),
      iso,
    )}`;
  }
  return "1";
}

/** True when local Today feed cache is stale / corrupt vs live flock. */
export function isStaleFeedCache(
  rows: Array<{ remainingBags?: number; date?: string; sfOpen?: number }> | null | undefined,
  placementISO?: string | null,
): boolean {
  if (!rows || rows.length === 0) return true;
  if (rows.some((r) => Number(r.remainingBags) < 0 || Number(r.sfOpen) < 0)) {
    return true;
  }
  if (placementISO) {
    const place = String(placementISO).slice(0, 10);
    // Any row dated before placement → leftover notebook/demo cache
    if (rows.some((r) => toDateKey(String(r.date || "")) < place)) {
      return true;
    }
  }
  return false;
}

/** Old demo / notebook bird counts that must never override live flock. */
const KNOWN_STALE_BIRD_COUNTS = new Set([19135, 19480, 19888, 19887, 19744]);

/**
 * True when local chooza/live-birds cache disagrees with the active flock on server.
 * Examples: LIVE BIRDS 19480 while admin shows 5413 (placed 5500).
 */
export function isStaleChoozaCache(
  rows:
    | Array<{ remainingBirds?: number; chicksPlaced?: number; date?: string }>
    | null
    | undefined,
  opts?: {
    chicksPlaced?: number | null;
    serverBirdsRemaining?: number | null;
    placementISO?: string | null;
    storedLiveBirds?: string | null;
  },
): boolean {
  const placed = Number(opts?.chicksPlaced) || 0;
  const serverLive = opts?.serverBirdsRemaining;
  const storedLive = opts?.storedLiveBirds
    ? parseInt(String(opts.storedLiveBirds), 10)
    : NaN;

  if (KNOWN_STALE_BIRD_COUNTS.has(storedLive)) return true;
  if (!rows || rows.length === 0) {
    // Empty log but stale stored live badge still counts as stale
    return Number.isFinite(storedLive) && storedLive > 0
      ? placed > 0 && storedLive > placed
      : true;
  }

  const latest = Number(rows[0]?.remainingBirds);
  if (KNOWN_STALE_BIRD_COUNTS.has(latest)) return true;
  if (placed > 0 && Number.isFinite(latest) && latest > placed) return true;
  if (placed > 0 && Number.isFinite(storedLive) && storedLive > placed) {
    return true;
  }
  if (
    serverLive != null &&
    Number(serverLive) > 0 &&
    Number.isFinite(latest) &&
    latest !== Number(serverLive)
  ) {
    // Local ledger out of sync with admin/server remaining
    return true;
  }
  if (opts?.placementISO) {
    const place = String(opts.placementISO).slice(0, 10);
    if (rows.some((r) => toDateKey(String(r.date || "")) < place)) return true;
  }
  return false;
}

/**
 * Keep one row per calendar date (first wins — callers should sort newest-first).
 */
export function dedupeByDateKey<T extends { date?: string }>(rows: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const row of rows) {
    const key = toDateKey(String(row?.date || ""));
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(row);
  }
  return out;
}

/**
 * Current feed stock (bags) from a feed log — the same value the Today
 * KPI shows. Only rows belonging to the live flock count: dated on/after
 * placement, not in the future, and no later than the current flock day.
 * Seed/future rows (e.g. Din 31 dated 31-Dec) must never win just because
 * their formatted date string sorts highest — that made Daily Entry open
 * with 673 while Today showed 396.
 */
export function latestFeedStockBags(
  rows:
    | Array<{
        id?: string;
        date?: string;
        dayNumber?: number;
        remainingBags?: number;
      }>
    | null
    | undefined,
  placementISO?: string | null,
  todayISO: string = getTodayISO(),
): number | null {
  if (!rows || rows.length === 0) return null;
  const place = placementISO ? String(placementISO).slice(0, 10) : null;
  const currentFlockDay = place
    ? flockDayFromPlacement(todayISO, place)
    : null;
  const valid = rows
    .filter((r) => {
      if (!r || /^f-\d$/.test(String(r.id || ""))) return false;
      const remaining = Number(r.remainingBags);
      if (!Number.isFinite(remaining) || remaining < 0) return false;
      const key = toDateKey(String(r.date || ""));
      if (!key || key > todayISO) return false;
      if (place && key < place) return false;
      const day = Number(r.dayNumber) || 0;
      if (currentFlockDay != null && (day < 1 || day > currentFlockDay)) {
        return false;
      }
      return true;
    })
    .sort((a, b) => {
      const dayDiff = (Number(b.dayNumber) || 0) - (Number(a.dayNumber) || 0);
      if (dayDiff !== 0) return dayDiff;
      return toDateKey(String(b.date || "")).localeCompare(
        toDateKey(String(a.date || "")),
      );
    });
  return valid.length > 0 ? Number(valid[0].remainingBags) : null;
}

/** Normalize Today table dates ("23-Nov-2026") or ISO to YYYY-MM-DD. */
export function toDateKey(raw: string): string {
  const s = String(raw || "").trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  return formattedDateToISO(s).slice(0, 10);
}

export function isoToFormattedDate(iso: string): string {
  const validIso = iso || getTodayISO();
  const parts = validIso.split("-");
  if (parts.length !== 3) return validIso;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const mIndex = parseInt(parts[1], 10) - 1;
  const month = months[mIndex] || parts[1];
  return `${parts[2]}-${month}-${parts[0]}`;
}

export function formattedDateToISO(formatted: string): string {
  if (!formatted) return getTodayISO();
  const trimmed = formatted.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  const parts = trimmed.split("-");
  if (parts.length === 3 && parts[2].length === 4) {
    const day = parts[0].padStart(2, "0");
    const year = parts[2];
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const mIdx = months.findIndex((m) => m.toLowerCase() === parts[1].toLowerCase());
    if (mIdx !== -1) {
      const month = String(mIdx + 1).padStart(2, "0");
      return `${year}-${month}-${day}`;
    }
    const numMonth = parseInt(parts[1], 10);
    if (!isNaN(numMonth) && numMonth >= 1 && numMonth <= 12) {
      return `${year}-${String(numMonth).padStart(2, "0")}-${day}`;
    }
  }
  return getTodayISO();
}

export function time24To12(time24: string): string {
  if (!time24) return "08:00 AM";
  const parts = time24.split(":");
  let h = parseInt(parts[0], 10);
  const m = parts[1] || "00";
  if (isNaN(h)) return time24;
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12;
  h = h ? h : 12;
  const hStr = h < 10 ? `0${h}` : `${h}`;
  return `${hStr}:${m} ${ampm}`;
}

// -------------------------------------------------------------------------
// FLOCK SUMMARY + SECTION LOCK (flags 1, 2, 7)
// -------------------------------------------------------------------------
/**
 * Live birds from the shared flock summary (placed - mortality - lifted,
 * culls not deducted) over flock-scoped entries. Never the last stored
 * row's remainingBirds: a stale/wrong closing on that row used to become
 * the KPI even when the backend summary disagreed.
 */
export function flockLiveBirds(
  choozaAsc: ChoozaEntry[],
  opts: {
    chicksPlaced?: number | null;
    batchId?: string | null;
    shedId?: string | null;
    placementDate?: string | null;
    todayStr?: string;
  },
): number {
  const placed =
    Number(opts.chicksPlaced) ||
    Number(choozaAsc[0]?.chicksPlaced) ||
    0;
  if (placed <= 0) return 0;
  const records = (choozaAsc || []).map((c) => ({
    date: toDateKey(String(c.date || "")),
    batchId: c.batchId || opts.batchId || undefined,
    shedId: c.shedId || opts.shedId || undefined,
    mortalityCount: Number(c.totalMort24h) || 0,
    mortalityDayShift: Number(c.mortDay) || 0,
    mortalityNightShift: Number(c.mortNight) || 0,
    culls: Number(c.culls) || 0,
    liftedBirds: Number(c.liftedBirds) || 0,
    openingBirds: Number(c.chicksPlaced) || undefined,
  }));
  return summarizeFlock(records, {
    batchId: opts.batchId || undefined,
    shedId: opts.shedId || undefined,
    placementDate: opts.placementDate || undefined,
    chicksPlaced: placed,
    todayStr: opts.todayStr || getTodayISO(),
  }).liveBirds;
}

/**
 * Feed remaining from flock-scoped entries: opening of the first flock
 * row + stock-in - used - transferred-out. Offline fallback only; when
 * the backend summary (summarizeShedFeed) is present it wins, because
 * admin-issued bags may not appear as worker stock-in rows.
 */
export function flockFeedRemainingBags(feedAsc: FeedEntry[]): number {
  if (!feedAsc || feedAsc.length === 0) return 0;
  const opening = Math.max(0, Number(feedAsc[0]?.sfOpen) || 0);
  let received = 0;
  let used = 0;
  let transferredOut = 0;
  for (const f of feedAsc) {
    received += Math.max(0, Number(f.receivedBags) || 0);
    used += Math.max(0, Number(f.usedBags) || 0);
    const out = Number((f as any).transferredOutBags);
    if (Number.isFinite(out) && out > 0) {
      transferredOut += out;
    } else {
      const m = String(f.remarks || "").match(/^-\s*([\d.]+)\s*bags/i);
      if (m) transferredOut += Number(m[1]) || 0;
    }
  }
  return Math.max(0, opening + received - used - transferredOut);
}

/** Chooza section locks once saved that day (marker, or data on legacy rows). */
export function isChoozaEntryLocked(row: ChoozaEntry | null | undefined): boolean {
  if (!row) return false;
  return (
    !!(row as any).choozaLockedAt ||
    !!(row as any).isLocked ||
    (Number(row.totalMort24h) || 0) > 0 ||
    (Number(row.mortDay) || 0) > 0 ||
    (Number(row.mortNight) || 0) > 0 ||
    (Number(row.culls) || 0) > 0
  );
}

/** Feed Day and Night lock separately, each once saved that day. */
export function feedShiftLocks(row: FeedEntry | null | undefined): {
  day: boolean;
  night: boolean;
} {
  if (!row) return { day: false, night: false };
  const whole = !!(row as any).isLocked;
  return {
    day:
      whole ||
      !!(row as any).feedDayLockedAt ||
      (Number(row.feedDay) || 0) > 0,
    night:
      whole ||
      !!(row as any).feedNightLockedAt ||
      (Number(row.feedNight) || 0) > 0,
  };
}

/** Feed row is editable only while at least one shift is still unlocked. */
export function isFeedEntryEditLocked(row: FeedEntry | null | undefined): boolean {
  const l = feedShiftLocks(row);
  return l.day && l.night;
}

/** Deleting a feed row removes both shifts, so any locked shift blocks it. */
export function isFeedEntryDeleteLocked(row: FeedEntry | null | undefined): boolean {
  const l = feedShiftLocks(row);
  return l.day || l.night;
}
