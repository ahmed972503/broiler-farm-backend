import {
  addSession,
  rotateSession,
  removeSession,
  parseSessions,
} from "../services/refreshSessions";

const exp = () => Date.now() + 90 * 24 * 3600 * 1000;

describe("multi-device refresh sessions", () => {
  it("login on a second device does not invalidate the first", () => {
    let stored = addSession(null, "phone-token", exp());
    stored = addSession(stored, "web-token", exp());
    // both devices can still refresh
    expect(rotateSession(stored, "phone-token", "phone-token-2", exp())).toBeTruthy();
    expect(rotateSession(stored, "web-token", "web-token-2", exp())).toBeTruthy();
  });

  it("rotation keeps previous token valid during grace window", () => {
    let stored = addSession(null, "tok-a", exp());
    stored = rotateSession(stored, "tok-a", "tok-b", exp());
    // concurrent tab still holding tok-a refreshes successfully
    expect(rotateSession(stored, "tok-a", "tok-c", exp())).toBeTruthy();
    expect(rotateSession(stored, "tok-b", "tok-d", exp())).toBeTruthy();
  });

  it("legacy single plaintext token stays valid and migrates", () => {
    const stored = rotateSession("legacy.jwt.token", "legacy.jwt.token", "new-tok", exp());
    expect(stored).toBeTruthy();
    expect(parseSessions(stored)).toHaveLength(1);
    // login preserves the legacy device session
    const afterLogin = addSession("legacy.jwt.token", "web-tok", exp());
    expect(rotateSession(afterLogin, "legacy.jwt.token", "x", exp())).toBeTruthy();
  });

  it("logout removes only that device session", () => {
    let stored = addSession(null, "phone-token", exp());
    stored = addSession(stored, "web-token", exp());
    stored = removeSession(stored, "phone-token");
    expect(rotateSession(stored, "phone-token", "x", exp())).toBeNull();
    expect(rotateSession(stored, "web-token", "y", exp())).toBeTruthy();
  });

  it("unknown token is rejected", () => {
    const stored = addSession(null, "real", exp());
    expect(rotateSession(stored, "forged", "x", exp())).toBeNull();
  });
});
