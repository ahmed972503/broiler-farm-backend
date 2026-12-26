/**
 * Resolves the assigned shed ID, display name, and Shed 1 flag for a worker user.
 * Works dynamically for any shed number (Shed 1, 2, 3, 4, 5, ...).
 *
 * The shed id is NEVER invented: a missing assignment returns "" so
 * save handlers can block with a warning instead of queueing entries
 * against a fake shed_001 the server rejects (or worse, accepts
 * against the wrong shed). Display name may still be derived.
 */
export function isRealShedId(id: unknown): boolean {
  const s = String(id || "").trim();
  return !!s && !/^shed_0*\d+$/i.test(s);
}

export function isRealBatchId(id: unknown): boolean {
  const s = String(id || "").trim();
  return (
    !!s &&
    s !== "batch-active" &&
    s !== "active-batch" &&
    s !== "active-batch-offline"
  );
}

export function resolveWorkerShed(user: any): {
  shedId: string;
  shedName: string;
  isShed1: boolean;
} {
  const rawShed = user?.assignedShedId;

  const explicitId =
    (typeof rawShed === "object" && rawShed ? rawShed.id || rawShed._id : null) ||
    (typeof rawShed === "string" ? rawShed : null) ||
    (typeof user?.shed === "string" ? user?.shed : user?.shed?.id) ||
    null;

  const usernameMatch =
    typeof user?.username === "string" ? user.username.match(/^worker(\d+)$/i) : null;

  const shedId: string = explicitId && isRealShedId(explicitId) ? explicitId : "";

  const explicitName =
    (typeof rawShed === "object" && rawShed ? rawShed.name : null) ||
    user?.shed?.name ||
    null;

  let derivedName = "Shed 1";
  if (usernameMatch) {
    derivedName = `Shed ${Number(usernameMatch[1])}`;
  } else if (user?.name?.toLowerCase().includes("two")) {
    derivedName = "Shed 2";
  }

  const shedName: string = explicitName || derivedName;

  const isShed1 =
    user?.username === "worker1" ||
    derivedName === "Shed 1" ||
    Boolean(user?.name?.toLowerCase().includes("bashir"));

  return { shedId, shedName, isShed1 };
}
