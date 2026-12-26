import React, { useEffect } from "react";
import { View, ActivityIndicator, StyleSheet, Platform, AppState } from "react-native";
import { Stack, useRouter, useSegments, usePathname } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useAuthStore } from "../src/store/useAuthStore";
import { useSyncStore } from "../src/store/useSyncStore";
import { API_BASE_URL } from "../src/api/client";
import { useTheme } from "../src/theme";
import { GlobalToastContainer, GlobalDialogContainer } from "../src/components/ui";
import { useNotifications } from "../src/hooks/useNotifications";
import "../src/i18n"; // Initialize i18n

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 1000 * 60 * 2, // 2 minutes client cache
      gcTime: 1000 * 60 * 30, // 30 minutes memory persistence
      refetchOnMount: false, // Instant 0ms render when switching tabs
      refetchOnReconnect: true,
    },
  },
});

function RootNavigation() {
  useNotifications();
  const { user, token, isAuthenticated, isLoading, restoreSession } = useAuthStore();
  const segments = useSegments();
  const router = useRouter();
  const { colors, mode, hydrateTheme } = useTheme();

  useEffect(() => {
    restoreSession();
    hydrateTheme();
  }, []);

  // Offline queue: hydrate the real pending count and drain it on
  // mount/login, when the app returns to foreground, and when the
  // browser reports connectivity back. Previously nothing synced
  // after a restart, so stranded entries sat behind a green banner.
  useEffect(() => {
    useSyncStore.getState().refreshPendingCount().catch(() => {});
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !token || !user?.id) return;
    const drain = () => {
      useSyncStore
        .getState()
        .syncWithServer(API_BASE_URL, token, user.id)
        .catch(() => {});
    };
    drain();
    const appStateSub = AppState.addEventListener("change", (state) => {
      if (state === "active") drain();
    });
    let onlineHandler: (() => void) | null = null;
    if (Platform.OS === "web" && typeof window !== "undefined") {
      onlineHandler = () => drain();
      window.addEventListener("online", onlineHandler);
    }
    return () => {
      appStateSub.remove();
      if (onlineHandler && typeof window !== "undefined") {
        window.removeEventListener("online", onlineHandler);
      }
    };
  }, [isAuthenticated, token, user?.id]);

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

  const pathname = usePathname();

  // Track and persist current route so refresh or reopen returns to the exact same page
  useEffect(() => {
    if (
      isAuthenticated &&
      pathname &&
      pathname !== "/" &&
      pathname !== "/login" &&
      pathname !== "/index"
    ) {
      AsyncStorage.setItem("@broiler_farm_last_route", pathname).catch(() => {});
    }
  }, [pathname, isAuthenticated]);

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
      if (inAuthGroup) {
        // Fresh login: always route directly based on user's role
        const target = user?.role === "admin" ? "/(admin)/dashboard" : "/(worker)/today";
        AsyncStorage.setItem("@broiler_farm_last_route", target).catch(() => {});
        router.replace(target as any);
      } else if (firstSegment === "" || firstSegment === "index") {
        if (Platform.OS === "web" && typeof window !== "undefined") {
          const webPath = window.location.pathname;
          if (webPath && webPath !== "/" && webPath !== "/index") {
            // User refreshed on a specific page, DO NOT redirect to home!
            return;
          }
        }
        AsyncStorage.getItem("@broiler_farm_last_route")
          .then((savedRoute) => {
            if (savedRoute && savedRoute !== "/login" && savedRoute !== "/") {
              // Ensure route matches user role permissions
              if (user?.role === "worker" && savedRoute.startsWith("/(admin)")) {
                router.replace("/(worker)/today");
              } else if (user?.role === "admin" && savedRoute.startsWith("/(worker)")) {
                router.replace("/(admin)/dashboard");
              } else {
                router.replace(savedRoute as any);
              }
            } else {
              router.replace(user?.role === "admin" ? "/(admin)/dashboard" : "/(worker)/today");
            }
          })
          .catch(() => {
            router.replace(user?.role === "admin" ? "/(admin)/dashboard" : "/(worker)/today");
          });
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
        <GlobalDialogContainer />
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
