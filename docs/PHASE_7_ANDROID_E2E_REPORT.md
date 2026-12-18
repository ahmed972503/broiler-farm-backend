# Phase 7 — Android E2E Report

**Date:** 2026-12-17  
**Status:** **BLOCKED** (no device / no AVD)

---

## 1. Device readiness

| Check | Result |
|-------|--------|
| Android SDK | Present at `%LOCALAPPDATA%\Android\Sdk` (platform-tools, emulator, build-tools, platforms) |
| `ANDROID_HOME` / `ANDROID_SDK_ROOT` | **Unset** (adb found via absolute path) |
| `adb` | **37.0.1** — daemon starts; `adb devices` → **empty** |
| Emulator binary | Present (`emulator\emulator.exe`) |
| AVDs | **None** (`emulator -list-avds` empty; `~\.android\avd` empty) |
| Physical device | **None attached** |
| Expo CLI | **0.18.31** (not used as device proof) |
| App package | `com.broilerfarm.app` (`app.json`) |
| Cleartext HTTP | `usesCleartextTraffic: true` |

### Setup required to unblock

1. Set `ANDROID_HOME` = `%LOCALAPPDATA%\Android\Sdk` and add `platform-tools` to PATH.  
2. Create an AVD in Android Studio **or** enable USB debugging on a phone.  
3. `adb devices` must list a device.  
4. Run Expo Go or a preview APK (`npm run android` / `build:apk`).  
5. Point the app at a non-production API; use `broiler_test` for sync DB assertions.  
6. Capture screenshots under `docs/PHASE_7_TEST_EVIDENCE/ui/`.

---

## 2. UI / offline scenarios 1–7

| # | Scenario | Status |
|---|----------|--------|
| 1 | Login / logout | **BLOCKED** |
| 2 | Worker Weight online create | **BLOCKED** |
| 3 | Airplane mode → weight create → queue | **BLOCKED** |
| 4 | Kill/reopen app → queue persists | **BLOCKED** |
| 5 | Restore network → sync → server row | **BLOCKED** |
| 6 | Retry sync → no duplicates | **BLOCKED** |
| 7 | Roz-Marra offline expense (flag OFF) | **BLOCKED** (UI gated) |

**No screenshots. No fabricated pass.**

---

## 3. Code-level readiness (not device proof)

Weight screen already enqueues `WEIGHT_RECORD` via `OfflineStore` and triggers `syncWithServer`.  
Roz-Marra expense save now enqueues `EXPENSE` via `OfflineStore` (flag remains **OFF**).  
See [PHASE_7_OFFLINE_RELIABILITY_REPORT.md](./PHASE_7_OFFLINE_RELIABILITY_REPORT.md).
