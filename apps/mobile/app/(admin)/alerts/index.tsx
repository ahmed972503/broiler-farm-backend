// TEMPORARILY COMMENTED OUT 2026-12-27 (owner: "alerts walay page
// ko hi comment out kar do").
//
// The Alerts page is disabled for now: the admin nav item in
// (admin)/_layout.tsx is commented out, the dashboard Active Farm
// Alerts section is commented out, and this route redirects to the
// Dashboard so a direct /alerts URL does not show the page.
// Backend alerts API, alert generation, all data and notifications
// are untouched.
//
// RESTORE (one step): delete this redirect component + header, then
// uncomment the original page code below (strip the leading "// "
// from every line). The same original is also in git history at
// commit 4931141. Then uncomment the nav item in (admin)/_layout.tsx
// and the dashboard alerts section in (admin)/dashboard.tsx.
import React from "react";
import { Redirect } from "expo-router";

export default function AlertsCenterScreen() {
  return <Redirect href={"/(admin)/dashboard" as any} />;
}

// ------------------------------------------------------------------
// Original Alerts page (as of 4931141), commented out 2026-12-27.
// Do not edit while commented; restore first, then change.
// ------------------------------------------------------------------
// import React, { useState, useEffect } from "react";
// import {
//   View,
//   Text,
//   ScrollView,
//   RefreshControl,
//   StyleSheet,
//   Alert as NativeAlert,
// } from "react-native";
// import { useTheme } from "../../../src/theme";
// import { Card, Badge, Button, showToast, LoadingScreen } from "../../../src/components/ui";
// import { apiFetch, getCachedApiData } from "../../../src/api/client";
// import { Ionicons } from "@expo/vector-icons";
// import { useTranslation } from "react-i18next";
// import { showDialog } from "../../../src/components/ui/AppDialog";
//
// export default function AlertsCenterScreen() {
//   const { colors, typography, spacing } = useTheme();
//   const { t, i18n } = useTranslation();
//   const isUrdu = i18n.language === "ur";
//   const tx = (en: string, ur: string) => (isUrdu ? ur : en);
//
//   const cachedAlerts = getCachedApiData("/api/alerts");
//   const [alerts, setAlerts] = useState<any[]>(cachedAlerts || []);
//   const [loading, setLoading] = useState(!cachedAlerts);
//   const [refreshing, setRefreshing] = useState(false);
//   const [sweeping, setSweeping] = useState(false);
//
//   const loadAlerts = async () => {
//     try {
//       const res = await apiFetch("/api/alerts");
//       if (res.success && res.data) {
//         setAlerts(res.data);
//       }
//     } catch (err) {
//       console.warn(err);
//     } finally {
//       setLoading(false);
//       setRefreshing(false);
//     }
//   };
//
//   useEffect(() => {
//     loadAlerts();
//   }, []);
//
//   const handleSweep = async () => {
//     setSweeping(true);
//     try {
//       const res = await apiFetch("/api/alerts/sweep", { method: "POST" });
//       if (res.success) {
//         const count = (res as any).count || res.data?.length || 0;
//         showToast({
//           type: "info",
//           title: "Audit Complete",
//           message: `Alert audit sweep evaluated farm data. ${count} active alerts.`,
//         });
//         showDialog(
//           "Audit Complete",
//           `Alert audit sweep evaluated farm data. ${count} active alerts.`,
//         );
//         loadAlerts();
//       }
//     } catch (err: any) {
//       showToast({
//         type: "error",
//         title: "Error",
//         message: err.message,
//       });
//       showDialog("Error", err.message);
//     } finally {
//       setSweeping(false);
//     }
//   };
//
//   const handleResolve = async (alertId: string) => {
//     try {
//       const res = await apiFetch(`/api/alerts/${alertId}/resolve`, {
//         method: "POST",
//       });
//       if (res.success) {
//         showToast({
//           type: "success",
//           title: "Alert Resolved",
//           message: "Alert marked as resolved.",
//         });
//         loadAlerts();
//       }
//     } catch (err: any) {
//       showToast({
//         type: "error",
//         title: "Error",
//         message: err.message,
//       });
//       showDialog("Error", err.message);
//     }
//   };
//
//   if (loading && alerts.length === 0) {
//     return (
//       <LoadingScreen
//         message={tx("Loading Farm Alerts...", "Farm Alerts Load Ho Rahay Hain...")}
//         subMessage={tx("Checking mortality spikes and feed shortages", "Amwaat aur khorak ki checking...")}
//       />
//     );
//   }
//
//   return (
//     <ScrollView
//       contentContainerStyle={[
//         styles.container,
//         {
//           padding: spacing.base,
//           maxWidth: 1000,
//           alignSelf: "center",
//           width: "100%",
//         },
//       ]}
//       refreshControl={
//         <RefreshControl
//           refreshing={refreshing}
//           onRefresh={() => {
//             setRefreshing(true);
//             loadAlerts();
//           }}
//           colors={[colors.primary]}
//         />
//       }
//     >
//       <View style={styles.headerRow}>
//         <View style={{ flex: 1, minWidth: 220 }}>
//           <Text
//             style={{
//               color: colors.text,
//               fontSize: typography.sizes.xl,
//               fontWeight: typography.weights.heavy,
//             }}
//           >
//             {tx("Alerts Engine", "Khabardari Center")}
//           </Text>
//
//         </View>
//
//         <Button
//           title={sweeping ? tx("Auditing...", "Audit Jari Hai...") : tx("Run Audit Sweep", "Audit Sweep Chalayein")}
//           variant="secondary"
//           size="sm"
//           onPress={handleSweep}
//           loading={sweeping}
//         />
//       </View>
//
//       {alerts.length === 0 ? (
//         <Card style={{ padding: 24, alignItems: "center", marginTop: 12 }}>
//           <Ionicons
//             name="checkmark-circle-outline"
//             size={36}
//             color={colors.success}
//             style={{ marginBottom: 8 }}
//           />
//           <Text style={{ color: colors.text, fontWeight: "700", fontSize: 16 }}>
//             {tx("All Farm Systems Normal", "Farm Ke Tamam Systems Normal Hain")}
//           </Text>
//           <Text
//             style={{
//               color: colors.textMuted,
//               fontSize: 13,
//               marginTop: 4,
//               textAlign: "center",
//             }}
//           >
//             {tx(
//               "No pending anomalies, disease spikes, or feed stock shortages detected.",
//               "Koi ghair-mamooli mortality ya stock ki kami nahi payi gayi."
//             )}
//           </Text>
//         </Card>
//       ) : (
//         alerts.map((al) => (
//           <Card
//             key={al._id}
//             elevated
//             style={{
//               borderColor:
//                 al.severity === "critical" ? colors.danger : colors.warning,
//               marginVertical: 6,
//             }}
//           >
//             <View
//               style={{
//                 flexDirection: "row",
//                 justifyContent: "space-between",
//                 alignItems: "center",
//                 flexWrap: "wrap",
//                 gap: 8,
//               }}
//             >
//               <View style={{ flex: 1, minWidth: 200, paddingRight: 8 }}>
//                 <Text
//                   style={{
//                     color:
//                       al.severity === "critical"
//                         ? colors.danger
//                         : colors.warning,
//                     fontWeight: "700",
//                     fontSize: 15,
//                   }}
//                 >
//                   {al.title}
//                 </Text>
//                 <Text
//                   style={{ color: colors.text, fontSize: 13, marginTop: 4 }}
//                 >
//                   {al.message}
//                 </Text>
//                 <Text
//                   style={{
//                     color: colors.textMuted,
//                     fontSize: 11,
//                     marginTop: 4,
//                   }}
//                 >
//                   {new Date(al.createdAt).toLocaleString()}
//                 </Text>
//               </View>
//
//               <View style={{ alignItems: "flex-end", flexWrap: "wrap", gap: 6 }}>
//                 <Badge
//                   label={al.isResolved ? "RESOLVED" : al.severity.toUpperCase()}
//                   variant={
//                     al.isResolved
//                       ? "success"
//                       : al.severity === "critical"
//                         ? "danger"
//                         : "warning"
//                   }
//                 />
//                 {!al.isResolved ? (
//                   <Button
//                     title="Mark Resolved"
//                     variant="outline"
//                     size="sm"
//                     onPress={() => handleResolve(al._id)}
//                     style={{ marginTop: 6 }}
//                   />
//                 ) : null}
//               </View>
//             </View>
//           </Card>
//         ))
//       )}
//     </ScrollView>
//   );
// }
//
// const styles = StyleSheet.create({
//   container: {
//     paddingBottom: 40,
//   },
//   headerRow: {
//     flexDirection: "row",
//     justifyContent: "space-between",
//     alignItems: "center",
//     flexWrap: "wrap",
//     gap: 10,
//     marginBottom: 12,
//   },
// });
