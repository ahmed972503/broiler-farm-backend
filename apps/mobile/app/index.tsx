import React, { useEffect, useState } from "react";
import { Redirect } from "expo-router";
import { useAuthStore } from "../src/store/useAuthStore";
import { View, ActivityIndicator, Platform } from "react-native";
import { useTheme } from "../src/theme";
import AsyncStorage from "@react-native-async-storage/async-storage";

export default function Index() {
  const { user, isAuthenticated, isLoading } = useAuthStore();
  const { colors } = useTheme();
  const [targetRoute, setTargetRoute] = useState<string | null>(null);
  const [checkingRoute, setCheckingRoute] = useState(true);

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) {
      setTargetRoute("/login");
      setCheckingRoute(false);
      return;
    }

    if (Platform.OS === "web" && typeof window !== "undefined") {
      const webPath = window.location.pathname;
      if (webPath && webPath !== "/" && webPath !== "/index") {
        setTargetRoute(webPath);
        setCheckingRoute(false);
        return;
      }
    }

    AsyncStorage.getItem("@broiler_farm_last_route")
      .then((saved) => {
        if (saved && saved !== "/" && saved !== "/login") {
          // Verify saved route matches role permissions
          if (user?.role === "worker" && saved.startsWith("/(admin)")) {
            setTargetRoute("/(worker)/today");
          } else if (user?.role === "admin" && saved.startsWith("/(worker)")) {
            setTargetRoute("/(admin)/dashboard");
          } else {
            setTargetRoute(saved);
          }
        } else {
          setTargetRoute(user?.role === "admin" ? "/(admin)/dashboard" : "/(worker)/today");
        }
      })
      .catch(() => {
        setTargetRoute(user?.role === "admin" ? "/(admin)/dashboard" : "/(worker)/today");
      })
      .finally(() => {
        setCheckingRoute(false);
      });
  }, [isLoading, isAuthenticated, user]);

  if (isLoading || checkingRoute) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: colors.background,
        }}
      >
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <Redirect
      href={
        (targetRoute ||
          (user?.role === "admin" ? "/(admin)/dashboard" : "/(worker)/today")) as any
      }
    />
  );
}
