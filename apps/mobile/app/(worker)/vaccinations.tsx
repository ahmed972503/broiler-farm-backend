import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  RefreshControl,
  TextInput,
} from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useTheme, brandColors } from "../../src/theme";
import { useAuthStore } from "../../src/store/useAuthStore";
import { Button, Card, Badge, showToast, LoadingScreen, FormModal } from "../../src/components/ui";
import { apiFetch, API_BASE_URL, beginPullRefresh } from "../../src/api/client";
import { resolveWorkerShed } from "../../src/utils/shedHelper";
import { OfflineStore } from "../../src/db/offlineStore";
import { useSyncStore, syncAndConfirm } from "../../src/store/useSyncStore";
import { useLanguage } from "../../src/i18n";
import { showDialog } from "../../src/components/ui/AppDialog";

// Common quick-add chips for fast 1-tap medicine input
const COMMON_MEDICINE_CHIPS = [
  "Biozyme",
  "Growvite",
  "Amoxy",
  "Glucose",
  "Paracetamol",
  "FRA C-12",
  "Respifine",
  "Mucolator",
  "Ventilin",
  "Neovit-Fort",
  "Vitamin C",
  "Acidifier",
  "Colistin",
  "Liver Tonic",
];

type MedicineRegisterEntry = {
  day: number;
  date: string;
  detail: string;
  isDitto?: boolean;
};

export default function WorkerVaccinationsScreen() {
  const { colors, spacing, typography, borderRadius, mode } = useTheme();
  const { user, token } = useAuthStore();
  const { syncWithServer } = useSyncStore();
  const { tx, isUrdu } = useLanguage();

  const shedId = resolveWorkerShed(user).shedId;

  const [activeTab, setActiveTab] = useState<"register" | "tasks">("register");
  // No cache seed: stale tasks / empty state must not paint as final.
  const [tasks, setTasks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [batchId, setBatchId] = useState<string>("");
  const [flockAge, setFlockAge] = useState<number>(1);
  const [placementDate, setPlacementDate] = useState<string>("");
  const [shedName, setShedName] = useState<string>(resolveWorkerShed(user).shedName);
  const dayTouchedRef = useRef(false);

  // Medicine entries state
  const [entries, setEntries] = useState<MedicineRegisterEntry[]>([]);
  const [selectedDay, setSelectedDay] = useState<number>(1);
  const [medicineInput, setMedicineInput] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [showMedicineForm, setShowMedicineForm] = useState(false);

  // Flock age derives from placement date (placement day = Day 1),
  // same rule as worker Today / kharcha — never a stored label.
  const dayFromPlacement = (placement: string, dateStr: string) => {
    const p = String(placement || "").slice(0, 10);
    const d = String(dateStr || "").slice(0, 10);
    if (!p || !d) return 1;
    const diff = Math.round(
      (new Date(`${d}T00:00:00`).getTime() -
        new Date(`${p}T00:00:00`).getTime()) /
        86400000,
    );
    return Math.max(1, diff + 1);
  };
  const dateForDay = (day: number) => {
    const p = String(placementDate || "").slice(0, 10);
    if (!p) return new Date().toISOString().slice(0, 10);
    const dt = new Date(`${p}T00:00:00`);
    dt.setDate(dt.getDate() + Math.max(0, day - 1));
    return dt.toISOString().slice(0, 10);
  };

  const loadData = async () => {
    try {
      if (!shedId) {
        setOffline(true);
        return;
      }
      if (shedId) {
        const [shedRes, res, medRes] = await Promise.all([
          apiFetch(`/api/sheds/${shedId}`, { forceRefresh: true }),
          apiFetch(`/api/vaccinations/tasks?shedId=${shedId}`, { forceRefresh: true }),
          apiFetch(`/api/vaccinations/medicines?shedId=${shedId}`, { forceRefresh: true }),
        ]);
        const batch =
          shedRes.data?.activeBatch || shedRes.data?.currentBatch || null;
        const activeBatchId =
          shedRes.data?.currentBatchId || batch?._id || batch?.id;
        if (activeBatchId) setBatchId(String(activeBatchId));
        if (shedRes.data?.name) setShedName(shedRes.data.name);
        const placement = String(batch?.placementDate || "").slice(0, 10);
        if (placement) setPlacementDate(placement);
        const todayLocal = new Date();
        const todayStr = `${todayLocal.getFullYear()}-${String(todayLocal.getMonth() + 1).padStart(2, "0")}-${String(todayLocal.getDate()).padStart(2, "0")}`;
        const age = placement
          ? dayFromPlacement(placement, todayStr)
          : Number(batch?.ageInDays) || 1;
        setFlockAge(age);
        if (!dayTouchedRef.current) setSelectedDay(age);
        if (res.success && Array.isArray(res.data)) {
          // Backend scopes by shed only, so old-flock tasks for this
          // shed come back too. Keep only the active flock's tasks.
          setTasks(
            activeBatchId
              ? res.data.filter(
                  (task: any) =>
                    String(
                      task?.batchId?.id || task?.batchId?._id || task?.batchId || "",
                    ) === String(activeBatchId),
                )
              : res.data,
          );
        }
        setOffline(!(shedRes.success && res.success && medRes.success));
        if (medRes.success && Array.isArray(medRes.data)) {
          const byDay = new Map<number, MedicineRegisterEntry>();
          for (const r of medRes.data) {
            const detail = r.medicineName || r.medicineDetails;
            if (!detail) continue;
            const day =
              Number(r.dayNumber) ||
              (placement ? dayFromPlacement(placement, r.date) : 1);
            if (!byDay.has(day)) {
              byDay.set(day, {
                day,
                date: String(r.date || "").slice(0, 10) || `Day ${day}`,
                detail,
                isDitto: String(detail).includes('"'),
              });
            }
          }
          setEntries([...byDay.values()].sort((a, b) => a.day - b.day));
        }
      }
    } catch (err) {
      console.warn("Failed to fetch tasks", err);
      setOffline(true);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [shedId]);

  // " " " " (Same as Yesterday / Ditto) Button Handler
  const handleDittoCopy = () => {
    const yesterdayDay = selectedDay > 1 ? selectedDay - 1 : 1;
    const yesterdayEntry = entries.find((e) => e.day === yesterdayDay);

    if (yesterdayEntry) {
      setMedicineInput(`"  "  "  " (${yesterdayEntry.detail})`);
      showToast({
        type: "info",
        title: tx("Ditto Applied! (\" \" \" \")", "Ditto Lag Gaya! (\" \" \" \")"),
        message: tx(
          `Yesterday's (Day ${yesterdayDay}) medicine copied.`,
          `Pichle din (Din ${yesterdayDay}) ki dawaai copy ho gayi hai.`,
        ),
      });
      showDialog(
        tx("Ditto Applied! (\" \" \" \")", "Ditto Lag Gaya! (\" \" \" \")"),
        tx(
          `Yesterday's (Day ${yesterdayDay}) medicine copied:\n\n${yesterdayEntry.detail}`,
          `Pichle din (Din ${yesterdayDay}) ki dawaai copy ho gayi hai:\n\n${yesterdayEntry.detail}`,
        ),
      );
    } else {
      setMedicineInput('"  "  "  "');
      showToast({
        type: "info",
        title: tx("Ditto Selected", "Ditto Chuna Gaya"),
        message: tx(
          "Same as yesterday's medicine selected.",
          "Pichle din jaisi dawaai set ho gayi.",
        ),
      });
    }
  };

  // Append a chip to current medicine line with " + "
  const handleAddChip = (chipName: string) => {
    if (!medicineInput.trim()) {
      setMedicineInput(chipName);
    } else if (medicineInput.includes(chipName)) {
      return;
    } else {
      setMedicineInput(`${medicineInput} + ${chipName}`);
    }
  };

  // Save Today's Medicine
  const handleSaveMedicine = async () => {
    if (!medicineInput.trim()) {
      showToast({
        type: "warning",
        title: tx("Enter Medicine", "Dawaai Likhein"),
        message: tx("Please enter medicine name.", "Baraye meharbani dawaai ka naam likhein."),
      });
      showDialog(
        tx("Enter Medicine", "Dawaai Likhein"),
        tx("Please enter medicine name.", "Baraye meharbani dawaai ka naam likhein."),
      );
      return;
    }

    setSubmitting(true);
    try {
      const trimmed = medicineInput.trim();
      const isDitto = medicineInput.includes('"');
      setEntries((prev) => {
        const existing = prev.find((e) => e.day === selectedDay);
        if (existing) {
          return prev.map((e) =>
            e.day === selectedDay
              ? { ...e, detail: trimmed, isDitto }
              : e,
          );
        }
        return [
          ...prev,
          {
            day: selectedDay,
            date: dateForDay(selectedDay),
            detail: trimmed,
            isDitto,
          },
        ].sort((a, b) => a.day - b.day);
      });

      // Medicine register entry is a MEDICINE_RECORD, not a vaccination
      // task — queueing it as VACCINATION_TASK made sync look up a task
      // that never existed ("Vaccination task not found" banner loop).
      const payload = {
        shedId,
        batchId: batchId || undefined,
        date: dateForDay(selectedDay),
        dayNumber: selectedDay,
        medicineName: medicineInput.trim(),
        medicineDetails: medicineInput.trim(),
        dosage: "As directed",
        route: "drinking_water",
        reason: "Daily medicine register",
        withdrawalPeriodDays: 0,
        administeredBy: user?.name || "Worker",
        loggedAt: new Date().toISOString(),
      };

      const queuedMed = await OfflineStore.enqueueMutation(
        "MEDICINE_RECORD",
        "CREATE",
        payload,
        `medicine_${shedId}_${payload.date}`,
      );
      const medSyncState = await syncAndConfirm(
        syncWithServer,
        API_BASE_URL,
        token,
        user?.id,
        queuedMed.clientMutationId,
      );

      setShowMedicineForm(false);

      showToast({
        type: medSyncState === "synced" ? "success" : "warning",
        title: tx("Medicine Saved!", "Dawaai Mehfooz Ho Gayi!"),
        message: tx(
          `Day ${selectedDay} medicine saved in register.${medSyncState === "synced" ? " Server par sync ho gaya." : " Sync pending hai."}`,
          `Din ${selectedDay} ki dawaai register mein darj ho gayi hai.${medSyncState === "synced" ? " Server par sync ho gaya." : " Sync pending hai."}`,
        ),
      });

      showDialog(
        tx("Saved!", "Mehfooz Ho Gaya!"),
        tx(
          `Day ${selectedDay} medicine saved in register.`,
          `Din ${selectedDay} ki dawaai register mein darj ho gayi hai.`,
        ),
      );
    } catch (err: any) {
      showToast({
        type: "error",
        title: tx("Save Failed", "Mehfooz Na Ho Saka"),
        message: err.message || tx("Failed to save medicine entry", "Dawaai entry mehfooz nahi ho saki"),
      });
      showDialog(
        tx("Error", "Ghalti"),
        err.message || tx("Failed to save medicine entry", "Dawaai entry mehfooz nahi ho saki"),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkComplete = async (task: any) => {
    try {
      const taskId = String(task.id || task._id || "");
      const payload = {
        taskId,
        completedAt: new Date().toISOString().split("T")[0],
        notes: `Administered by ${user?.name}`,
      };

      const queuedTask = await OfflineStore.enqueueMutation(
        "VACCINATION_TASK",
        "UPDATE",
        payload,
        `vaccination_task_${taskId}`,
      );

      setTasks((prev) =>
        prev.map((t) =>
          String(t.id || t._id || "") === taskId
            ? { ...t, status: "completed", completedAt: payload.completedAt }
            : t,
        ),
      );

      const taskSyncState = await syncAndConfirm(
        syncWithServer,
        API_BASE_URL,
        token,
        user?.id,
        queuedTask.clientMutationId,
      );

      showToast({
        type: taskSyncState === "synced" ? "success" : "warning",
        title: tx("Task Completed!", "Task Mukammal Ho Gaya!"),
        message: tx(
          `${task.vaccineName || task.title || "Task"} marked completed.${taskSyncState === "synced" ? "" : " Sync pending hai."}`,
          `${task.vaccineName || task.title || "Task"} kamyabi se mukammal mark ho gaya.${taskSyncState === "synced" ? "" : " Sync pending hai."}`,
        ),
      });

      showDialog(
        tx("Vaccine Administered!", "Teeka Lag Gaya!"),
        tx(
          `${task.vaccineName} marked as completed.`,
          `${task.vaccineName} kamyabi se lag gaya.`,
        ),
      );
    } catch (err: any) {
      showToast({
        type: "error",
        title: tx("Update Failed", "Update Na Ho Saka"),
        message: err.message || tx("Failed to update task", "Task update na ho saka"),
      });
      showDialog(
        tx("Error", "Ghalti"),
        err.message || tx("Failed to update task", "Task update na ho saka"),
      );
    }
  };

  // Vaccination tasks for the ACTIVE flock only (strict flock
  // identity: a task with another flock's batchId never shows, and
  // nothing shows until the active flock is known).
  const todayISO = (() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  })();
  const visibleTasks = (batchId
    ? tasks.filter(
        (task: any) =>
          String(task?.batchId?.id || task?.batchId?._id || task?.batchId || "") ===
          String(batchId),
      )
    : []
  )
    .slice()
    .sort(
      (a: any, b: any) =>
        String(a?.dueDate || "").localeCompare(String(b?.dueDate || "")) ||
        (Number(a?.ageInDays) || 0) - (Number(b?.ageInDays) || 0),
    );
  const taskState = (
    task: any,
  ): { key: string; label: string; variant: "success" | "warning" | "danger" | "info" | "neutral" } => {
    if (task?.status === "completed")
      return { key: "done", label: tx("Done", "Mukammal"), variant: "success" };
    if (task?.status === "skipped")
      return { key: "skipped", label: tx("Skipped", "Chor Diya"), variant: "neutral" };
    const due = String(task?.dueDate || "").slice(0, 10);
    if (due && due < todayISO)
      return { key: "overdue", label: tx("Overdue", "Waqt Guzar Gaya"), variant: "danger" };
    if (due === todayISO)
      return { key: "due", label: tx("Due Today", "Aaj Due Hai"), variant: "warning" };
    return { key: "upcoming", label: tx("Upcoming", "Aanay Wala"), variant: "info" };
  };
  const pendingTaskCount = visibleTasks.filter(
    (task: any) => task?.status !== "completed" && task?.status !== "skipped",
  ).length;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={[
        styles.container,
        {
          padding: spacing.base,
          maxWidth: 900,
          alignSelf: "center",
          width: "100%",
        },
      ]}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            beginPullRefresh(); // pull = server-fresh, bypass 3-min cache
            loadData();
          }}
          colors={[colors.primary]}
        />
      }
    >
      {/* 1. Clean Simple Header */}
      <View style={styles.cleanHeader}>
        <View style={styles.headerTopRow}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <MaterialCommunityIcons
              name="pill"
              size={22}
              color={colors.primary}
              style={{ marginRight: 6 }}
            />
            <Text
              style={{
                color: colors.text,
                fontSize: 18,
                fontWeight: "800",
              }}
            >
              {tx("Medicine Register", "Dawaai Register")}
            </Text>
          </View>
          <Text style={{ color: colors.textMuted, fontSize: 12, marginTop: 2 }}>
            {loading
              ? tx(`${shedName} • Loading from server…`, `${shedName} • Server se load ho raha hai…`)
              : tx(`${shedName} • Flock Age: Day ${flockAge}`, `${shedName} • Choozay Ki Umar: Din ${flockAge}`)}
          </Text>
        </View>

        {/* Day Navigator */}
        <View style={[styles.dayPickerPill, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <TouchableOpacity
            onPress={() => { dayTouchedRef.current = true; setSelectedDay(Math.max(1, selectedDay - 1)); }}
            style={styles.dayNavArrow}
          >
            <Ionicons name="chevron-back" size={16} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.dayNavText, { color: colors.text }]}>{loading ? tx("Day —", "Din —") : tx(`Day ${selectedDay}`, `Din ${selectedDay}`)}</Text>
          <TouchableOpacity
            onPress={() => { dayTouchedRef.current = true; setSelectedDay(Math.min(45, selectedDay + 1)); }}
            style={styles.dayNavArrow}
          >
            <Ionicons name="chevron-forward" size={16} color={colors.text} />
          </TouchableOpacity>
        </View>
        </View>
        {offline && !loading && (
          <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: "600", marginTop: 6 }}>
            {tx(
              "Offline — server data did not arrive; list below may be incomplete.",
              "Offline — server se data nahi aya, neeche wali list adhoori ho sakti hai.",
            )}
          </Text>
        )}
      </View>

      {/* 2. Compact, Super-Easy Entry Box (POP-UP) */}
      <TouchableOpacity
        onPress={() => setShowMedicineForm(true)}
        style={[styles.saveButton, { backgroundColor: colors.primary, marginBottom: 14 }]}
      >
        <Ionicons
          name="add-circle-outline"
          size={16}
          color="#FFFFFF"
          style={{ marginRight: 6 }}
        />
        <Text style={styles.saveButtonText}>
          {loading
            ? tx("Today's Medicine (Day —):", "Aaj Ki Dawaai (Din —):")
            : tx(`Today's Medicine (Day ${selectedDay}):`, `Aaj Ki Dawaai (Din ${selectedDay}):`)}
        </Text>
      </TouchableOpacity>

      <FormModal
        visible={showMedicineForm}
        title={tx(`Today's Medicine (Day ${selectedDay})`, `Aaj Ki Dawaai (Din ${selectedDay})`)}
        onClose={() => setShowMedicineForm(false)}
      >
      <View style={[styles.simpleEntryBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.boxLabel, { color: colors.text }]}>
          {tx(`Today's Medicine (Day ${selectedDay}):`, `Aaj Ki Dawaai (Din ${selectedDay}):`)}
        </Text>

        <TextInput
          value={medicineInput}
          onChangeText={setMedicineInput}
          placeholder={tx("Enter medicine name (e.g. Biozyme + Growvite)...", "Dawaai ka naam likhein (e.g. Biozyme + Growvite)...")}
          placeholderTextColor={colors.textMuted}
          multiline
          numberOfLines={2}
          style={[styles.simpleTextInput, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]}
        />

        {/* Fast Chips: Single horizontal scroll row (neat, zero screen clutter) */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.horizontalChipsRow}
          contentContainerStyle={{ gap: 6, paddingVertical: 4 }}
        >
          {COMMON_MEDICINE_CHIPS.map((chip) => {
            const isActive = medicineInput.includes(chip);
            return (
              <TouchableOpacity
                key={chip}
                onPress={() => handleAddChip(chip)}
                style={[
                  styles.minimalChip,
                  {
                    backgroundColor: isActive
                      ? (mode === "dark" ? brandColors.primaryLightAlpha20 : brandColors.primaryBg)
                      : colors.surface,
                    borderColor: isActive ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.minimalChipText,
                    {
                      color: isActive ? colors.primary : colors.textSecondary,
                      fontWeight: isActive ? "700" : "600",
                    },
                  ]}
                >
                  + {chip}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Action Buttons: Ditto & Save side-by-side */}
        <View style={styles.buttonRow}>
          <TouchableOpacity
            onPress={handleDittoCopy}
            style={[
              styles.dittoButton,
              {
                backgroundColor: mode === "dark" ? brandColors.primaryLightAlpha15 : brandColors.primaryBg,
                borderColor: colors.primary,
              },
            ]}
          >
            <MaterialCommunityIcons
              name="content-copy"
              size={16}
              color={colors.primary}
              style={{ marginRight: 6 }}
            />
            <Text style={[styles.dittoButtonText, { color: colors.primary }]}>
              {tx("Same as Yesterday", "Kal Jaisi (Ditto)")}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleSaveMedicine}
            style={[styles.saveButton, { backgroundColor: colors.primary }]}
          >
            <MaterialCommunityIcons
              name="check"
              size={16}
              color="#FFFFFF"
              style={{ marginRight: 6 }}
            />
            <Text style={styles.saveButtonText}>
              {submitting ? tx("Saving...", "Mehfooz Ho Raha Hai...") : tx("Save Medicine", "Dawaai Mehfooz Karein")}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
      </FormModal>

      {/* Register / Vaccination Tasks tabs */}
      <View style={[styles.tabRow, { borderColor: colors.border }]}>
        <TouchableOpacity
          onPress={() => setActiveTab("register")}
          style={[
            styles.tabItem,
            activeTab === "register" && {
              borderBottomColor: colors.primary,
              borderBottomWidth: 3,
            },
          ]}
        >
          <Text
            style={{
              fontSize: 13,
              fontWeight: activeTab === "register" ? "800" : "600",
              color:
                activeTab === "register" ? colors.primary : colors.textSecondary,
            }}
          >
            {tx("Medicine Register", "Dawaai Register")}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setActiveTab("tasks")}
          style={[
            styles.tabItem,
            activeTab === "tasks" && {
              borderBottomColor: colors.primary,
              borderBottomWidth: 3,
            },
          ]}
        >
          <Text
            style={{
              fontSize: 13,
              fontWeight: activeTab === "tasks" ? "800" : "600",
              color:
                activeTab === "tasks" ? colors.primary : colors.textSecondary,
            }}
          >
            {tx("Vaccination Tasks", "Teekay Ke Tasks")} ({loading ? "…" : visibleTasks.length})
            {pendingTaskCount > 0 ? ` • ${pendingTaskCount} ${tx("pending", "baqi")}` : ""}
          </Text>
        </TouchableOpacity>
      </View>

      {activeTab === "tasks" ? (
        <View style={{ gap: 8 }}>
          {loading ? (
            <Card style={{ padding: 24, alignItems: "center", borderColor: colors.border }}>
              <Text style={{ fontSize: 13, color: colors.textSecondary, fontWeight: "600" }}>
                {tx("Loading vaccination tasks…", "Teekay ke tasks load ho rahay hain…")}
              </Text>
            </Card>
          ) : visibleTasks.length === 0 ? (
            <Card style={{ padding: 24, alignItems: "center", borderColor: colors.border }}>
              <MaterialCommunityIcons
                name="needle"
                size={32}
                color={colors.textMuted}
                style={{ marginBottom: 6 }}
              />
              <Text style={{ fontSize: 13, color: colors.textSecondary, fontWeight: "600", textAlign: "center" }}>
                {offline
                  ? tx(
                      "Server tasks did not arrive — check internet.",
                      "Server tasks nahi aye — internet check karein.",
                    )
                  : tx(
                      "No vaccination tasks for this flock yet.",
                      "Is flock ke liye abhi koi teekay ka task nahi hai.",
                    )}
              </Text>
            </Card>
          ) : (
            visibleTasks.map((task: any) => {
              const state = taskState(task);
              const due = String(task?.dueDate || "").slice(0, 10);
              const isDone = state.key === "done" || state.key === "skipped";
              return (
                <Card
                  key={String(task.id || task._id || `${task.vaccineName}-${due}`)}
                  style={{ padding: 12, borderColor: colors.border }}
                >
                  <View
                    style={{
                      flexDirection: "row",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: 6,
                    }}
                  >
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 }}>
                      <MaterialCommunityIcons
                        name={isDone ? "check-circle-outline" : "needle"}
                        size={17}
                        color={isDone ? colors.primary : colors.textSecondary}
                      />
                      <Text style={{ fontSize: 14, fontWeight: "800", color: colors.text }}>
                        {task.vaccineName || task.title || tx("Vaccination", "Teeka")}
                      </Text>
                    </View>
                    <Badge label={state.label} variant={state.variant} size="sm" />
                  </View>
                  <Text style={{ fontSize: 12, color: colors.textSecondary, marginTop: 6 }}>
                    {task.ageInDays != null
                      ? `${tx(`Day ${task.ageInDays}`, `Din ${task.ageInDays}`)} • `
                      : ""}
                    {tx("Due:", "Due Tareekh:")} {due || "—"}
                    {task.route ? ` • ${task.route}` : ""}
                  </Text>
                  {task.notes ? (
                    <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 4, fontStyle: "italic" }}>
                      {task.notes}
                    </Text>
                  ) : null}
                  {state.key === "done" && task.completedAt ? (
                    <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 4 }}>
                      {tx("Completed:", "Mukammal:")}{" "}
                      {String(task.completedAt).slice(0, 10)}
                    </Text>
                  ) : null}
                  {!isDone ? (
                    <TouchableOpacity
                      onPress={() => handleMarkComplete(task)}
                      style={[
                        styles.saveButton,
                        { backgroundColor: colors.primary, marginTop: 10 },
                      ]}
                    >
                      <MaterialCommunityIcons
                        name="check"
                        size={16}
                        color="#FFFFFF"
                        style={{ marginRight: 6 }}
                      />
                      <Text style={styles.saveButtonText}>
                        {tx("Mark Done", "Mukammal Mark Karein")}
                      </Text>
                    </TouchableOpacity>
                  ) : null}
                </Card>
              );
            })
          )}
        </View>
      ) : (
      <>
      {/* 3. The Digital Ruled Notebook Register Table (Clean & Paper-like) */}
      <View style={[styles.notebookCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={[styles.notebookHeaderRow, { backgroundColor: "#1E293B" }]}>
          <Text style={[styles.colHead, { width: 75 }]}>{tx("DATE", "TAREEKH")}</Text>
          <Text style={[styles.colHead, { width: 45 }]}>{tx("DAY", "DIN")}</Text>
          <Text style={[styles.colHead, { flex: 1, textAlign: "left", paddingLeft: 8 }]}>
            {tx("MEDICINE DETAILS", "DAWAAI KI TAFSEEL")}
          </Text>
        </View>

        {loading ? (
          <Text style={{ padding: 16, fontSize: 13, color: colors.textSecondary, fontWeight: "600" }}>
            {tx("Loading from server…", "Server se load ho raha hai…")}
          </Text>
        ) : entries.length === 0 ? (
          <Text style={{ padding: 16, fontSize: 13, color: colors.textSecondary, fontWeight: "600" }}>
            {offline
              ? tx("Server record did not arrive — check internet.", "Server record nahi aya — internet check karein.")
              : tx("No medicine entries yet.", "Abhi koi dawaai entry nahi hai.")}
          </Text>
        ) : null}
        {entries.map((item, idx) => {
          const isSelected = item.day === selectedDay;
          const rowBg = isSelected
            ? (mode === "dark" ? brandColors.primaryLightAlpha20 : brandColors.primaryBg)
            : idx % 2 === 0
              ? colors.card
              : colors.surface;

          return (
            <TouchableOpacity
              key={item.day}
              onPress={() => {
                dayTouchedRef.current = true;
                setSelectedDay(item.day);
                setMedicineInput(item.detail);
                setShowMedicineForm(true);
              }}
              style={[
                styles.notebookRow,
                {
                  backgroundColor: rowBg,
                  borderBottomColor: colors.border,
                  borderLeftColor: isSelected ? colors.primary : "transparent",
                  borderLeftWidth: isSelected ? 4 : 0,
                },
              ]}
            >
              <View style={[styles.colCell, { width: isSelected ? 71 : 75 }]}>
                <Text
                  style={[
                    styles.dateText,
                    { color: isSelected ? colors.primary : colors.textMuted },
                  ]}
                >
                  {item.date}
                </Text>
              </View>

              <View style={[styles.colCell, { width: 45 }]}>
                <Text
                  style={[
                    styles.dayText,
                    { color: isSelected ? colors.primary : colors.text },
                  ]}
                >
                  {item.day}
                </Text>
              </View>

              <View
                style={[
                  styles.colCell,
                  { flex: 1, alignItems: "flex-start", paddingLeft: 8 },
                ]}
              >
                <Text
                  style={[
                    styles.medText,
                    { color: item.isDitto ? (mode === "dark" ? "#FBBF24" : "#B45309") : colors.text },
                    item.isDitto && { fontStyle: "italic", fontWeight: "700" },
                  ]}
                >
                  {item.detail}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>
      </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingBottom: 90,
  },
  cleanHeader: {
    flexDirection: "column",
    marginBottom: 12,
  },
  headerTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  dayPickerPill: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 0,
    marginLeft: 8,
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  dayNavArrow: {
    padding: 4,
  },
  dayNavText: {
    fontSize: 13,
    fontWeight: "800",
    paddingHorizontal: 8,
  },
  simpleEntryBox: {
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    marginBottom: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  boxLabel: {
    fontSize: 12,
    fontWeight: "700",
    marginBottom: 6,
  },
  simpleTextInput: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    fontSize: 13,
    minHeight: 46,
  },
  horizontalChipsRow: {
    marginVertical: 8,
  },
  minimalChip: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  minimalChipActive: {},
  minimalChipText: {
    fontSize: 11,
    fontWeight: "600",
  },
  minimalChipTextActive: {
    fontWeight: "700",
  },
  buttonRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 2,
  },
  dittoButton: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderRadius: 8,
    paddingVertical: 10,
  },
  dittoButtonText: {
    fontWeight: "700",
    fontSize: 12,
    flexShrink: 1,
    textAlign: "center",
  },
  saveButton: {
    flex: 1.2,
    minWidth: 0,
    paddingHorizontal: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8,
    paddingVertical: 10,
  },
  saveButtonText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 13,
    flexShrink: 1,
    textAlign: "center",
  },
  tabRow: {
    flexDirection: "row",
    borderBottomWidth: 1,
    marginBottom: 12,
  },
  tabItem: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: -1,
  },
  notebookCard: {
    borderRadius: 10,
    borderWidth: 1,
    overflow: "hidden",
  },
  notebookHeaderRow: {
    flexDirection: "row",
    backgroundColor: "#1E293B",
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  colHead: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "800",
    textAlign: "center",
  },
  notebookRow: {
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    minHeight: 36,
    paddingHorizontal: 4,
  },
  colCell: {
    paddingVertical: 6,
    justifyContent: "center",
    alignItems: "center",
  },
  dateText: {
    fontSize: 11,
    textAlign: "center",
    fontWeight: "600",
  },
  dayText: {
    fontSize: 11,
    textAlign: "center",
    fontWeight: "700",
  },
  medText: {
    fontSize: 12,
    lineHeight: 16,
  },
});
