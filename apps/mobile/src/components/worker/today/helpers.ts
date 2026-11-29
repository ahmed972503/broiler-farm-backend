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

export function calculateFlockDay(iso: string): string {
  const parts = iso.split("-").map(Number);
  if (parts.length === 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
    const selectedUtc = Date.UTC(parts[0], parts[1] - 1, parts[2]);
    const baseUtc = Date.UTC(2026, 10, 23);
    const diffDays = Math.round((selectedUtc - baseUtc) / (1000 * 3600 * 24));
    const calculatedDay = Math.max(1, 28 + diffDays);
    return `${calculatedDay}`;
  }
  return "29";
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
