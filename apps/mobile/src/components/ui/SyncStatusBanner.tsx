import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { useTheme } from "../../theme";
import { useSyncStore } from "../../store/useSyncStore";
import { useAuthStore } from "../../store/useAuthStore";
import {
  API_BASE_URL,
  getOfflineStaleState,
  subscribeOfflineStale,
} from "../../api/client";
import { useTranslation } from "react-i18next";
import { showToast } from "./Toast";
import { useLanguage } from "../../i18n";

export const SyncStatusBanner: React.FC = () => {
  const { colors, spacing, typography, borderRadius } = useTheme();
  const {
    isSyncing,
    pendingCount,
    syncError,
    queueError,
    syncWithServer,
    refreshPendingCount,
    queueChecked,
    serverConfirmedAt,
  } = useSyncStore();
  const { token, user } = useAuthStore();
  const [offlineCachedAt, setOfflineCachedAt] = useState<number | null>(
    getOfflineStaleState().cachedAt,
  );
  useEffect(
    () => subscribeOfflineStale((st) => setOfflineCachedAt(st.cachedAt)),
    [],
  );
  const { t } = useTranslation();
  const { tx } = useLanguage();

  // Check the queue (and upload anything pending) on mount. Until the
  // queue has been read, pendingCount=0 means "unknown" — the banner
  // must not claim records are up to date on the server.
  useEffect(() => {
    refreshPendingCount();
    if (token && user) {
      syncWithServer(API_BASE_URL, token, user.id).catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, user?.id]);

  const handleSyncPress = async () => {
    if (token && user) {
      showToast({
        type: "info",
        title: tx("Syncing Data...", "Data Sync Ho Raha Hai..."),
        message: tx("Syncing data with cloud server.", "Server ke sath data sync ho raha hai."),
      });
      const ok = await syncWithServer(API_BASE_URL, token, user.id);
      if (ok) {
        showToast({
          type: "success",
          title: tx("Sync Successful!", "Sync Kamyab!"),
          message: tx(
            "All offline data saved to cloud server.",
            "Tamam offline data cloud server par mehfooz ho gaya.",
          ),
        });
      } else {
        showToast({
          type: "error",
          title: tx("Sync Failed", "Sync Na Ho Saka"),
          message:
            useSyncStore.getState().syncError ||
            tx(
              "Could not connect to server. Data remains safe on device.",
              "Server connect nahi ho saka. Data phone mein mehfooz hai.",
            ),
        });
      }
    }
  };

  // Offline stale copy on screen: say so plainly, with its time.
  // Net wapas aate hi fresh fetch is banner ko hata deta hai.
  if (offlineCachedAt) {
    const when = new Date(offlineCachedAt).toLocaleTimeString("en-PK", {
      hour: "numeric",
      minute: "2-digit",
      timeZone: "Asia/Karachi",
    });
    return (
      <View
        style={[
          styles.syncedBar,
          { backgroundColor: colors.warningBg, borderColor: colors.warning },
        ]}
      >
        <View style={[styles.dot, { backgroundColor: colors.warning }]} />
        <Text
          style={[
            styles.syncedText,
            { color: colors.text, fontSize: typography.sizes.xs },
          ]}
        >
          {tx(
            `Offline, purana data dikh raha hai (${when} tak ka)`,
            `Offline, purana data dikh raha hai (${when} tak ka)`,
          )}
          {pendingCount > 0
            ? ` • ${pendingCount} ${t("sync.pendingChanges")}`
            : ""}
        </Text>
      </View>
    );
  }

  if (!queueChecked && !isSyncing) {
    return (
      <View
        style={[
          styles.syncedBar,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <ActivityIndicator
          size="small"
          color={colors.textSecondary}
          style={{ marginRight: 6 }}
        />
        <Text
          style={[
            styles.syncedText,
            { color: colors.textSecondary, fontSize: typography.sizes.xs },
          ]}
        >
          {tx("Checking sync…", "Sync check ho raha hai…")}
        </Text>
      </View>
    );
  }

  if (pendingCount === 0 && !isSyncing && !syncError && !queueError) {
    return (
      <View
        style={[
          styles.syncedBar,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <View style={[styles.dot, { backgroundColor: colors.success }]} />
        <Text
          style={[
            styles.syncedText,
            { color: colors.textSecondary, fontSize: typography.sizes.xs },
          ]}
        >
          {serverConfirmedAt
            ? `${t("worker.syncedNotice")} • ${serverConfirmedAt}`
            : tx(
                "No pending entries on phone",
                "Phone par koi pending entry nahi",
              )}
        </Text>
      </View>
    );
  }

  return (
    <TouchableOpacity
      activeOpacity={0.8}
      onPress={handleSyncPress}
      disabled={isSyncing}
      style={[
        styles.banner,
        {
          backgroundColor: isSyncing
            ? colors.infoBg
            : syncError
              ? colors.dangerBg
              : colors.warningBg,
          borderColor: isSyncing
            ? colors.info
            : syncError
              ? colors.danger
              : colors.warning,
          borderRadius: borderRadius.md,
          marginVertical: spacing.xs,
          padding: spacing.sm,
        },
      ]}
    >
      <View style={styles.content}>
        {isSyncing ? (
          <ActivityIndicator
            size="small"
            color={colors.info}
            style={{ marginRight: spacing.sm }}
          />
        ) : (
          <View
            style={[
              styles.dot,
              {
                backgroundColor: syncError ? colors.danger : colors.warning,
                marginRight: spacing.sm,
              },
            ]}
          />
        )}
        <View style={{ flex: 1 }}>
          <Text
            style={[
              styles.bannerTitle,
              {
                color: isSyncing
                  ? colors.info
                  : syncError
                    ? colors.danger
                    : colors.warning,
                fontSize: typography.sizes.sm,
                fontWeight: typography.weights.bold,
              },
            ]}
          >
            {isSyncing
              ? t("sync.syncing")
              : syncError
                ? `${syncError} - ${tx("Tap to retry", "Dobara koshish karein")}`
                : `${pendingCount} ${t("sync.pendingChanges")} - ${tx("Tap to Sync", "Sync Karein")}`}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  banner: {
    borderWidth: 1,
    width: "100%",
  },
  content: {
    flexDirection: "row",
    alignItems: "center",
  },
  bannerTitle: {},
  syncedBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderRadius: 6,
    marginVertical: 4,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  syncedText: {
    fontWeight: "500",
  },
});
