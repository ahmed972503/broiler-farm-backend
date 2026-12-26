import React, { useState } from "react";
import { View, Text, TextInput } from "react-native";
import { useTheme } from "../../../theme";
import { modalStyles as styles } from "./modalStyles";

export function FormField({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType = "default",
  containerStyle,
  textColor,
  rightHeader,
  editable = true,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  keyboardType?: "default" | "number-pad" | "numeric" | "phone-pad";
  containerStyle?: any;
  textColor?: string;
  rightHeader?: React.ReactNode;
  editable?: boolean;
}) {
  const { colors } = useTheme();
  const [isFocused, setIsFocused] = useState(false);

  return (
    <View style={[{ marginBottom: 14 }, containerStyle]}>
      {rightHeader ? (
        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
          <Text style={[styles.fieldLabelText, { color: colors.text, marginBottom: 0 }]}>{label}</Text>
          {rightHeader}
        </View>
      ) : (
        <Text style={[styles.fieldLabelText, { color: colors.text }]}>{label}</Text>
      )}
      <View style={[styles.blackInputBox, { backgroundColor: colors.surface, borderColor: isFocused ? colors.primary : colors.border }, isFocused && styles.inputBoxFocused]}>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.textMuted}
          keyboardType={keyboardType}
          editable={editable}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          style={[styles.innerTextInput, { color: textColor || colors.text }]}
        />
      </View>
    </View>
  );
}
