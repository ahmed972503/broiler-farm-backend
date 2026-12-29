import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { apiFetch } from "../api/client";

/**
 * Phone (native) notifications: notification-bar alerts + app-icon badge.
 * Web is a no-op here; the web build keeps its in-app toasts.
 */

const CHANNEL_ID = "default";
// Dedicated high-importance channel for PDF downloads. A fresh channel id
// matters: Android never raises the importance of an existing channel, so
// downloads on the old "default" channel could stay silent in the bar.
const PDF_CHANNEL_ID = "pdf-downloads";
const ENTRY_REMINDER_ID = "daily-entry-reminder-20";
const MISSED_SHIFT_DEDUPE_KEY = "@broiler_farm_missed_shift_notified_v1";
const VACCINE_DEDUPE_KEY = "@broiler_farm_vaccine_notified_v1";

const isNative = Platform.OS === "android" || Platform.OS === "ios";

let handlerSet = false;

function todayKey(d = new Date()): string {
  const m = `${d.getMonth() + 1}`.padStart(2, "0");
  const day = `${d.getDate()}`.padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

async function readDedupe(key: string): Promise<Record<string, string>> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

async function writeDedupe(key: string, value: Record<string, string>): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore
  }
}

/** Permission + handler + Android channel. Returns true when granted. */
export async function initNativeNotifications(): Promise<boolean> {
  if (!isNative) return false;
  // Each step isolated: a channel/handler failure must never block the
  // permission check or the notification itself (owner phone: permission
  // + channels ON, yet "alert nahi bhej saka" — init threw before send).
  try {
    {
      // Re-assert on every init: foreground PDF completion must show
      // banner + list even if another module touched the handler.
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowAlert: true,
          // Newer expo-notifications names for foreground presentation.
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: true,
          shouldSetBadge: true,
        } as any),
      });
      handlerSet = true;
    }
  } catch (e) {
    console.warn("[Notifications] handler set failed", e);
  }
  try {
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: "Broiler Farm Alerts",
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: "#0F172A",
      });
      await Notifications.setNotificationChannelAsync(PDF_CHANNEL_ID, {
        name: "PDF Downloads",
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: "#0F172A",
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      });
    }
  } catch (e) {
    console.warn("[Notifications] channel set failed", e);
  }
  try {
    const existing = await Notifications.getPermissionsAsync();
    let granted = existing.granted;
    if (!granted && existing.canAskAgain) {
      const asked = await Notifications.requestPermissionsAsync();
      granted = asked.granted;
    }
    return granted;
  } catch (e) {
    console.warn("[Notifications] init failed", e);
    return false;
  }
}

/** Clear the icon badge when the user opens the app. */
export async function clearNotificationBadge(): Promise<void> {
  if (!isNative) return;
  try {
    await Notifications.setBadgeCountAsync(0);
  } catch {
    // ignore
  }
}

/**
 * Daily 8 PM entry reminder for workers. Fixed identifier, so re-scheduling
 * on every app open replaces the old one instead of stacking duplicates.
 * It fires every day at 20:00; if today's entry is already done the worker
 * can ignore it (state-aware cancel needs a background check we don't run).
 */
export async function scheduleDailyEntryReminder(): Promise<void> {
  if (!isNative) return;
  try {
    await Notifications.scheduleNotificationAsync({
      identifier: ENTRY_REMINDER_ID,
      content: {
        title: "Aaj ki entry baqi hai",
        body: "Raat 8 baj gaye hain — chooza aur feed ki aaj ki entry darj kar dein.",
        sound: true,
        badge: 1,
        data: { url: "/(worker)/today" },
      },
      trigger: { channelId: CHANNEL_ID, hour: 20, minute: 0, repeats: true },
    });
  } catch (e) {
    console.warn("[Notifications] entry reminder schedule failed", e);
  }
}

export async function cancelDailyEntryReminder(): Promise<void> {
  if (!isNative) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(ENTRY_REMINDER_ID);
  } catch {
    // ignore
  }
}

/**
 * Missed-shift alerts from the server -> one phone notification per shed
 * per day (AsyncStorage dedupe), shown immediately when the app fetches.
 */
export async function notifyMissedShiftAlerts(): Promise<void> {
  if (!isNative) return;
  try {
    const res = await apiFetch("/api/alerts");
    const alerts: any[] = Array.isArray(res?.data) ? res.data : [];
    const missed = alerts.filter(
      (a) => a?.type === "missed_shift_entry" && !a?.isResolved,
    );
    if (missed.length === 0) return;

    const today = todayKey();
    const dedupe = await readDedupe(MISSED_SHIFT_DEDUPE_KEY);
    let changed = false;

    for (const alert of missed) {
      const shedKey = String(alert.shedId || alert.shedNumber || alert.id || alert._id || "");
      if (!shedKey || dedupe[shedKey] === today) continue;
      dedupe[shedKey] = today;
      changed = true;
      await Notifications.scheduleNotificationAsync({
        content: {
          title: "Shift entry reh gayi hai",
          body:
            alert.title ||
            `Shed ${alert.shedNumber ?? ""} ki shift entry darj nahi hui. Baraye meharbani entry mukammal karein.`,
          sound: true,
          badge: 1,
          data: { url: "/(worker)/today" },
        },
        trigger: { channelId: CHANNEL_ID },
      });
    }

    if (changed) await writeDedupe(MISSED_SHIFT_DEDUPE_KEY, dedupe);
  } catch (e) {
    console.warn("[Notifications] missed-shift check failed", e);
  }
}

/**
 * Vaccination due reminders: schedule 8 AM on the due date for pending
 * tasks due in the next 7 days. Identifier is per task, so re-running on
 * every app open replaces rather than duplicates. Tasks already due today
 * (8 AM passed) notify once immediately via dedupe.
 */
export async function scheduleVaccinationReminders(shedId?: string | null): Promise<void> {
  if (!isNative || !shedId) return;
  try {
    const res = await apiFetch(`/api/vaccinations/tasks?shedId=${shedId}`);
    const tasks: any[] = Array.isArray(res?.data) ? res.data : [];
    const now = new Date();
    const horizon = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const dedupe = await readDedupe(VACCINE_DEDUPE_KEY);
    let changed = false;

    for (const task of tasks) {
      if (task?.status && task.status !== "pending") continue;
      const dueRaw = task?.dueDate;
      if (!dueRaw) continue;
      const due = new Date(`${String(dueRaw).slice(0, 10)}T08:00:00`);
      if (Number.isNaN(due.getTime()) || due > horizon) continue;

      const taskId = String(task.id || task._id || `${task.vaccineName}-${dueRaw}`);
      const name = task.vaccineName || task.title || "Vaccination";
      const content = {
        title: "Vaccination due hai",
        body: `Aaj ${name} lagani hai. Register mein entry darj kar dein.`,
        sound: true,
        badge: 1,
        data: { url: "/(worker)/vaccinations" },
      };

      if (due.getTime() > now.getTime()) {
        await Notifications.scheduleNotificationAsync({
          identifier: `vaccine-due-${taskId}`,
          content,
          trigger: { channelId: CHANNEL_ID, date: due },
        });
      } else if (dedupe[taskId] !== todayKey()) {
        dedupe[taskId] = todayKey();
        changed = true;
        await Notifications.scheduleNotificationAsync({
          content,
          trigger: { channelId: CHANNEL_ID },
        });
      }
    }

    if (changed) await writeDedupe(VACCINE_DEDUPE_KEY, dedupe);
  } catch (e) {
    console.warn("[Notifications] vaccination reminders failed", e);
  }
}

/**
 * Download progress/completion in the notification bar (Issue 14), like an
 * email attachment download. Same identifier replaces the previous one, so
 * progress updates do not stack. Best-effort: never blocks the download.
 */
/**
 * Explicitly ask for notification permission before a PDF download so the
 * progress/completion alerts can appear in the notification bar. Returns
 * the real status — callers must tell the user when it is denied instead
 * of silently skipping the notification.
 */
export async function ensurePdfNotificationPermission(): Promise<{
  granted: boolean;
  canAskAgain: boolean;
}> {
  if (!isNative) return { granted: false, canAskAgain: false };
  try {
    await initNativeNotifications();
    let perm = await Notifications.getPermissionsAsync();
    if (!perm.granted && perm.canAskAgain) {
      perm = await Notifications.requestPermissionsAsync();
    }
    return { granted: perm.granted, canAskAgain: perm.canAskAgain };
  } catch (e) {
    console.warn("[Notifications] pdf permission check failed", e);
    return { granted: false, canAskAgain: false };
  }
}

export async function notifyPdfDownload(opts: {
  identifier: string;
  title: string;
  body: string;
  sticky?: boolean;
}): Promise<{ ok: boolean; reason?: string }> {
  if (!isNative) return { ok: false, reason: "web" };
  try {
    const granted = await initNativeNotifications();
    if (!granted) {
      console.warn("[Notifications] pdf notify skipped: permission not granted");
      return { ok: false, reason: "permission" };
    }
    const content = {
      title: opts.title,
      body: opts.body,
      sound: !opts.sticky,
      sticky: !!opts.sticky,
      autoDismiss: false,
      priority: Notifications.AndroidNotificationPriority.MAX,
      data: { kind: "pdf-download" },
    };
    // No dismiss-before-schedule: dismissing the same identifier right
    // before scheduling raced on Android and could remove the new
    // notification (owner: permissions/channels ON, nothing in bar).
    // Same identifier alone replaces the previous progress update.
    try {
      await Notifications.scheduleNotificationAsync({
        identifier: opts.identifier,
        content,
        trigger: { channelId: PDF_CHANNEL_ID },
      });
    } catch (channelErr) {
      // Channel trigger rejected: fall back to plain immediate trigger.
      console.warn("[Notifications] channel schedule failed, retrying null", channelErr);
      await Notifications.scheduleNotificationAsync({
        identifier: opts.identifier,
        content,
        trigger: null,
      });
    }
    // Verify it actually presented; if not, retry once on the default
    // immediate trigger so completion is never silently lost.
    const presented = await Notifications.getPresentedNotificationsAsync().catch(
      () => [],
    );
    const shown = presented.some(
      (n: any) => n?.request?.identifier === opts.identifier,
    );
    if (!shown) {
      console.warn(
        "[Notifications] pdf notify not presented, retrying immediate",
        opts.identifier,
      );
      await Notifications.scheduleNotificationAsync({
        identifier: `${opts.identifier}-retry-${Date.now()}`,
        content,
        trigger: null,
      }).catch((e) => console.warn("[Notifications] retry failed", e));
    }
    // Schedule returned an id: treat as sent even if presented-list
    // verification cannot see it yet (false-negative on some OEMs).
    return { ok: true };
  } catch (e: any) {
    console.warn("[Notifications] pdf download notify failed", e);
    return { ok: false, reason: String(e?.message || e).slice(0, 120) };
  }
}

export async function dismissPdfDownloadNotification(identifier: string): Promise<void> {
  if (!isNative) return;
  try {
    await Notifications.dismissNotificationAsync(identifier);
  } catch {
    // ignore
  }
}

/**
 * One entry point called on app open (after auth restore in the hook):
 * permission/channel, badge clear, entry reminder (workers), missed-shift
 * and vaccination checks.
 */
export async function setupPhoneNotifications(opts: {
  role?: string | null;
  shedId?: string | null;
}): Promise<void> {
  if (!isNative) return;
  const granted = await initNativeNotifications();
  if (!granted) return;
  await clearNotificationBadge();
  if (opts.role === "worker") {
    await scheduleDailyEntryReminder();
  }
  await notifyMissedShiftAlerts();
  await scheduleVaccinationReminders(opts.shedId);
}
