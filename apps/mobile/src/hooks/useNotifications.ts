import { useEffect, useState } from "react";
import { useRouter } from "expo-router";
import {
  requestNotificationPermissions,
  scheduleDailyFeedReminder,
  scheduleEveningRegisterReminder,
  sendInstantFarmAlert,
  cancelAllFarmReminders,
  getActiveFarmReminders,
  checkRoutineRemindersOnOpen,
} from "../services/notificationService";
import { showToast } from "../store/useToastStore";
import { setupPhoneNotifications } from "../services/nativeNotifications";
import { useAuthStore } from "../store/useAuthStore";

export function useNotifications() {
  const router = useRouter();
  const user = useAuthStore((state) => state.user);
  const [hasPermission, setHasPermission] = useState<boolean>(true);
  const [scheduledCount, setScheduledCount] = useState<number>(0);

  useEffect(() => {
    // 1. Check permissions and active schedules
    requestNotificationPermissions().then((granted) => {
      setHasPermission(granted);
    });

    getActiveFarmReminders().then((items) => {
      setScheduledCount(items.length);
    });

    // 2. Check routine notifications on app open
    checkRoutineRemindersOnOpen();
  }, []);

  // Phone notifications (native only): permission, badge, entry reminder,
  // missed-shift and vaccination-due alerts once the user is known.
  useEffect(() => {
    if (!user) return;
    setupPhoneNotifications({
      role: user.role,
      shedId: user.assignedShedId || user.shed?.id || null,
    });
  }, [user?.id]);

  const enableDefaultRoutineReminders = async () => {
    await cancelAllFarmReminders();
    await scheduleDailyFeedReminder(7, 30);
    await scheduleEveningRegisterReminder(19, 0);

    const active = await getActiveFarmReminders();
    setScheduledCount(active.length);

    showToast({
      type: "success",
      title: "Routine Reminders Active!",
      message: "Subah 7:30 AM (Feed) aur Sham 7:00 PM (Register) ke reminders activate ho gaye hain.",
    });
  };

  const testInstantAlert = async () => {
    await sendInstantFarmAlert(
      "🚨 Chooza Amwaat Warning Test",
      "Shed 1: Mortality spike detected. Baraye meharbani doctor ki hidayat par amal karein.",
      { url: "/(worker)/today" },
    );
  };

  return {
    hasPermission,
    scheduledCount,
    enableDefaultRoutineReminders,
    testInstantAlert,
  };
}
