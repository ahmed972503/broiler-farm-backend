import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { showToast } from "../store/useToastStore";

const REMINDERS_STORAGE_KEY = "@broiler_farm_scheduled_reminders_v1";

export interface ScheduledReminder {
  id: string;
  title: string;
  body: string;
  hour: number;
  minute: number;
  repeats: boolean;
  channel: "farm-critical-alerts" | "farm-daily-reminders";
  url: string;
  enabled: boolean;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// 1. PERMISSION HANDLING
// ---------------------------------------------------------------------------
export async function requestNotificationPermissions(): Promise<boolean> {
  if (Platform.OS === "web" && typeof window !== "undefined" && "Notification" in window) {
    if (Notification.permission === "granted") return true;
    const res = await Notification.requestPermission();
    return res === "granted";
  }
  return true;
}

// ---------------------------------------------------------------------------
// 2. STORAGE & RETRIEVAL
// ---------------------------------------------------------------------------
export async function getActiveFarmReminders(): Promise<ScheduledReminder[]> {
  try {
    const raw = await AsyncStorage.getItem(REMINDERS_STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

async function saveReminders(reminders: ScheduledReminder[]): Promise<void> {
  try {
    await AsyncStorage.setItem(REMINDERS_STORAGE_KEY, JSON.stringify(reminders));
  } catch (e) {
    console.warn("[Notifications]: Failed to save reminders to storage", e);
  }
}

// ---------------------------------------------------------------------------
// 3. SCHEDULING ROUTINES
// ---------------------------------------------------------------------------

/**
 * Schedule daily morning feed reminder (Default: 7:30 AM)
 */
export async function scheduleDailyFeedReminder(hour: number = 7, minute: number = 30): Promise<string> {
  const current = await getActiveFarmReminders();
  const id = `feed-reminder-${hour}-${minute}`;
  const filtered = current.filter((r) => r.id !== id);

  const newReminder: ScheduledReminder = {
    id,
    title: "🐔 Subah Ki Feed Ka Waqt!",
    body: "Din shift ki bori ka khata darj karein aur paani ka pipeline check karein.",
    hour,
    minute,
    repeats: true,
    channel: "farm-daily-reminders",
    url: "/(worker)/today",
    enabled: true,
    createdAt: new Date().toISOString(),
  };

  await saveReminders([...filtered, newReminder]);
  return id;
}

/**
 * Schedule daily evening master register close reminder (Default: 7:00 PM)
 */
export async function scheduleEveningRegisterReminder(hour: number = 19, minute: number = 0): Promise<string> {
  const current = await getActiveFarmReminders();
  const id = `register-reminder-${hour}-${minute}`;
  const filtered = current.filter((r) => r.id !== id);

  const newReminder: ScheduledReminder = {
    id,
    title: "📋 Rozana Register Band Karne Ka Waqt!",
    body: "Aaj ki 24-ghantay ki feed, amwaat aur baqi stock register mein darj karein.",
    hour,
    minute,
    repeats: true,
    channel: "farm-daily-reminders",
    url: "/(worker)/today",
    enabled: true,
    createdAt: new Date().toISOString(),
  };

  await saveReminders([...filtered, newReminder]);
  return id;
}

/**
 * Schedule medicine / vaccination reminder
 */
export async function scheduleVaccinationReminder(taskName: string, hour: number = 10, minute: number = 0): Promise<string> {
  const current = await getActiveFarmReminders();
  const id = `vaccine-reminder-${Date.now()}`;

  const newReminder: ScheduledReminder = {
    id,
    title: "💉 Dawaai / Teeka Reminder!",
    body: `${taskName} ka waqt ho gaya hai. Register mein entry darj karein.`,
    hour,
    minute,
    repeats: false,
    channel: "farm-daily-reminders",
    url: "/(worker)/vaccinations",
    enabled: true,
    createdAt: new Date().toISOString(),
  };

  await saveReminders([...current, newReminder]);
  return id;
}

/**
 * Send instant alert (Used for testing and critical mortality spikes > 2%)
 */
export async function sendInstantFarmAlert(
  title: string,
  body: string,
  data: Record<string, any> = { url: "/(worker)/today" },
): Promise<void> {
  // 1. Show sleek in-app floating banner
  showToast({
    type: "warning",
    title,
    message: body,
  });

  // 2. If Web browser has notification permissions, fire native browser notification
  if (
    Platform.OS === "web" &&
    typeof window !== "undefined" &&
    "Notification" in window &&
    Notification.permission === "granted"
  ) {
    try {
      new Notification(title, {
        body,
        icon: "/favicon.png",
        data,
      });
    } catch {
      // ignore
    }
  }
}

/**
 * Cancel all scheduled reminders
 */
export async function cancelAllFarmReminders(): Promise<void> {
  try {
    await AsyncStorage.removeItem(REMINDERS_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/**
 * Check routine reminders upon opening the app
 */
export async function checkRoutineRemindersOnOpen(): Promise<void> {
  const reminders = await getActiveFarmReminders();
  if (reminders.length === 0) return;

  const now = new Date();
  const currentHour = now.getHours();

  // If opening between 7 AM and 9 AM and feed reminder is on
  if (currentHour >= 7 && currentHour <= 9) {
    const feedReminder = reminders.find((r) => r.id.startsWith("feed-reminder") && r.enabled);
    if (feedReminder) {
      showToast({
        type: "info",
        title: feedReminder.title,
        message: feedReminder.body,
      });
    }
  }

  // If opening after 6 PM (18:00) and register reminder is on
  if (currentHour >= 18 && currentHour <= 22) {
    const regReminder = reminders.find((r) => r.id.startsWith("register-reminder") && r.enabled);
    if (regReminder) {
      showToast({
        type: "info",
        title: regReminder.title,
        message: regReminder.body,
      });
    }
  }
}
