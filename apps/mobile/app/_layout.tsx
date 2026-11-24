import React, { useEffect } from "react";
import { View, ActivityIndicator, StyleSheet, Platform } from "react-native";
import { Stack, useRouter, useSegments } from "expo-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useAuthStore } from "../src/store/useAuthStore";
import { useTheme } from "../src/theme";
import { GlobalToastContainer } from "../src/components/ui";
import { useNotifications } from "../src/hooks/useNotifications";
import "../src/i18n"; // Initialize i18n

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function RootNavigation() {
  useNotifications();
  const { user, isAuthenticated, isLoading, restoreSession } = useAuthStore();
  const segments = useSegments();
  const router = useRouter();
  const { colors, mode } = useTheme();

  useEffect(() => {
    restoreSession();
  }, []);

  useEffect(() => {
    if (Platform.OS === "web" && typeof document !== "undefined") {
      const styleId = "rnw-global-input-reset";
      if (!document.getElementById(styleId)) {
        const style = document.createElement("style");
        style.id = styleId;
        style.textContent = `
          /* Full viewport height & accurate mobile responsiveness */
          html, body {
            height: 100% !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            overflow: hidden !important;
            -webkit-text-size-adjust: 100% !important;
          }
          #root {
            height: 100% !important;
            min-height: 100% !important;
            width: 100% !important;
            display: flex !important;
            flex-direction: column !important;
            flex: 1 1 auto !important;
            overflow: hidden !important;
          }
          /* Eradicate default browser white outline/borders on inputs across all pages */
          input {
            outline: none !important;
            border-width: 0 !important;
            border-style: none !important;
            background-color: transparent !important;
            box-shadow: none !important;
            -webkit-appearance: none !important;
          }
          input:focus {
            outline: none !important;
            border-width: 0 !important;
            border-style: none !important;
            box-shadow: none !important;
          }
          textarea {
            outline: none !important;
            box-shadow: none !important;
          }
          textarea:focus {
            outline: none !important;
            box-shadow: none !important;
          }
          select {
            outline: none !important;
          }
          /* Custom sleek scrollbars */
          ::-webkit-scrollbar {
            width: 8px;
            height: 8px;
          }
          ::-webkit-scrollbar-track {
            background: transparent;
          }
          ::-webkit-scrollbar-thumb {
            background: rgba(100, 116, 139, 0.35);
            border-radius: 4px;
          }
          ::-webkit-scrollbar-thumb:hover {
            background: rgba(100, 116, 139, 0.6);
          }
        `;
        document.head.appendChild(style);
      }
    }
  }, []);

  useEffect(() => {
    if (Platform.OS === "web" && typeof document !== "undefined") {
      document.body.style.backgroundColor = colors.background;
      document.documentElement.style.backgroundColor = colors.background;
    }
  }, [colors.background]);

  useEffect(() => {
    if (isLoading) return;

    const firstSegment = (segments[0] as string) || "";
    const inAuthGroup = firstSegment === "(auth)" || firstSegment === "login";
    const inAdminGroup = firstSegment === "(admin)";
    const inWorkerGroup = firstSegment === "(worker)";

    if (!isAuthenticated) {
      if (!inAuthGroup) {
        router.replace("/login");
      }
    } else {
      if (inAuthGroup || firstSegment === "" || firstSegment === "index") {
        if (user?.role === "admin") {
          router.replace("/(admin)/dashboard");
        } else {
          router.replace("/(worker)/today");
        }
      } else if (user?.role === "worker" && inAdminGroup) {
        // Enforce frontend route guard: worker cannot view admin routes
        router.replace("/(worker)/today");
      }
    }
  }, [isAuthenticated, isLoading, user, segments]);

  if (isLoading) {
    return (
      <View
        style={[
          styles.loadingContainer,
          { backgroundColor: colors.background },
        ]}
      >
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <>
      <StatusBar style={mode === "dark" ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { flex: 1, backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(worker)" options={{ headerShown: false }} />
        <Stack.Screen name="(admin)" options={{ headerShown: false }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider style={{ flex: 1 }}>
      <QueryClientProvider client={queryClient}>
        <RootNavigation />
        <GlobalToastContainer />
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
});
