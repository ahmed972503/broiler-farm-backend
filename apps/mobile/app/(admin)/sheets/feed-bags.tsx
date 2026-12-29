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
import { apiFetch, getCachedApiData, subscribeToApiCache, beginPullRefresh } from "../../../src/api/client";
import { useTranslation } from "react-i18next";

function fmt(n: number) {
  return Number(n || 0).toLocaleString("en-PK");
}

type Tab = "receive" | "out";

const PAGE_SIZE = 20;

export default function FeedBagsSheetsScreen() {
  const { colors, typography, spacing, borderRadius } = useTheme();
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  const [tab, setTab] = useState<Tab>("receive");
  // Pagination: cards shown per list; totals below always use ALL rows.
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [receives, setReceives] = useState<any[]>(getCachedApiData("/api/sheets/feed-receive") || []);
  const [outs, setOuts] = useState<any[]>((getCachedApiData("/api/sheets/feed-out") || []).filter((t: any) => t.type === "transfer_out"));
  const [loading, setLoading] = useState(!getCachedApiData("/api/sheets/feed-receive"));
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showReceiveForm, setShowReceiveForm] = useState(false);
  const [showOutForm, setShowOutForm] = useState(false);

  // Server headline totals (sibling keys beside data); null = fall back
  // to summing rows (old backend / first cached render).
  const [receiveTotals, setReceiveTotals] = useState<any>(null);
  const [outTotals, setOutTotals] = useState<any>(null);

  const [date, setDate] = useState(getTodayISO());
  const [supplier, setSupplier] = useState("");
  const [bags, setBags] = useState("");
  const [rate, setRate] = useState("");
  const [paidAmount, setPaidAmount] = useState("");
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
      if (a.success) {
        setReceives(a.data || []);
        const ax: any = a;
        if (ax.totalBags != null || ax.totalAmount != null) {
          setReceiveTotals({
            totalBags: ax.totalBags,
            totalAmount: ax.totalAmount,
            paidAmount: ax.paidAmount,
            balanceAmount: ax.balanceAmount,
          });
        }
      }
      if (b.success) {
        setOuts(
          (b.data || []).filter((t: any) => t.type === "transfer_out"),
        );
        if ((b as any).totals) setOutTotals((b as any).totals);
      }
    } catch (e) {
      console.warn(e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    load();
    const u1 = subscribeToApiCache("/api/sheets/feed-receive", (d, extras) => {
      if (!d) return;
      setReceives(d || []);
      if (extras && (extras.totalBags != null || extras.totalAmount != null)) {
        setReceiveTotals({
          totalBags: extras.totalBags,
          totalAmount: extras.totalAmount,
          paidAmount: extras.paidAmount,
          balanceAmount: extras.balanceAmount,
        });
      }
    });
    const u2 = subscribeToApiCache("/api/sheets/feed-out", (d, extras) => {
      if (!d) return;
      setOuts((d || []).filter((t: any) => t.type === "transfer_out"));
      if (extras?.totals) setOutTotals(extras.totals);
    });
    return () => { u1(); u2(); };
  }, []);

  const addReceive = async () => {
    const b = Number(bags);
    const r = Number(rate);
    if (!supplier.trim() || !b || !r) {
      showToast({
        type: "error",
        title: tx("Fill required fields: supplier, bags, rate", "Supplier, bags, rate zaroori"),
      });
      return;
    }
    const paid = paidAmount.trim() === "" ? 0 : Number(paidAmount);
    const total = b * r;
    if (!Number.isFinite(paid) || paid < 0) {
      showToast({ type: "error", title: tx("Paid amount cannot be negative", "Paid amount negative nahi ho sakta") });
      return;
    }
    if (paid > total) {
      showToast({
        type: "error",
        title: tx(
          `Paid amount Rs ${fmt(paid)} cannot be more than total Rs ${fmt(total)}`,
          `Paid amount Rs ${fmt(paid)} total Rs ${fmt(total)} se zyada nahi ho sakta`,
        ),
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
          // Single feed stock — no starter/grower/finisher types.
          feedType: "feed",
          bags: b,
          ratePerBag: r,
          notes: notes.trim() || undefined,
          paymentStatus: paid >= total ? "paid" : paid > 0 ? "partial" : "pending",
          amountPaid: paid,
        }),
      });
      if (res.success) {
        setBags("");
        setRate("");
        setPaidAmount("");
        setNotes("");
        showToast({
          type: "success",
          title: tx(
            `Received — Rs ${fmt(b * r)}`,
            `Receive OK — Rs ${fmt(b * r)}`,
          ),
        });
        setShowReceiveForm(false);
        setVisibleCount(PAGE_SIZE);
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
        title: tx("Farm + bags required", "Farm naam + bags zaroori"),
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
          // Single feed stock — no starter/grower/finisher types.
          feedType: "feed",
          bags: b,
          notes: outNotes.trim() || undefined,
        }),
      });
      if (res.success) {
        setOutBags("");
        setOutNotes("");
        showToast({ type: "success", title: "Out OK" });
        setShowOutForm(false);
        setVisibleCount(PAGE_SIZE);
        await load();
      } else showToast({ type: "error", title: res.error || "Failed" });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingScreen />;

  const sum = (rows: any[], f: (r: any) => number) =>
    rows.reduce((a, r) => a + (Number(f(r)) || 0), 0);
  const recvBags = receiveTotals?.totalBags ?? sum(receives, (r) => r.bags);
  const recvBilled =
    receiveTotals?.totalAmount ?? sum(receives, (r) => r.totalAmount);
  const recvPaid =
    receiveTotals?.paidAmount ??
    sum(receives, (r) => r.paidAmount ?? r.amountPaid);
  const recvBalance =
    receiveTotals?.balanceAmount ?? Number(recvBilled) - Number(recvPaid);

  const isDispatch = (r: any) => r.source === "dispatch";
  const outCurrent =
    outTotals?.dispatchBagsCurrentFlocks ??
    sum(outs.filter((r) => isDispatch(r) && r.isCurrentFlock), (r) => r.bags);
  const outDispatchAll =
    outTotals?.dispatchBagsAllTime ??
    sum(outs.filter(isDispatch), (r) => r.bags);
  const outManual =
    outTotals?.manualOutBags ??
    sum(outs.filter((r) => !isDispatch(r)), (r) => r.bags);

  const previewAmount =
    Number(bags) > 0 && Number(rate) > 0 ? Number(bags) * Number(rate) : null;
  const previewPaid =
    paidAmount.trim() === "" ? 0 : Math.max(0, Number(paidAmount) || 0);
  const previewBalance =
    previewAmount != null ? Math.max(0, previewAmount - previewPaid) : null;

  const visibleReceives = receives.slice(0, visibleCount);
  const visibleOuts = outs.slice(0, visibleCount);

  const renderPagination = (shown: number, total: number) =>
    total > 0 ? (
      <View style={{ marginTop: 4, marginBottom: spacing.base }}>
        <Text
          style={{
            color: colors.textSecondary,
            fontSize: 12,
            textAlign: "center",
            marginBottom: shown < total ? 8 : 0,
          }}
        >
          {tx(
            `Showing ${shown} of ${total}`,
            `${total} mein se ${shown} dikh rahi hain`,
          )}
        </Text>
        {shown < total ? (
          <Button
            title={tx("Load more", "Aur dikhao")}
            variant="outline"
            onPress={() => setVisibleCount((c) => c + PAGE_SIZE)}
          />
        ) : null}
      </View>
    ) : null;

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
            beginPullRefresh(); // pull = server-fresh, bypass 3-min cache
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
      {/* Commented out at owner request 2026-12-29 — subtitle line hidden, restore when he says.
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
      */}

      <View style={{ flexDirection: "row", gap: 8, marginBottom: spacing.base }}>
        {(["receive", "out"] as Tab[]).map((t) => (
          <TouchableOpacity
            key={t}
            onPress={() => {
              setTab(t);
              setVisibleCount(PAGE_SIZE);
            }}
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
          <View
            style={[
              styles.rowCard,
              { borderColor: colors.border, backgroundColor: colors.surface },
            ]}
          >
            <View style={styles.grid}>
              <Metric label={tx("Bags received", "Bags receive")} value={fmt(recvBags)} colors={colors} />
              <Metric label={tx("Billed", "Total bill")} value={`Rs ${fmt(recvBilled)}`} colors={colors} />
              <Metric label={tx("Paid", "Ada")} value={`Rs ${fmt(recvPaid)}`} colors={colors} />
              <Metric label={tx("Balance", "Baqaya")} value={`Rs ${fmt(recvBalance)}`} colors={colors} />
            </View>
          </View>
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

            <Input
              label={tx("Bags", "Bags")}
              value={bags}
              onChangeText={setBags}
              keyboardType="numeric"
            />
            <Input
              label={tx("Rate per bag (Rs)", "Rate / bag (Rs)")}
              value={rate}
              onChangeText={setRate}
              keyboardType="numeric"
            />
            <Input
              label={tx("Paid Amount (Rs)", "Paid Amount (Rs)")}
              value={paidAmount}
              onChangeText={setPaidAmount}
              keyboardType="numeric"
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
                <Text style={{ color: colors.textSecondary, fontSize: 13, marginTop: 6 }}>
                  {tx("Paid", "Ada")}: Rs {fmt(previewPaid)}
                </Text>
                <Text style={{ color: previewBalance != null && previewBalance > 0 ? colors.danger : colors.text, fontSize: 13, fontWeight: "700", marginTop: 2 }}>
                  {tx("Balance", "Baqi")}: Rs {fmt(previewBalance ?? 0)}
                </Text>
                {previewPaid > previewAmount ? (
                  <Text style={{ color: colors.danger, fontSize: 12, marginTop: 4 }}>
                    {tx("Paid amount cannot be more than total", "Paid amount total se zyada nahi ho sakta")}
                  </Text>
                ) : null}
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
          {visibleReceives.map((r) => {
            const paid = Number(r.paidAmount ?? r.amountPaid ?? 0);
            const bal = Number(
              r.balanceAmount ?? (Number(r.totalAmount) || 0) - paid,
            );
            const status =
              r.paymentStatus ||
              (bal <= 0 ? "paid" : paid > 0 ? "partial" : "pending");
            const statusColor =
              status === "paid"
                ? colors.success
                : status === "partial"
                  ? colors.warning
                  : colors.danger;
            const statusBg =
              status === "paid"
                ? colors.successBg
                : status === "partial"
                  ? colors.warningBg
                  : colors.dangerBg;
            return (
              <View
                key={r._id || r.id}
                style={[
                  styles.rowCard,
                  { borderColor: colors.border, backgroundColor: colors.card },
                ]}
              >
                <View style={styles.cardHeader}>
                  <Text style={{ color: colors.text, fontWeight: "800", fontSize: 17, flex: 1 }}>
                    {r.bags} {tx("bags", "bags")}
                    <Text style={{ color: colors.textSecondary, fontWeight: "600", fontSize: 13 }}>
                      {"  "}· Rs {fmt(r.ratePerBag)}/{tx("bag", "bag")}
                    </Text>
                  </Text>
                  <Text
                    style={{
                      color: statusColor,
                      backgroundColor: statusBg,
                      fontSize: 11,
                      fontWeight: "800",
                      paddingHorizontal: 9,
                      paddingVertical: 3,
                      borderRadius: 999,
                      overflow: "hidden",
                    }}
                  >
                    {String(status).toUpperCase()}
                  </Text>
                </View>
                <Text style={{ color: colors.text, fontSize: 14, fontWeight: "600", marginTop: 4 }}>
                  {r.supplier}
                </Text>
                <Text style={{ color: colors.textSecondary, fontSize: 12, marginTop: 1 }}>
                  {r.date}
                  {r.notes ? ` · ${r.notes}` : ""}
                </Text>
                <View style={[styles.amountRows, { borderTopColor: colors.border }]}>
                  <View style={styles.amountRow}>
                    <Text style={{ color: colors.textSecondary, fontSize: 13 }}>{tx("Total", "Kul")}</Text>
                    <Text style={{ color: colors.text, fontSize: 14, fontWeight: "700" }}>Rs {fmt(r.totalAmount)}</Text>
                  </View>
                  <View style={styles.amountRow}>
                    <Text style={{ color: colors.textSecondary, fontSize: 13 }}>{tx("Paid", "Ada")}</Text>
                    <Text style={{ color: colors.success, fontSize: 14, fontWeight: "700" }}>Rs {fmt(paid)}</Text>
                  </View>
                  <View style={styles.amountRow}>
                    <Text style={{ color: colors.textSecondary, fontSize: 13 }}>{tx("Balance", "Baqi")}</Text>
                    <Text style={{ color: bal > 0 ? colors.danger : colors.text, fontSize: 14, fontWeight: "800" }}>Rs {fmt(bal)}</Text>
                  </View>
                </View>
              </View>
            );
          })}
          {renderPagination(visibleReceives.length, receives.length)}
        </View>
      ) : (
        <View>
          <View
            style={[
              styles.rowCard,
              { borderColor: colors.border, backgroundColor: colors.surface },
            ]}
          >
            <View style={styles.grid}>
              <Metric label={tx("Current flock dispatch", "Current flock dispatch")} value={`${fmt(outCurrent)} bags`} colors={colors} />
              <Metric label={tx("All-time dispatch", "All-time dispatch")} value={`${fmt(outDispatchAll)} bags`} colors={colors} />
              <Metric label={tx("Manual out", "Manual out")} value={`${fmt(outManual)} bags`} colors={colors} />
              <Metric
                label={tx("Total out (all-time)", "Total out (all-time)")}
                value={`${fmt(outTotals?.totalOutBagsAllTime ?? Number(outDispatchAll) + Number(outManual))} bags`}
                colors={colors}
              />
            </View>
          </View>
          <Button
            title={tx("Add Out — doosra farm", "Add Out — doosra farm")}
            onPress={() => setShowOutForm(true)}
            style={{ marginBottom: 6 }}
          />
          {/* Line removed (owner 2026-12-29): Shed dispatch auto show hota hai line EN/UR preserved commented; button/cards/totals unchanged.
          <Text
            style={{
              color: colors.textSecondary,
              fontSize: 12,
              marginBottom: spacing.base,
            }}
          >
            {tx(
              "Shed dispatch auto show hota hai — dobara add na karein.",
              "Shed dispatch auto show hota hai — dobara add na karein.",
            )}
          </Text> */}
          <FormModal
            visible={showOutForm}
            title={tx("Add Out — doosra farm", "Add Out — doosra farm")}
            onClose={() => setShowOutForm(false)}
          >
            <Text
              style={{
                color: colors.textSecondary,
                fontSize: 12,
                marginBottom: 10,
              }}
            >
              {tx(
                "Shed dispatch auto show hota hai — dobara add na karein. Yeh sirf doosray farm ko bheji feed ke liye hai.",
                "Shed dispatch auto show hota hai — dobara add na karein. Yeh sirf doosray farm ko bheji feed ke liye hai.",
              )}
            </Text>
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

            <Input
              label={tx("Bags out", "Bags out")}
              value={outBags}
              onChangeText={setOutBags}
              keyboardType="numeric"
            />
            <Input
              label={tx("Remarks", "Remarks")}
              value={outNotes}
              onChangeText={setOutNotes}
              placeholder="Chotiyan / emergency…"
            />
            <Button
              title={tx("Add Out — doosra farm", "Add Out — doosra farm")}
              onPress={addOut}
              loading={submitting}
            />
          </FormModal>
          {visibleOuts.map((r) => (
            <View
              key={r._id || r.id}
              style={[
                styles.rowCard,
                { borderColor: colors.border, backgroundColor: colors.card },
              ]}
            >
              <View style={styles.cardHeader}>
                <Text style={{ color: colors.text, fontWeight: "800", fontSize: 17, flex: 1 }}>
                  {r.bags} {tx("bags", "bags")}
                </Text>
                <Text
                  style={{
                    color: "#fff",
                    backgroundColor:
                      r.source === "dispatch" ? colors.primary : colors.warning,
                    fontSize: 11,
                    fontWeight: "700",
                    paddingHorizontal: 9,
                    paddingVertical: 3,
                    borderRadius: 999,
                    overflow: "hidden",
                  }}
                >
                  {r.source === "dispatch"
                    ? tx("Shed dispatch", "Shed dispatch")
                    : tx("Manual out", "Manual out")}
                </Text>
              </View>
              <Text style={{ color: colors.text, fontSize: 14, fontWeight: "600", marginTop: 4 }}>
                {r.partyName}
              </Text>
              <View style={[styles.amountRows, { borderTopColor: colors.border }]}>
                <View style={styles.amountRow}>
                  <Text style={{ color: colors.textSecondary, fontSize: 13 }}>{tx("Date", "Tareekh")}</Text>
                  <Text style={{ color: colors.text, fontSize: 13, fontWeight: "600" }}>{r.date}</Text>
                </View>
                {r.source === "dispatch" && r.batchNumber ? (
                  <View style={styles.amountRow}>
                    <Text style={{ color: colors.textSecondary, fontSize: 13 }}>{tx("Flock", "Flock")}</Text>
                    <Text style={{ color: colors.text, fontSize: 13, fontWeight: "600" }}>
                      {r.batchNumber}
                      {r.isCurrentFlock ? ` · ${tx("current flock", "current flock")}` : ""}
                    </Text>
                  </View>
                ) : null}
                {r.source !== "dispatch" && r.brand ? (
                  <View style={styles.amountRow}>
                    <Text style={{ color: colors.textSecondary, fontSize: 13 }}>{tx("Brand", "Brand")}</Text>
                    <Text style={{ color: colors.text, fontSize: 13, fontWeight: "600" }}>{r.brand}</Text>
                  </View>
                ) : null}
                {r.notes ? (
                  <View style={styles.amountRow}>
                    <Text style={{ color: colors.textSecondary, fontSize: 13 }}>{tx("Remarks", "Remarks")}</Text>
                    <Text style={{ color: colors.text, fontSize: 13, fontWeight: "600" }}>{r.notes}</Text>
                  </View>
                ) : null}
              </View>
            </View>
          ))}
          {renderPagination(visibleOuts.length, outs.length)}
        </View>
      )}
    </ScrollView>
  );
}

function Metric({
  label,
  value,
  colors,
}: {
  label: string;
  value: string;
  colors: any;
}) {
  return (
    <View style={{ width: "48%", marginBottom: 8 }}>
      <Text style={{ color: colors.textMuted, fontSize: 11 }}>{label}</Text>
      <Text style={{ color: colors.text, fontWeight: "700", fontSize: 15 }}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  rowCard: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  amountRows: {
    borderTopWidth: 1,
    marginTop: 10,
    paddingTop: 8,
    gap: 4,
  },
  amountRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
});
