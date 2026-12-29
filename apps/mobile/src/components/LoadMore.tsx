import React, { useEffect, useState } from "react";
import { View, Text } from "react-native";
import { useTranslation } from "react-i18next";
import { useTheme } from "../theme";
import { Button } from "./ui";

export const LOAD_MORE_PAGE_SIZE = 20;

/**
 * Visible-row count for long lists: first 20, Load more adds 20.
 * Resets to 20 whenever any reset dependency changes (tab/filter/
 * search/shed). Totals on a screen must always use ALL rows, never
 * the visible slice.
 */
export function useVisibleCount(resetDeps: unknown[] = []) {
  const [visibleCount, setVisibleCount] = useState(LOAD_MORE_PAGE_SIZE);
  useEffect(() => {
    setVisibleCount(LOAD_MORE_PAGE_SIZE);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, resetDeps);
  return {
    visibleCount,
    loadMore: () => setVisibleCount((c) => c + LOAD_MORE_PAGE_SIZE),
  };
}

export function LoadMoreFooter({
  shown,
  total,
  onLoadMore,
}: {
  shown: number;
  total: number;
  onLoadMore: () => void;
}) {
  const { colors } = useTheme();
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  if (total <= 0) return null;
  return (
    <View style={{ alignItems: "center", marginTop: 12, marginBottom: 8, gap: 8 }}>
      <Text style={{ color: colors.textSecondary, fontSize: 12, textAlign: "center" }}>
        {isUrdu
          ? `${total} mein se ${shown} dikh rahi hain`
          : `Showing ${shown} of ${total}`}
      </Text>
      {shown < total ? (
        <Button
          title={isUrdu ? "Aur dikhao" : "Load more"}
          variant="outline"
          size="sm"
          onPress={onLoadMore}
        />
      ) : null}
    </View>
  );
}
