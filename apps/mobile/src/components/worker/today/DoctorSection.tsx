import React from "react";
import { View, Text, TextInput, TouchableOpacity, ScrollView } from "react-native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useTheme, brandColors } from "../../../theme";
import { useTranslation } from "react-i18next";
import { sectionStyles as styles } from "./sectionStyles";
import { DoctorSectionProps, DoctorContactItem, MedicalGuideItem } from "./types";

export function DoctorSection({
  doctorsList,
  medicalList,
  searchQuery,
  onChangeSearchQuery,
  onOpenAddDoctor,
  onOpenAddMedicine,
  onCallDoctor,
  onOpenEditDoctor,
  onDeleteDoctor,
  onExportMedicalPDF,
  onOpenEditMedicine,
  onDeleteMedicine,
}: DoctorSectionProps) {
  const { colors, mode } = useTheme();
  const { i18n } = useTranslation();
  const isUrdu = i18n.language === "ur";
  const tx = (en: string, ur: string) => (isUrdu ? ur : en);

  const filteredMedicalList = medicalList.filter(
    (item) =>
      item.diseaseName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.medicineSolution.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.doctorName.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <View style={styles.portionWrapper}>
      {/* Top 2 Action Buttons */}
      <View style={styles.doctorActionBtnRow}>
        {/* Action 1: Add Doctor Information */}
        <TouchableOpacity
          onPress={onOpenAddDoctor}
          style={styles.doctorHeaderActionBtn}
        >
          <Ionicons name="person-add" size={17} color="#FFFFFF" style={{ marginRight: 6 }} />
          <Text style={styles.doctorHeaderActionBtnText}>
            {tx("Add Doctor Information", "Doctor Ki Maloomat")}
          </Text>
        </TouchableOpacity>

        {/* Action 2: Add Medicine About Chooza */}
        <TouchableOpacity
          onPress={onOpenAddMedicine}
          style={styles.medicineHeaderActionBtn}
        >
          <MaterialCommunityIcons name="pill" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
          <Text style={styles.medicineHeaderActionBtnText}>
            {tx("+ Add Medicine About Chooza", "+ Choozay Ki Dawaai")}
          </Text>
        </TouchableOpacity>
      </View>

      {/* 1. ON-CALL DOCTORS DIRECTORY CARDS */}
      <View style={[styles.doctorSectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={[styles.doctorSectionCardHeader, { borderBottomColor: colors.border }]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <MaterialCommunityIcons name="stethoscope" size={20} color="#7C3AED" />
            <Text style={[styles.doctorSectionCardTitle, { color: colors.text }]}>{tx("On-Call Veterinary Doctors", "Rabtay Ke Liye Doctors")}</Text>
            <View style={styles.recordBadgePurple}>
              <Text style={styles.recordBadgeTextPurple}>{doctorsList.length} {tx("Doctors", "Doctors")}</Text>
            </View>
          </View>
        </View>

        <View style={styles.doctorCardsGrid}>
          {doctorsList.map((doc: DoctorContactItem) => (
            <View key={doc.id} style={[styles.doctorSingleCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <Text style={[styles.docCardName, { color: colors.text }]}>{doc.name}</Text>
                  <Text style={[styles.docCardSpec, { color: colors.textSecondary }]}>{doc.specialization}</Text>
                  <Text style={[styles.docCardHours, { color: colors.textMuted }]}>⏰ {doc.availableHours}</Text>
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => onOpenEditDoctor(doc)}
                    style={[styles.editIconBtn, { backgroundColor: mode === "dark" ? colors.surface : "#EFF6FF", borderColor: colors.border }]}
                  >
                    <Ionicons name="create-outline" size={15} color="#2563EB" />
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => onDeleteDoctor(doc)}
                    style={[styles.deleteIconBtn, { backgroundColor: mode === "dark" ? "rgba(220, 38, 38, 0.15)" : "#FEF2F2", borderColor: mode === "dark" ? "#EF4444" : "#FECACA" }]}
                  >
                    <Ionicons name="trash-outline" size={15} color="#DC2626" />
                  </TouchableOpacity>
                </View>
              </View>

              <TouchableOpacity
                onPress={() => onCallDoctor(doc.phone, doc.name)}
                style={styles.docCallBtnBig}
              >
                <Ionicons name="call" size={14} color="#FFFFFF" style={{ marginRight: 6 }} />
                <Text style={[styles.docCallBtnBigText, { flexShrink: 1, textAlign: "center" }]} numberOfLines={2}>{tx(`Direct Call (${doc.phone})`, `Direct Call (${doc.phone})`)}</Text>
              </TouchableOpacity>
            </View>
          ))}
        </View>
      </View>

      {/* 2. CHOOZA DISEASE & MEDICINE GUIDE TABLE */}
      <View style={[styles.tableToolbar, { backgroundColor: colors.card, borderColor: colors.border, marginTop: 14 }]}>
        <View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Text style={[styles.tableTitle, { color: colors.text }]}>{tx("Chooza Disease & Treatment Guide", "Choozay Ki Bimari & Dawaai Guide")}</Text>
            <View style={styles.recordBadgePurple}>
              <Text style={styles.recordBadgeTextPurple}>{filteredMedicalList.length} {tx("Guides", "Tafseelat")}</Text>
            </View>
          </View>
        </View>

        <TouchableOpacity
          onPress={onExportMedicalPDF}
          style={styles.actionBtnPrimaryPurple}
        >
          <Ionicons name="print-outline" size={16} color="#FFFFFF" style={{ marginRight: 4 }} />
          <Text style={styles.actionBtnTextWhite}>{tx("Export Medical PDF", "Tibbi PDF Report")}</Text>
        </TouchableOpacity>
      </View>

      {/* Quick Search */}
      <View style={[styles.searchBarBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <Ionicons name="search" size={18} color={colors.textSecondary} style={{ marginRight: 8 }} />
        <TextInput
          value={searchQuery}
          onChangeText={onChangeSearchQuery}
          placeholder={tx("Search disease or medicine (e.g. CRD, Colistin, Heat)...", "Bimari ya dawaai talash karein (e.g. CRD, Saans, Colistin)...")}
          placeholderTextColor={colors.textMuted}
          style={[styles.innerTextInput, { color: colors.text }]}
        />
        {searchQuery ? (
          <TouchableOpacity onPress={() => onChangeSearchQuery("")}>
            <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
          </TouchableOpacity>
        ) : null}
      </View>

      {/* SPREADSHEET MEDICINE GUIDE TABLE */}
      <View style={[styles.tableContainer, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <ScrollView horizontal showsHorizontalScrollIndicator={true}>
          <View style={{ minWidth: 1040 }}>
            {/* Table Header */}
            <View style={styles.tableHeadPurple}>
              <Text style={[styles.thCell, { width: 45 }]}>#</Text>
              <Text style={[styles.thCell, { width: 190, textAlign: "left", paddingLeft: 8 }]}>{tx("DISEASE NAME", "BIMARI KA NAAM")}</Text>
              <Text style={[styles.thCell, { width: 230, textAlign: "left", paddingLeft: 8 }]}>{tx("PRESCRIBED MEDICINE", "TAJWEEZ KARDA DAWAAI")}</Text>
              <Text style={[styles.thCell, { width: 220, textAlign: "left", paddingLeft: 8 }]}>{tx("DOSAGE & USAGE", "TAREEQA-E-ISTEMAAL")}</Text>
              <Text style={[styles.thCell, { width: 170, textAlign: "left", paddingLeft: 8 }]}>{tx("CONSULTANT DOCTOR", "DOCTOR KA NAAM")}</Text>
              <Text style={[styles.thCell, { width: 110 }]}>{tx("CONTACT", "RABTA")}</Text>
              <Text style={[styles.thCell, { width: 75 }]}>{tx("ACT", "ACT")}</Text>
            </View>

            {/* Table Rows */}
            {filteredMedicalList.map((row: MedicalGuideItem, index: number) => (
              <View
                key={row.id}
                style={[
                  styles.tableRow,
                  { backgroundColor: index % 2 === 0 ? colors.card : colors.surface, borderBottomColor: colors.border },
                ]}
              >
                <Text style={[styles.tdCell, { width: 45, color: colors.textMuted, fontWeight: "600" }]}>
                  {index + 1}
                </Text>
                <View style={{ width: 190, paddingLeft: 8 }}>
                  <Text style={{ fontSize: 12, fontWeight: "800", color: colors.text }}>
                    {row.diseaseName}
                  </Text>
                </View>
                <View style={{ width: 230, paddingLeft: 8 }}>
                  <Text style={{ fontSize: 12, fontWeight: "700", color: mode === "dark" ? "#C4B5FD" : "#7C3AED" }}>
                    {row.medicineSolution}
                  </Text>
                  {row.cost ? (
                    <Text style={{ fontSize: 10, fontWeight: "800", color: brandColors.primary, marginTop: 2 }}>
                      {tx("Cost:", "Kharcha:")} Rs. {row.cost.toLocaleString()}
                    </Text>
                  ) : null}
                </View>
                <View style={{ width: 220, paddingLeft: 8 }}>
                  <Text style={{ fontSize: 11, color: colors.textSecondary }}>
                    {row.instructions}
                  </Text>
                </View>
                <View style={{ width: 170, paddingLeft: 8 }}>
                  <Text style={{ fontSize: 12, fontWeight: "600", color: colors.text }}>
                    {row.doctorName}
                  </Text>
                  <Text style={{ fontSize: 10, color: colors.textMuted }}>
                    {row.doctorPhone}
                  </Text>
                </View>
                <View style={{ width: 110, alignItems: "center" }}>
                  <TouchableOpacity
                    onPress={() => onCallDoctor(row.doctorPhone, row.doctorName)}
                    style={styles.tableCallBtn}
                  >
                    <Ionicons name="call" size={12} color="#FFFFFF" style={{ marginRight: 4 }} />
                    <Text style={styles.tableCallBtnText}>{tx("Call", "Call")}</Text>
                  </TouchableOpacity>
                </View>
                <View style={{ width: 75, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => onOpenEditMedicine(row)}
                    style={[styles.editIconBtn, { backgroundColor: mode === "dark" ? colors.surface : "#EFF6FF", borderColor: colors.border }]}
                  >
                    <Ionicons name="create-outline" size={15} color="#2563EB" />
                  </TouchableOpacity>
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => onDeleteMedicine(row)}
                    style={[styles.deleteIconBtn, { backgroundColor: mode === "dark" ? "rgba(220, 38, 38, 0.15)" : "#FEF2F2", borderColor: mode === "dark" ? "#EF4444" : "#FECACA" }]}
                  >
                    <Ionicons name="trash-outline" size={15} color="#DC2626" />
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        </ScrollView>
      </View>
    </View>
  );
}
