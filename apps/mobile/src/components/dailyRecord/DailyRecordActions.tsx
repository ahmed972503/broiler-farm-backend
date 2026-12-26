import React, { useState } from "react";
import { View, Text, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { recordDateKey } from "@broiler/shared";
import { useTheme } from "../../theme";
import { apiFetch, API_BASE_URL } from "../../api/client";
import { useAuthStore } from "../../store/useAuthStore";
import { useSyncStore, syncAndConfirm } from "../../store/useSyncStore";
import { OfflineStore } from "../../db/offlineStore";
import { showToast } from "../../store/useToastStore";
import { Button, FormModal, Input } from "../ui";

/**
 * Edit + Delete for one daily-record row (Daily Register / history /
 * admin register). Entries are never locked: Edit always opens a
 * prefilled pop-up and saves to the same server row; Delete always
 * asks with a designed confirm, then deletes the server row. When
 * offline the change is queued as a DAILY_RECORD sync mutation.
 */
export interface DailyRecordActionsProps {
  record: any;
  tx: (en: string, ur: string) => string;
  /** Reload the list after a successful/queued edit or delete.
   *  Receives the change so the list can update totals optimistically
   *  before the server refresh returns. */
  onChanged?: (change?: {
    type: "update" | "delete";
    id: string;
    payload?: any;
  }) => void | Promise<void>;
  /** Applied synchronously BEFORE the network save/toast so the row
   *  and totals move in the same render as the modal closing.
   *  onChanged still runs after the server confirms (refresh), and
   *  also on failure (rollback to server truth). */
  onOptimistic?: (change: {
    type: "update" | "delete";
    id: string;
    payload?: any;
  }) => void;
  variant?: "icons" | "buttons";
}

function isServerRowId(id: any): boolean {
  const s = String(id || "");
  return (
    !!s &&
    !/^[fc]-\d+$/.test(s) &&
    !s.startsWith("daily_") &&
    !s.startsWith("daily-") &&
    !s.startsWith("feed-")
  );
}

function isNetworkError(error: string): boolean {
  return /cannot connect|network|failed to fetch|timeout|timed out/i.test(
    error || "",
  );
}

export function DailyRecordActions({
  record,
  tx,
  onChanged,
  onOptimistic,
  variant = "icons",
}: DailyRecordActionsProps) {
  const { colors } = useTheme();
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedDay, setFeedDay] = useState("");
  const [feedNight, setFeedNight] = useState("");
  const [mortDay, setMortDay] = useState("");
  const [mortNight, setMortNight] = useState("");
  const [culls, setCulls] = useState("");
  const [openingFeed, setOpeningFeed] = useState("");
  const [received, setReceived] = useState("");
  const [openingBirds, setOpeningBirds] = useState("");

  const recordId = String(record?._id || record?.id || "");
  const dateKey = recordDateKey(record?.date);
  const shedId = String(
    record?.shedId?.id || record?.shedId?._id || record?.shedId || "",
  );
  const batchId = String(
    record?.batchId?.id || record?.batchId?._id || record?.batchId || "",
  );
  const shedLabel =
    record?.shedName ||
    (record?.shedNumber != null ? `Shed ${record.shedNumber}` : "");
  const flockLabel = record?.flockNumber || record?.batchNumber || "";
  const identityLabel = [shedLabel, flockLabel].filter(Boolean).join(" • ");

  const openEdit = () => {
    const fd = Number(record?.feedUsedDayShiftBags ?? record?.feedDay) || 0;
    const fn = Number(record?.feedUsedNightShiftBags ?? record?.feedNight) || 0;
    const md = Number(record?.mortalityDayShift ?? record?.mortDay) || 0;
    const mn = Number(record?.mortalityNightShift ?? record?.mortNight) || 0;
    setFeedDay(`${fd || (fn ? 0 : Number(record?.feedUsedBags) || 0)}`);
    setFeedNight(`${fn}`);
    setMortDay(`${md || (mn ? 0 : Number(record?.mortalityCount) || 0)}`);
    setMortNight(`${mn}`);
    setCulls(`${Number(record?.culls) || 0}`);
    setOpeningFeed(
      `${Number(record?.openingFeedStockBags ?? record?.sfOpen) || 0}`,
    );
    setReceived(`${Number(record?.feedReceivedBags) || 0}`);
    setOpeningBirds(
      `${Number(record?.openingBirds ?? record?.birdsOpen) || 0}`,
    );
    setEditOpen(true);
  };

  const queue = async (
    action: "UPDATE" | "DELETE",
    payload: any,
  ): Promise<"synced" | "pending"> => {
    const queued = await OfflineStore.enqueueMutation(
      "DAILY_RECORD",
      action,
      { ...payload, shedId: shedId || undefined, batchId: batchId || undefined },
      `daily_${action.toLowerCase()}_full_${dateKey}_${shedId}`,
    );
    // Queued edits/deletes must actually attempt sync now, and the
    // toast must say pending until the server confirms.
    const { token, user } = useAuthStore.getState();
    return syncAndConfirm(
      useSyncStore.getState().syncWithServer,
      API_BASE_URL,
      token,
      user?.id,
      queued.clientMutationId,
    );
  };

  const saveEdit = async () => {
    const fd = Math.max(0, parseFloat(feedDay) || 0);
    const fn = Math.max(0, parseFloat(feedNight) || 0);
    const md = Math.max(0, parseInt(mortDay, 10) || 0);
    const mn = Math.max(0, parseInt(mortNight, 10) || 0);
    const recv = Math.max(0, parseFloat(received) || 0);
    const transferred = Number(record?.feedTransferredOutBags) || 0;
    const payload = {
      id: recordId,
      date: dateKey,
      // Prefilled from the record: both sections apply, incl. zeroes.
      entrySection: "full",
      // No opening/closing: server derives both from dispatch +
      // daily records (owner rule 2026-12-26).
      feedUsedDayShiftBags: fd,
      feedUsedNightShiftBags: fn,
      feedUsedBags: fd + fn,
      feedReceivedBags: recv,
      feedTransferredOutBags: transferred,
      mortalityDayShift: md,
      mortalityNightShift: mn,
      mortalityCount: md + mn,
      culls: Math.max(0, parseInt(culls, 10) || 0),
      openingBirds: Math.max(0, parseInt(openingBirds, 10) || 0) || undefined,
    };
    setBusy(true);
    // Optimistic FIRST: row + totals update and the modal closes in
    // this render, before the (slow) server save and toast. Waiting
    // for the PUT left stale totals on screen for seconds.
    onOptimistic?.({ type: "update", id: recordId, payload });
    setEditOpen(false);
    let syncState: "synced" | "pending" = "synced";
    try {
      if (isServerRowId(recordId)) {
        const res = await apiFetch(
          `/api/daily-records/${encodeURIComponent(recordId)}`,
          {
            method: "PUT",
            body: JSON.stringify({
              ...payload,
              shedId: shedId || undefined,
              batchId: batchId || undefined,
            }),
          },
        );
        if (!res.success && !isNetworkError(res.error || "")) {
          showToast({
            type: "error",
            title: tx("Update Failed", "Update Nahi Hua"),
            message: res.error || "Update failed",
          });
          await onChanged?.(); // rollback optimistic to server truth
          return;
        }
        if (!res.success) syncState = await queue("UPDATE", payload);
      } else {
        syncState = await queue("UPDATE", payload);
      }
      showToast({
        type: syncState === "synced" ? "success" : "warning",
        title: tx("Record Updated!", "Record Update Ho Gaya!"),
        message: tx(
          `${dateKey} entry updated${syncState === "synced" ? "." : " on this device — sync pending hai."}`,
          `${dateKey} ki entry update ho gayi${syncState === "synced" ? "." : " — sync pending hai."}`,
        ),
      });
      await onChanged?.({ type: "update", id: recordId, payload });
    } catch (e: any) {
      showToast({
        type: "error",
        title: tx("Update Failed", "Update Nahi Hua"),
        message: e?.message || "Update failed",
      });
      await onChanged?.(); // rollback optimistic to server truth
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    setBusy(true);
    // Optimistic FIRST, same as edit: row/totals move immediately.
    onOptimistic?.({ type: "delete", id: recordId });
    setDeleteOpen(false);
    let syncState: "synced" | "pending" = "synced";
    try {
      if (isServerRowId(recordId)) {
        const res = await apiFetch(
          `/api/daily-records/${encodeURIComponent(recordId)}`,
          { method: "DELETE" },
        );
        if (!res.success && !isNetworkError(res.error || "")) {
          showToast({
            type: "error",
            title: tx("Delete Failed", "Delete Nahi Hua"),
            message: res.error || "Delete failed",
          });
          await onChanged?.(); // rollback optimistic to server truth
          return;
        }
        if (!res.success) syncState = await queue("DELETE", { id: recordId, date: dateKey });
      } else {
        syncState = await queue("DELETE", { id: recordId, date: dateKey });
      }
      showToast({
        type: syncState === "synced" ? "success" : "warning",
        title: tx("Record Deleted", "Record Delete Ho Gaya"),
        message: tx(
          `${dateKey} entry deleted${syncState === "synced" ? "." : " on this device — sync pending hai."}`,
          `${dateKey} ki entry delete ho gayi${syncState === "synced" ? "." : " — sync pending hai."}`,
        ),
      });
      await onChanged?.({ type: "delete", id: recordId });
    } catch (e: any) {
      showToast({
        type: "error",
        title: tx("Delete Failed", "Delete Nahi Hua"),
        message: e?.message || "Delete failed",
      });
      await onChanged?.(); // rollback optimistic to server truth
    } finally {
      setBusy(false);
    }
  };

  const field = (
    label: string,
    value: string,
    onChangeText: (v: string) => void,
    editable = true,
  ) => (
    <View style={{ flex: 1 }}>
      <Input
        label={label}
        value={value}
        onChangeText={onChangeText}
        editable={editable}
        keyboardType="numeric"
      />
    </View>
  );

  return (
    <>
      {variant === "buttons" ? (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={openEdit}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: 8,
              backgroundColor: "#EFF6FF",
              borderWidth: 1,
              borderColor: "#BFDBFE",
            }}
          >
            <Ionicons name="create-outline" size={15} color="#2563EB" />
            <Text style={{ fontSize: 12, fontWeight: "700", color: "#2563EB" }}>
              {tx("Edit", "Edit")}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => setDeleteOpen(true)}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 4,
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: 8,
              backgroundColor: "#FEF2F2",
              borderWidth: 1,
              borderColor: "#FECACA",
            }}
          >
            <Ionicons name="trash-outline" size={15} color="#DC2626" />
            <Text style={{ fontSize: 12, fontWeight: "700", color: "#DC2626" }}>
              {tx("Delete", "Delete")}
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 5,
          }}
        >
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={openEdit}
            style={{
              width: 30,
              height: 30,
              borderRadius: 8,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: "#EFF6FF",
              borderWidth: 1,
              borderColor: "#BFDBFE",
            }}
          >
            <Ionicons name="create-outline" size={15} color="#2563EB" />
          </TouchableOpacity>
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => setDeleteOpen(true)}
            style={{
              width: 30,
              height: 30,
              borderRadius: 8,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: "#FEF2F2",
              borderWidth: 1,
              borderColor: "#FECACA",
            }}
          >
            <Ionicons name="trash-outline" size={15} color="#DC2626" />
          </TouchableOpacity>
        </View>
      )}

      <FormModal
        visible={editOpen}
        title={tx(
          `Edit Entry — ${dateKey}${identityLabel ? ` • ${identityLabel}` : ""}`,
          `Entry Edit Karein — ${dateKey}${identityLabel ? ` • ${identityLabel}` : ""}`,
        )}
        onClose={() => setEditOpen(false)}
      >
        <View style={{ flexDirection: "row", gap: 10 }}>
          {field(tx("Feed Day (bags)", "Feed Din (borian)"), feedDay, setFeedDay)}
          {field(tx("Feed Night (bags)", "Feed Raat (borian)"), feedNight, setFeedNight)}
        </View>
        <View style={{ flexDirection: "row", gap: 10 }}>
          {field(tx("Mortality Day", "Mout Din"), mortDay, setMortDay)}
          {field(tx("Mortality Night", "Mout Raat"), mortNight, setMortNight)}
        </View>
        <View style={{ flexDirection: "row", gap: 10 }}>
          {field(tx("Culls", "Kaat"), culls, setCulls)}
          {field(tx("Opening Birds", "Shuru Chooza"), openingBirds, setOpeningBirds)}
        </View>
        <View style={{ flexDirection: "row", gap: 10 }}>
          {field(tx("SF Open (bags, server)", "SF Shuru (borian, server)"), openingFeed, setOpeningFeed, false)}
          {field(tx("Stock IN (bags)", "Stock IN (borian)"), received, setReceived)}
        </View>
        <View
          style={{ flexDirection: "row", justifyContent: "flex-end", gap: 10 }}
        >
          <Button
            title={tx("Cancel", "Radd Karein")}
            variant="ghost"
            onPress={() => setEditOpen(false)}
          />
          <Button
            title={tx("Save", "Save Karein")}
            loading={busy}
            onPress={saveEdit}
          />
        </View>
      </FormModal>

      <FormModal
        visible={deleteOpen}
        title={tx("Delete Record?", "Record Delete Karein?")}
        onClose={() => setDeleteOpen(false)}
      >
        <Text
          style={{ fontSize: 14, color: colors.text, lineHeight: 20, marginBottom: 16 }}
        >
          {tx(
            `Delete the ${dateKey} daily entry (feed + chooza)? This cannot be undone.`,
            `${dateKey} ki rozana entry (feed + chooza) delete karein? Yeh wapas nahi aayegi.`,
          )}
        </Text>
        <View
          style={{ flexDirection: "row", justifyContent: "flex-end", gap: 10 }}
        >
          <Button
            title={tx("No, Cancel", "Nahi, Radd Karein")}
            variant="ghost"
            onPress={() => setDeleteOpen(false)}
          />
          <Button
            title={tx("Yes, Delete", "Haan, Delete Karein")}
            variant="danger"
            loading={busy}
            onPress={confirmDelete}
          />
        </View>
      </FormModal>
    </>
  );
}
