import crypto from "crypto";

/**
 * Multi-device refresh sessions stored in the existing users.refresh_token
 * TEXT column as a JSON array of hashed tokens.
 *
 * Why: previously the column held ONE refresh token per user, so logging in
 * on the web invalidated the phone APK session (and vice versa), and every
 * refresh rotation invalidated other tabs/devices -> repeated
 * "Sync failed with HTTP 401" and forced re-login.
 *
 * Now each login adds its own session (max MAX_SESSIONS, oldest dropped),
 * refresh rotates only that session, and the just-rotated token stays
 * acceptable for a short grace window so concurrent refreshes from two
 * tabs/devices do not invalidate each other.
 *
 * Legacy values (a single plaintext JWT from before this change) are
 * accepted and migrated to a hashed session entry, so devices that are
 * already logged in stay logged in.
 */

export interface RefreshSession {
  /** sha256 hex of the current refresh token */
  h: string;
  /** sha256 hex of the previous token, accepted during grace window */
  prev?: string;
  /** epoch ms until which `prev` is accepted */
  prevUntil?: number;
  /** epoch ms expiry of this session */
  exp: number;
  /** epoch ms created / last used */
  at: number;
}

export const MAX_SESSIONS = 10;
export const ROTATION_GRACE_MS = 2 * 60 * 1000;

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function parseSessions(stored: string | null | undefined): RefreshSession[] {
  if (!stored) return [];
  const trimmed = stored.trim();
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.filter(
          (s) => s && typeof s.h === "string" && typeof s.exp === "number",
        );
      }
    } catch {
      return [];
    }
    return [];
  }
  // Legacy single plaintext token: keep that device logged in by treating
  // it as a session. Its real expiry is enforced by JWT verification.
  return [{ h: hashToken(trimmed), exp: Date.now() + 90 * 24 * 3600 * 1000, at: Date.now() }];
}

export function serializeSessions(sessions: RefreshSession[]): string | null {
  const now = Date.now();
  const alive = sessions
    .filter((s) => s.exp > now)
    .sort((a, b) => b.at - a.at)
    .slice(0, MAX_SESSIONS);
  return alive.length ? JSON.stringify(alive) : null;
}

/** Add a new session for a fresh login, preserving other devices. */
export function addSession(
  stored: string | null | undefined,
  token: string,
  expiresAtMs: number,
): string | null {
  const sessions = parseSessions(stored);
  sessions.push({ h: hashToken(token), exp: expiresAtMs, at: Date.now() });
  return serializeSessions(sessions);
}

/**
 * Validate a presented refresh token and rotate its session to newToken.
 * Returns the updated stored value, or null if the token is not a live
 * session (revoked / logged out / replaced beyond the grace window).
 */
export function rotateSession(
  stored: string | null | undefined,
  presentedToken: string,
  newToken: string,
  newExpiresAtMs: number,
): string | null {
  const sessions = parseSessions(stored);
  const presented = hashToken(presentedToken);
  const now = Date.now();
  const idx = sessions.findIndex(
    (s) =>
      s.exp > now &&
      (s.h === presented ||
        (s.prev === presented && (s.prevUntil || 0) > now)),
  );
  if (idx === -1) return null;
  const old = sessions[idx];
  sessions[idx] = {
    h: hashToken(newToken),
    prev: old.h,
    prevUntil: now + ROTATION_GRACE_MS,
    exp: newExpiresAtMs,
    at: now,
  };
  return serializeSessions(sessions);
}

/** Remove one session (logout on that device only). */
export function removeSession(
  stored: string | null | undefined,
  presentedToken: string | null | undefined,
): string | null {
  if (!presentedToken) return serializeSessions(parseSessions(stored));
  const presented = hashToken(presentedToken);
  const sessions = parseSessions(stored).filter(
    (s) => s.h !== presented && s.prev !== presented,
  );
  return serializeSessions(sessions);
}
