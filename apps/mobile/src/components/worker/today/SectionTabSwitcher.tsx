import React from "react";
import { View, Text, TouchableOpacity } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { useTheme, brandColors } from "../../../theme";
import { useTranslation } from "react-i18next";
import { sectionStyles as styles } from "./sectionStyles";
import { SectionTabSwitcherProps } from "./types";

export function SectionTabSwitcher({
  activeTab,
  onSelectTab,
}: SectionTabSwitcherProps) {
  const { colors } = useTheme();
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  return (
    <View style={styles.sectionTabBtnGroup}>
      {/* Button 1: Feed Calculation */}
      <TouchableOpacity
        onPress={() => onSelectTab("feed")}
        style={[
          styles.sectionTabBtn,
          { backgroundColor: colors.card, borderColor: colors.border },
          activeTab === "feed" ? styles.sectionTabBtnActiveFeed : styles.sectionTabBtnInactive,
        ]}
      >
        <MaterialCommunityIcons
          name="barley"
          size={18}
          color={activeTab === "feed" ? "#FFFFFF" : brandColors.primary}
          style={{ marginRight: 6 }}
        />
        <Text
          style={[
            styles.sectionTabBtnText,
            { color: activeTab === "feed" ? "#FFFFFF" : colors.text },
            activeTab === "feed" && styles.sectionTabBtnTextActive,
          ]}
        >
          {tx("Feed Calculation", "Feed Hisab")}
        </Text>
      </TouchableOpacity>

      {/* Button 2: Chooza Calculation */}
      <TouchableOpacity
        onPress={() => onSelectTab("chooza")}
        style={[
          styles.sectionTabBtn,
          { backgroundColor: colors.card, borderColor: colors.border },
          activeTab === "chooza" ? styles.sectionTabBtnActiveChooza : styles.sectionTabBtnInactive,
        ]}
      >
        <MaterialCommunityIcons
          name="bird"
          size={18}
          color={activeTab === "chooza" ? "#FFFFFF" : "#2563EB"}
          style={{ marginRight: 6 }}
        />
        <Text
          style={[
            styles.sectionTabBtnText,
            { color: activeTab === "chooza" ? "#FFFFFF" : colors.text },
            activeTab === "chooza" && styles.sectionTabBtnTextActive,
          ]}
        >
          {tx("Chooza Calculation", "Chooza Hisab")}
        </Text>
      </TouchableOpacity>

      {/* Button 3: Doctor & Medicine */}
      <TouchableOpacity
        onPress={() => onSelectTab("doctor")}
        style={[
          styles.sectionTabBtn,
          { backgroundColor: colors.card, borderColor: colors.border },
          activeTab === "doctor" ? styles.sectionTabBtnActiveDoctor : styles.sectionTabBtnInactive,
        ]}
      >
        <MaterialCommunityIcons
          name="stethoscope"
          size={18}
          color={activeTab === "doctor" ? "#FFFFFF" : "#7C3AED"}
          style={{ marginRight: 6 }}
        />
        <Text
          style={[
            styles.sectionTabBtnText,
            { color: activeTab === "doctor" ? "#FFFFFF" : colors.text },
            activeTab === "doctor" && styles.sectionTabBtnTextActive,
          ]}
        >
          {tx("Doctor & Tibbi Guide", "Doctor & Tibbi Guide")}
        </Text>
      </TouchableOpacity>
    </View>
  );
}
