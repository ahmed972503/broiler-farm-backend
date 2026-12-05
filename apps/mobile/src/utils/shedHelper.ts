/**
 * Resolves the assigned shed ID, display name, and Shed 1 flag for a worker user.
 * Works dynamically for any shed number (Shed 1, 2, 3, 4, 5, ...).
 */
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

  let fallbackId = "shed_001";
  const usernameMatch =
    typeof user?.username === "string" ? user.username.match(/^worker(\d+)$/i) : null;
  if (usernameMatch) {
    fallbackId = `shed_${usernameMatch[1].padStart(3, "0")}`;
  } else if (user?.name?.toLowerCase().includes("two")) {
    fallbackId = "shed_002";
  }

  const shedId: string = explicitId || fallbackId;

  const explicitName =
    (typeof rawShed === "object" && rawShed ? rawShed.name : null) ||
    user?.shed?.name ||
    null;

  let derivedName = "Shed 1";
  const idNumMatch = shedId.match(/^shed_0*(\d+)/i);
  if (idNumMatch) {
    derivedName = `Shed ${Number(idNumMatch[1])}`;
  } else if (usernameMatch) {
    derivedName = `Shed ${Number(usernameMatch[1])}`;
  }

  const shedName: string = explicitName || derivedName;

  const isShed1 =
    shedId === "shed_001" ||
    shedId === "1" ||
    user?.username === "worker1" ||
    Boolean(user?.name?.toLowerCase().includes("bashir"));

  return { shedId, shedName, isShed1 };
}
