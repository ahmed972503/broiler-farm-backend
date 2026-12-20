import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  RefreshControl,
  TouchableOpacity,
  StyleSheet,
} from "react-native";
import { useTheme } from "../../../src/theme";
import {
  Button,
  Input,
  showToast,
  LoadingScreen,
  DatePickerField,
  FormModal,
  getTodayISO,
  addDaysToISO,
} from "../../../src/components/ui";
import { apiFetch, getCachedApiData, subscribeToApiCache } from "../../../src/api/client";
import { useTranslation } from "react-i18next";
import { FEED_TYPES } from "@broiler/shared";

function fmt(n: number) {
  return Number(n || 0).toLocaleString("en-PK");
}

type Tab = "receive" | "out";

export default function FeedBagsSheetsScreen() {
  const { colors, typography, spacing, borderRadius } = useTheme();
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  const [tab, setTab] = useState<Tab>("receive");
  const [receives, setReceives] = useState<any[]>(getCachedApiData("/api/sheets/feed-receive") || []);
  const [outs, setOuts] = useState<any[]>((getCachedApiData("/api/sheets/feed-out") || []).filter((t: any) => t.type === "transfer_out"));
  const [loading, setLoading] = useState(!getCachedApiData("/api/sheets/feed-receive"));
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showReceiveForm, setShowReceiveForm] = useState(false);
  const [showOutForm, setShowOutForm] = useState(false);

  const [date, setDate] = useState(getTodayISO());
  const [supplier, setSupplier] = useState("");
  const [feedType, setFeedType] = useState<string>(FEED_TYPES[0] || "feed");
  const [bags, setBags] = useState("");
  const [rate, setRate] = useState("");
  const [notes, setNotes] = useState("");

  const [partyName, setPartyName] = useState("");
  const [brand, setBrand] = useState("Star Feed");
  const [outBags, setOutBags] = useState("");
  const [outNotes, setOutNotes] = useState("");

  const load = async () => {
    try {
      const [a, b] = await Promise.all([
        apiFetch("/api/sheets/feed-receive"),
        apiFetch("/api/sheets/feed-out"),
      ]);
      if (a.success) setReceives(a.data || []);
      if (b.success)
        setOuts(
          (b.data || []).filter((t: any) => t.type === "transfer_out"),
        );
    } catch (e) {
      console.warn(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    load();
    const u1 = subscribeToApiCache("/api/sheets/feed-receive", (d) => d && setReceives(d || []));
    const u2 = subscribeToApiCache("/api/sheets/feed-out", (d) => d && setOuts((d || []).filter((t: any) => t.type === "transfer_out")));
    return () => { u1(); u2(); };
  }, []);

  const addReceive = async () => {
    const b = Number(bags);
    const r = Number(rate);
    if (!supplier.trim() || !b || !r) {
      showToast({
        type: "error",
        title: tx("Supplier, bags, rate zaroori", "Fill required fields"),
      });
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch("/api/sheets/feed-receive", {
        method: "POST",
        body: JSON.stringify({
          supplier: supplier.trim(),
          date,
          feedType,
          bags: b,
          bagWeightKg: 50,
          ratePerBag: r,
          notes: notes.trim() || undefined,
          paymentStatus: "pending",
          amountPaid: 0,
        }),
      });
      if (res.success) {
        setBags("");
        setRate("");
        setNotes("");
        showToast({
          type: "success",
          title: tx(
            `Received — Rs ${fmt(b * r)}`,
            `Receive OK — Rs ${fmt(b * r)}`,
          ),
        });
        setShowReceiveForm(false);
        await load();
      } else showToast({ type: "error", title: res.error || "Failed" });
    } finally {
      setSubmitting(false);
    }
  };

  const addOut = async () => {
    const b = Number(outBags);
    if (!partyName.trim() || !b) {
      showToast({
        type: "error",
        title: tx("Farm naam + bags zaroori", "Farm + bags required"),
      });
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch("/api/sheets/feed-out", {
        method: "POST",
        body: JSON.stringify({
          date,
          partyName: partyName.trim(),
          type: "transfer_out",
          brand,
          feedType,
          bags: b,
          bagWeightKg: 50,
          notes: outNotes.trim() || undefined,
        }),
      });
      if (res.success) {
        setOutBags("");
        setOutNotes("");
        showToast({ type: "success", title: "Out OK" });
        setShowOutForm(false);
        await load();
      } else showToast({ type: "error", title: res.error || "Failed" });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingScreen />;

  const previewAmount =
    Number(bags) > 0 && Number(rate) > 0 ? Number(bags) * Number(rate) : null;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ padding: spacing.base, paddingBottom: 48 }}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            load();
          }}
        />
      }
    >
      <Text
        style={{
          color: colors.text,
          fontWeight: typography.weights.bold,
          fontSize: typography.sizes.lg,
        }}
      >
        Feed Bags Receive / Out
      </Text>
      <Text
        style={{
          color: colors.textSecondary,
          fontSize: typography.sizes.sm,
          marginBottom: spacing.md,
          marginTop: 4,
        }}
      >
        {tx(
          "Existing Feed screen unchanged — this is a new sheet.",
          "Purani Feed Stock screen alag — yeh nayi sheet hai.",
        )}
      </Text>

      <View style={{ flexDirection: "row", gap: 8, marginBottom: spacing.base }}>
        {(["receive", "out"] as Tab[]).map((t) => (
          <TouchableOpacity
            key={t}
            onPress={() => setTab(t)}
            style={{
              flex: 1,
              paddingVertical: 12,
              borderRadius: borderRadius.md,
              backgroundColor: tab === t ? colors.primary : colors.card,
              borderWidth: 1.5,
              borderColor: tab === t ? colors.primary : colors.border,
              alignItems: "center",
            }}
          >
            <Text
              style={{
                color: tab === t ? "#fff" : colors.text,
                fontWeight: "700",
                fontSize: 13,
              }}
            >
              {t === "receive" ? "Receive (In)" : "Out"}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {tab === "receive" ? (
        <View>
          <Button
            title={tx("Add Receive", "Receive Add")}
            onPress={() => setShowReceiveForm(true)}
            style={{ marginBottom: spacing.base }}
          />
          <FormModal
            visible={showReceiveForm}
            title={tx("Add Receive", "Receive Add")}
            onClose={() => setShowReceiveForm(false)}
          >
            <DatePickerField
              label={tx("Receive Date", "Receive Tareekh")}
              value={date}
              onChangeDate={setDate}
              quickPresets={[
                { label: tx("Today", "Aaj"), iso: getTodayISO() },
                {
                  label: tx("Yesterday", "Kal"),
                  iso: addDaysToISO(getTodayISO(), -1),
                },
              ]}
            />
            <Input
              label={tx("Supplier", "Supplier")}
              value={supplier}
              onChangeText={setSupplier}
              placeholder="Feed mill / dealer"
            />

            <Text
              style={{
                fontSize: typography.sizes.sm,
                fontWeight: typography.weights.semibold,
                color: colors.text,
                marginBottom: 8,
              }}
            >
              {tx("Feed Type", "Feed Type")}
            </Text>
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                gap: 8,
                marginBottom: 14,
              }}
            >
              {(FEED_TYPES as readonly string[]).map((ft) => (
                <TouchableOpacity
                  key={ft}
                  onPress={() => setFeedType(ft)}
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    borderRadius: 10,
                    borderWidth: 1.5,
                    borderColor:
                      feedType === ft ? colors.primary : colors.border,
                    backgroundColor:
                      feedType === ft ? colors.primary : colors.surface,
                  }}
                >
                  <Text
                    style={{
                      color: feedType === ft ? "#fff" : colors.text,
                      fontSize: 13,
                      fontWeight: "700",
                      textTransform: "capitalize",
                    }}
                  >
                    {ft}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Input
              label={tx("Bags", "Bags")}
              value={bags}
              onChangeText={setBags}
              keyboardType="numeric"
              placeholder="1500"
            />
            <Input
              label={tx("Rate per bag (Rs)", "Rate / bag (Rs)")}
              value={rate}
              onChangeText={setRate}
              keyboardType="numeric"
              placeholder="4500"
            />
            {previewAmount != null ? (
              <View
                style={{
                  backgroundColor: colors.surface,
                  borderRadius: 8,
                  padding: 12,
                  marginBottom: 12,
                  borderWidth: 1,
                  borderColor: colors.border,
                }}
              >
                <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
                  Amount (bags × rate)
                </Text>
                <Text
                  style={{
                    color: colors.primary,
                    fontWeight: "800",
                    fontSize: 18,
                  }}
                >
                  Rs {fmt(previewAmount)}
                </Text>
              </View>
            ) : null}
            <Input
              label={tx("Remarks", "Remarks / rest")}
              value={notes}
              onChangeText={setNotes}
              placeholder="Optional notes"
            />
            <Button
              title={tx("Add Receive", "Receive Add")}
              onPress={addReceive}
              loading={submitting}
            />
          </FormModal>
          {receives.map((r) => (
            <View
              key={r._id || r.id}
              style={[
                styles.rowCard,
                { borderColor: colors.border, backgroundColor: colors.card },
              ]}
            >
              <Text style={{ color: colors.text, fontWeight: "700" }}>
                {r.bags} bags · {r.feedType} · Rs {fmt(r.ratePerBag)}/bag
              </Text>
              <Text
                style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }}
              >
                {r.date} · {r.supplier} · Total Rs {fmt(r.totalAmount)}
                {r.notes ? ` · ${r.notes}` : ""}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        <View>
          <Button
            title={tx("Add Out", "Out Add")}
            onPress={() => setShowOutForm(true)}
            style={{ marginBottom: spacing.base }}
          />
          <FormModal
            visible={showOutForm}
            title={tx("Add Out", "Out Add")}
            onClose={() => setShowOutForm(false)}
          >
            <DatePickerField
              label={tx("Out Date", "Out Tareekh")}
              value={date}
              onChangeDate={setDate}
              quickPresets={[
                { label: tx("Today", "Aaj"), iso: getTodayISO() },
                {
                  label: tx("Yesterday", "Kal"),
                  iso: addDaysToISO(getTodayISO(), -1),
                },
              ]}
            />
            <Input
              label={tx("Other farm / party", "Doosra farm / party")}
              value={partyName}
              onChangeText={setPartyName}
              placeholder="Farm name"
            />
            <Input
              label="Brand"
              value={brand}
              onChangeText={setBrand}
              placeholder="Star Feed"
            />

            <Text
              style={{
                fontSize: typography.sizes.sm,
                fontWeight: typography.weights.semibold,
                color: colors.text,
                marginBottom: 8,
              }}
            >
              {tx("Feed Type", "Feed Type")}
            </Text>
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                gap: 8,
                marginBottom: 14,
              }}
            >
              {(FEED_TYPES as readonly string[]).map((ft) => (
                <TouchableOpacity
                  key={ft}
                  onPress={() => setFeedType(ft)}
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    borderRadius: 10,
                    borderWidth: 1.5,
                    borderColor:
                      feedType === ft ? colors.primary : colors.border,
                    backgroundColor:
                      feedType === ft ? colors.primary : colors.surface,
                  }}
                >
                  <Text
                    style={{
                      color: feedType === ft ? "#fff" : colors.text,
                      fontSize: 13,
                      fontWeight: "700",
                      textTransform: "capitalize",
                    }}
                  >
                    {ft}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Input
              label={tx("Bags out", "Bags out")}
              value={outBags}
              onChangeText={setOutBags}
              keyboardType="numeric"
              placeholder="100"
            />
            <Input
              label={tx("Remarks", "Remarks")}
              value={outNotes}
              onChangeText={setOutNotes}
              placeholder="Chotiyan / emergency…"
            />
            <Button
              title={tx("Add Out", "Out Add")}
              onPress={addOut}
              loading={submitting}
            />
          </FormModal>
          {outs.map((r) => (
            <View
              key={r._id || r.id}
              style={[
                styles.rowCard,
                { borderColor: colors.border, backgroundColor: colors.card },
              ]}
            >
              <Text style={{ color: colors.text, fontWeight: "700" }}>
                {r.bags} bags → {r.partyName}
              </Text>
              <Text
                style={{ color: colors.textSecondary, fontSize: 12, marginTop: 2 }}
              >
                {r.date} · {r.feedType} · {r.brand}
                {r.notes ? ` · ${r.notes}` : ""}
              </Text>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  rowCard: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
  },
});
