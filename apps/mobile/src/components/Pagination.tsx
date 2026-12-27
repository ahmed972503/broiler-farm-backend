import React from "react";
import { View, Text, TouchableOpacity } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../theme";
import {
  DEFAULT_PAGE_SIZE,
  clampPage,
  pageCountFor,
  pageNumberTokens,
} from "./paginationLogic";

export { DEFAULT_PAGE_SIZE, paginate, clampPage } from "./paginationLogic";

interface PaginationProps {
  /** 1-based current page (clamped internally for display). */
  page: number;
  totalItems: number;
  pageSize?: number;
  onPageChange: (page: number) => void;
  isUrdu?: boolean;
}

/**
 * Professional list pagination: "Showing X–Y of Z", Prev/Next and
 * compact page numbers with ellipsis. Renders nothing when the
 * whole list fits on one page. Totals elsewhere on the screen
 * must always be computed from the full list, never this page.
 */
export default function Pagination({
  page,
  totalItems,
  pageSize = DEFAULT_PAGE_SIZE,
  onPageChange,
  isUrdu = false,
}: PaginationProps) {
  const { colors } = useTheme();
  const pageCount = pageCountFor(totalItems, pageSize);
  if (totalItems <= pageSize) return null;

  const current = clampPage(page, totalItems, pageSize);
  const from = (current - 1) * pageSize + 1;
  const to = Math.min(totalItems, current * pageSize);
  const tokens = pageNumberTokens(current, pageCount);

  const btn = (active: boolean, disabled: boolean) => ({
    minWidth: 34,
    height: 34,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: active ? colors.primary : colors.border,
    backgroundColor: active ? colors.primary : colors.surface,
    alignItems: "center" as const,
    justifyContent: "center" as const,
    opacity: disabled ? 0.4 : 1,
  });

  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
        paddingVertical: 10,
        paddingHorizontal: 4,
      }}
    >
      <Text style={{ color: colors.textSecondary, fontSize: 12 }}>
        {isUrdu
          ? `${totalItems} mein se ${from}–${to} dikha rahe hain`
          : `Showing ${from}–${to} of ${totalItems}`}
      </Text>

      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 6,
        }}
      >
        <TouchableOpacity
          accessibilityLabel={isUrdu ? "Pichla page" : "Previous page"}
          disabled={current <= 1}
          onPress={() => onPageChange(current - 1)}
          style={btn(false, current <= 1)}
        >
          <Ionicons
            name="chevron-back"
            size={16}
            color={colors.text}
          />
        </TouchableOpacity>

        {tokens.map((token, i) =>
          token === "…" ? (
            <Text
              key={`ellipsis-${i}`}
              style={{ color: colors.textMuted, fontSize: 13, paddingHorizontal: 2 }}
            >
              …
            </Text>
          ) : (
            <TouchableOpacity
              key={token}
              accessibilityLabel={`${isUrdu ? "Page" : "Page"} ${token}`}
              disabled={token === current}
              onPress={() => onPageChange(token)}
              style={btn(token === current, false)}
            >
              <Text
                style={{
                  fontSize: 13,
                  fontWeight: token === current ? "800" : "600",
                  color: token === current ? "#fff" : colors.text,
                }}
              >
                {token}
              </Text>
            </TouchableOpacity>
          ),
        )}

        <TouchableOpacity
          accessibilityLabel={isUrdu ? "Agla page" : "Next page"}
          disabled={current >= pageCount}
          onPress={() => onPageChange(current + 1)}
          style={btn(false, current >= pageCount)}
        >
          <Ionicons
            name="chevron-forward"
            size={16}
            color={colors.text}
          />
        </TouchableOpacity>
      </View>
    </View>
  );
}
