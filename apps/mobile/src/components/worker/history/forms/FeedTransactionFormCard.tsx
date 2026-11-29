import React from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Input, Button } from "../../../ui";

export interface FeedTransactionFormCardProps {
  visible?: boolean;
  transType: "in" | "out";
  setTransType: (type: "in" | "out") => void;
  partyName: string;
  setPartyName: (val: string) => void;
  bagCount: string;
  setBagCount: (val: string) => void;
  transRemarks: string;
  setTransRemarks: (val: string) => void;
  submitting: boolean;
  onSave: () => void;
  onCancel?: () => void;
  tx: (en: string, ur: string) => string;
  colors: any;
  borderRadius?: any;
  typography?: any;
  mode?: string;
}

export default function FeedTransactionFormCard({
  visible = true,
  transType,
  setTransType,
  partyName,
  setPartyName,
  bagCount,
  setBagCount,
  transRemarks,
  setTransRemarks,
  submitting,
  onSave,
  tx,
  colors,
  borderRadius,
  typography,
}: FeedTransactionFormCardProps) {
  if (!visible) return null;

  return (
    <View
      style={[
        styles.addCardBox,
        {
          backgroundColor: colors.card,
          borderColor: colors.primary,
          borderRadius: borderRadius?.md ?? 8,
        },
      ]}
    >
      <View style={{ flexDirection: "row", alignItems: "center", marginBottom: 8 }}>
        <Ionicons
          name="add-circle"
          size={18}
          color={colors.primary}
          style={{ marginRight: 6 }}
        />
        <Text
          style={{
            fontSize: typography?.sizes?.base ?? 14,
            fontWeight: typography?.weights?.bold ?? "700",
            color: colors.primary,
          }}
        >
          {tx("Record New Feed Entry", "Nayi Feed Entry Darj Karein")}
        </Text>
      </View>

      {/* In vs Out Toggle */}
      <View style={styles.transTypeRow}>
        <TouchableOpacity
          onPress={() => setTransType("in")}
          style={[
            styles.typeToggleBtn,
            {
              backgroundColor:
                transType === "in" ? colors.primary : colors.surface,
              borderColor:
                transType === "in" ? colors.primary : colors.border,
            },
          ]}
        >
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Ionicons
              name="arrow-down-circle-outline"
              size={16}
              color={transType === "in" ? "#fff" : colors.text}
              style={{ marginRight: 4 }}
            />
            <Text
              style={{
                color: transType === "in" ? "#fff" : colors.text,
                fontWeight: "700",
                fontSize: 12,
              }}
            >
              {tx("+ Stock IN", "+ Feed Aayi")}
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setTransType("out")}
          style={[
            styles.typeToggleBtn,
            {
              backgroundColor:
                transType === "out" ? colors.danger : colors.surface,
              borderColor:
                transType === "out" ? colors.danger : colors.border,
            },
          ]}
        >
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Ionicons
              name="arrow-up-circle-outline"
              size={16}
              color={transType === "out" ? "#fff" : colors.text}
              style={{ marginRight: 4 }}
            />
            <Text
              style={{
                color: transType === "out" ? "#fff" : colors.text,
                fontWeight: "700",
                fontSize: 12,
              }}
            >
              {tx("- Stock OUT", "- Feed Baahir Bheji")}
            </Text>
          </View>
        </TouchableOpacity>
      </View>

      <Input
        label={
          transType === "in"
            ? tx("Feed Mill / Supplier", "Feed Mill / Party")
            : tx("Recipient / Destination Shed", "Recipient Party / Shed")
        }
        placeholder={
          transType === "in"
            ? tx("e.g. Star Feed Grower", "e.g. Star Feed Grower")
            : tx("e.g. Dr. Ahsan / Kunjah Farm", "e.g. Dr. Ahsan / Kunjah Farm")
        }
        value={partyName}
        onChangeText={setPartyName}
      />

      <Input
        label={tx("Bags Count", "Borian")}
        placeholder="e.g. 100"
        value={bagCount}
        onChangeText={setBagCount}
        keyboardType="numeric"
        suffix={tx("Bags", "Borian")}
      />

      <Input
        label={
          transType === "in"
            ? tx("Vehicle Number / Note", "Gari Number / Bilty / Note")
            : tx("Transfer Remarks / Reason", "Wajah / Transfer Remarks")
        }
        placeholder={tx("e.g. Vehicle # GL-4821", "e.g. Gari # GL-4821")}
        value={transRemarks}
        onChangeText={setTransRemarks}
      />

      <View style={{ marginTop: 8 }}>
        <Button
          title={
            submitting
              ? tx("Saving...", "Mehfooz Ho Raha Hai...")
              : tx("Save To Ledger", "Ledger Mein Darj Karein")
          }
          onPress={onSave}
          loading={submitting}
          size="md"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  addCardBox: {
    borderWidth: 1.5,
    padding: 12,
    marginBottom: 14,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 3,
  },
  transTypeRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 8,
  },
  typeToggleBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: "center",
    borderRadius: 6,
    borderWidth: 1,
  },
});
