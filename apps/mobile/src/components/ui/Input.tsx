import React, { useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  TextInputProps,
  StyleSheet,
  ViewStyle,
  TextStyle,
  Platform,
  Pressable,
} from "react-native";
import { useTheme } from "../../theme";

export interface InputProps extends TextInputProps {
  label?: string;
  error?: string;
  suffix?: string;
  containerStyle?: ViewStyle;
  inputStyle?: TextStyle;
  helperText?: string;
}

export function Input({
  label,
  error,
  suffix,
  containerStyle,
  inputStyle,
  helperText,
  onFocus,
  onBlur,
  keyboardType,
  ...props
}: InputProps) {
  const { colors, spacing, borderRadius, typography } = useTheme();
  const [isFocused, setIsFocused] = useState(false);
  const inputRef = useRef<TextInput>(null);

  const handleFocus = (e: any) => {
    setIsFocused(true);
    onFocus?.(e);
  };

  const handleBlur = (e: any) => {
    setIsFocused(false);
    onBlur?.(e);
  };

  // Web: never use type=number (blocks sibling field clicks)
  const isNumericPad =
    keyboardType === "numeric" ||
    keyboardType === "number-pad" ||
    keyboardType === "decimal-pad" ||
    keyboardType === "phone-pad";
  const resolvedKeyboard =
    Platform.OS === "web" && isNumericPad ? "default" : keyboardType;

  return (
    <View
      style={[styles.container, { marginBottom: spacing.md }, containerStyle]}
    >
      {label ? (
        <Text
          style={[
            styles.label,
            {
              color: colors.text,
              fontSize: typography.sizes.sm,
              fontWeight: typography.weights.semibold,
              marginBottom: spacing.xs,
            },
          ]}
        >
          {label}
        </Text>
      ) : null}

      <Pressable
        onPress={() => inputRef.current?.focus()}
        style={[
          styles.inputWrapper,
          {
            backgroundColor: colors.card,
            borderColor: error
              ? colors.danger
              : isFocused
                ? colors.primary
                : colors.border,
            borderRadius: borderRadius.md,
            paddingHorizontal: spacing.md,
          },
          props.multiline && {
            minHeight: 80,
            alignItems: "flex-start",
            paddingVertical: spacing.sm,
          },
        ]}
      >
        <TextInput
          ref={inputRef}
          editable={props.editable !== false}
          placeholderTextColor={colors.textMuted}
          keyboardType={resolvedKeyboard}
          {...(Platform.OS === "web" && isNumericPad
            ? ({
                inputMode:
                  keyboardType === "phone-pad" ? "tel" : "decimal",
                type: "text",
              } as any)
            : {})}
          style={[
            styles.input,
            {
              color: colors.text,
              fontSize: typography.sizes.base,
            },
            props.multiline && {
              minHeight: 60,
              textAlignVertical: "top",
            },
            Platform.OS === "web" &&
              ({
                outlineStyle: "none",
                outlineWidth: 0,
                flex: 1,
                minWidth: 0,
                minHeight: 44,
                cursor: "text",
              } as any),
            inputStyle,
          ]}
          onFocus={handleFocus}
          onBlur={handleBlur}
          {...props}
        />
        {suffix ? (
          <Text
            pointerEvents="none"
            numberOfLines={1}
            style={[
              styles.suffix,
              {
                color: colors.textSecondary,
                fontSize: typography.sizes.sm,
                fontWeight: typography.weights.medium,
                marginLeft: spacing.xs,
                flexShrink: 0,
              },
            ]}
          >
            {suffix}
          </Text>
        ) : null}
      </Pressable>

      {error ? (
        <Text
          style={[
            styles.errorText,
            {
              color: colors.danger,
              fontSize: typography.sizes.xs,
              marginTop: spacing.xs,
            },
          ]}
        >
          {error}
        </Text>
      ) : helperText ? (
        <Text
          style={[
            styles.helperText,
            {
              color: colors.textMuted,
              fontSize: typography.sizes.xs,
              marginTop: spacing.xs,
            },
          ]}
        >
          {helperText}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
  },
  label: {},
  inputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1.5,
    borderStyle: "solid",
    minHeight: 48,
  },
  input: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 10,
    borderWidth: 0,
    backgroundColor: "transparent",
  },
  suffix: {
    flexShrink: 0,
  },
  errorText: {
    fontWeight: "500",
  },
  helperText: {},
});
