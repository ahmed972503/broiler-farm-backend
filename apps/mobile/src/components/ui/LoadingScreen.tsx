import React from "react";
import { View, Text, ActivityIndicator, ViewStyle, StyleSheet } from "react-native";
import { useTheme } from "../../theme";
import { useTranslation } from "react-i18next";

export interface LoadingScreenProps {
  message?: string;
  subMessage?: string;
  style?: ViewStyle;
  minHeight?: number;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({
  message,
  subMessage,
  style,
  minHeight = 360,
}) => {
  const { colors, typography, spacing } = useTheme();
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";

  return (
    <View
      style={[
        styles.container,
        {
          minHeight,
          backgroundColor: colors.background,
          padding: spacing.xl,
        },
        style,
      ]}
    >
      <View
        style={[
          styles.indicatorWrapper,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            shadowColor: colors.primary,
          },
        ]}
      >
        <ActivityIndicator size="large" color={colors.primary} />
      </View>

      <Text
        style={[
          styles.message,
          {
            color: colors.text,
            fontSize: typography.sizes.base,
            fontWeight: typography.weights.bold,
          },
        ]}
      >
        {message || (isUrdu ? "Data load ho raha hai..." : "Loading data...")}
      </Text>

      {subMessage ? (
        <Text
          style={[
            styles.subMessage,
            {
              color: colors.textSecondary,
              fontSize: typography.sizes.xs,
            },
          ]}
        >
          {subMessage}
        </Text>
      ) : (
        <Text
          style={[
            styles.subMessage,
            {
              color: colors.textMuted,
              fontSize: typography.sizes.xs,
            },
          ]}
        >
          {isUrdu ? "Barah-e-karam intezar karein..." : "Please wait a moment..."}
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    width: "100%",
  },
  indicatorWrapper: {
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 3,
    marginBottom: 16,
  },
  message: {
    textAlign: "center",
  },
  subMessage: {
    marginTop: 6,
    textAlign: "center",
  },
});
