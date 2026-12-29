import React from "react";
import { View, Text } from "react-native";
import { useTheme } from "../../../../theme";
import { useAuthStore } from "../../../../store/useAuthStore";
import { Card, Badge } from "../../../ui";
import { DailyRecordActions } from "../../../dailyRecord/DailyRecordActions";
import { flockDayNumber } from "@broiler/shared";
import { LoadMoreFooter, useVisibleCount } from "../../../LoadMore";

export interface DailyLogSectionProps {
  dailyState: any;
  tx: (en: string, ur: string) => string;
  colors: any;
  mode: string;
  styles: any;
}

export default function DailyLogSection({
  dailyState,
  tx,
  colors,
}: DailyLogSectionProps) {
  const { typography } = useTheme();
  const { user } = useAuthStore();
  const { dailyRecords, fetchDailyRecords } = dailyState;
  const page = useVisibleCount();

  return (
    <View style={{ marginTop: 6 }}>
      {dailyRecords.length === 0 ? (
        <Card style={{ padding: 20, alignItems: "center" }}>
          <Text style={{ color: colors.textSecondary }}>
            {tx("No daily entries found.", "Koi rozana entry nahi mili.")}
          </Text>
        </Card>
      ) : (
        dailyRecords.slice(0, page.visibleCount).map((record: any) => (
          <Card
            key={record._id || record.id || record.date}
            style={{ marginVertical: 4 }}
            elevated
          >
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <View>
                <Text
                  style={{
                    color: colors.text,
                    fontSize: typography.sizes.base,
                    fontWeight: typography.weights.bold,
                  }}
                >
                  {record.date} (Day{" "}
                  {flockDayNumber(record.placementDate, record.date) ??
                    record.ageInDays ??
                    "—"}
                  )
                </Text>
                <Text
                  style={{
                    color: colors.textMuted,
                    fontSize: typography.sizes.xs,
                  }}
                >
                  Logged by {record.createdBy?.name || user?.name || "Worker"}
                </Text>
              </View>
              {/* Entries are never locked. */}
              <Badge label="EDITABLE" variant="success" size="sm" />
            </View>
            <View
              style={{
                flexDirection: "row",
                marginTop: 8,
                gap: 12,
              }}
            >
              <Text style={{ fontSize: 12, color: colors.textSecondary }}>
                Feed:{" "}
                <Text style={{ fontWeight: "700", color: colors.primary }}>
                  {record.feedUsedBags || 0} bags
                </Text>
              </Text>
              <Text style={{ fontSize: 12, color: colors.textSecondary }}>
                Mortality:{" "}
                <Text style={{ fontWeight: "700", color: colors.danger }}>
                  {record.mortalityCount || 0} birds
                </Text>
              </Text>
            </View>
            <View style={{ marginTop: 10 }}>
              <DailyRecordActions
                record={record}
                tx={tx}
                variant="buttons"
                onChanged={fetchDailyRecords}
              />
            </View>
          </Card>
        ))
      )}
      <LoadMoreFooter shown={Math.min(page.visibleCount, dailyRecords.length)} total={dailyRecords.length} onLoadMore={page.loadMore} />
    </View>
  );
}
