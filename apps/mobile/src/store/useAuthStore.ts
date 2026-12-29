import { create } from "zustand";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { UserRole } from "@broiler/shared";

const AUTH_USER_KEY = "@broiler_farm_auth_user";
const AUTH_TOKEN_KEY = "@broiler_farm_auth_token";
const AUTH_REFRESH_KEY = "@broiler_farm_auth_refresh";

export interface AuthUser {
  id: string;
  username: string;
  name: string;
  phone: string;
  role: UserRole;
  assignedShedId?: string | null;
  shed?: {
    id: string;
    name: string;
    shedNumber: number;
    currentBatchId?: string | null;
  } | null;
}

interface AuthState {
  user: AuthUser | null;
  token: string | null;
  refreshToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  /** Refresh token rejected: queued data kept, user must log in once. */
  sessionExpired: boolean;
  setSessionExpired: (v: boolean) => void;
  setAuth: (
    user: AuthUser,
    token: string,
    refreshToken: string,
  ) => Promise<void>;
  logout: () => Promise<void>;
  restoreSession: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  token: null,
  refreshToken: null,
  isAuthenticated: false,
  isLoading: true,
  sessionExpired: false,
  setSessionExpired: (v: boolean) => set({ sessionExpired: v }),

  setAuth: async (user: AuthUser, token: string, refreshToken: string) => {
    try {
      // User change without logout: previous user's offline cache
      // copy must not survive into this session.
      try {
        const prevRaw = await AsyncStorage.getItem(AUTH_USER_KEY);
        const prev = prevRaw ? JSON.parse(prevRaw) : null;
        if (prev && String(prev.id || prev._id) !== String(user.id)) {
          const { clearApiCache } = require("../api/client");
          await clearApiCache();
        }
      } catch {}

      await AsyncStorage.multiSet([
        [AUTH_USER_KEY, JSON.stringify(user)],
        [AUTH_TOKEN_KEY, token],
        [AUTH_REFRESH_KEY, refreshToken],
      ]);
      set({
        user,
        token,
        refreshToken,
        isAuthenticated: true,
        isLoading: false,
        sessionExpired: false,
      });
    } catch (err) {
      console.error("Failed to save auth session", err);
    }
  },

  logout: async () => {
    try {
      const refresh = useAuthStore.getState().refreshToken;
      const token = useAuthStore.getState().token;
      if (refresh && token) {
        const savedUrl = await AsyncStorage.getItem("@broiler_farm_api_url");
        const base = (savedUrl || "https://broiler-farm-backend-3g4r-seven.vercel.app").replace(/\/$/, "");
        await fetch(`${base}/api/auth/logout`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ refreshToken: refresh }),
        }).catch(() => {});
      }
    } catch {}
    try {
      await AsyncStorage.removeItem(AUTH_USER_KEY);
      await AsyncStorage.removeItem(AUTH_TOKEN_KEY);
      await AsyncStorage.removeItem(AUTH_REFRESH_KEY);
      await AsyncStorage.removeItem("@broiler_farm_last_route");
      // Server-deleted / previous-account data must not seed the
      // next login: drop every SWR cache payload on logout.
      const allKeys = await AsyncStorage.getAllKeys();
      const cacheKeys = allKeys.filter((k) => k.startsWith("@broiler_cache_swr_"));
      if (cacheKeys.length) await AsyncStorage.multiRemove(cacheKeys);
      try { const { clearApiCache } = require("../api/client"); await clearApiCache(); } catch {}
      try { const { OfflineStore } = require("../db/offlineStore"); await OfflineStore.clearSyncedCachePreservingPending(); } catch {}
      set({
        user: null,
        token: null,
        refreshToken: null,
        isAuthenticated: false,
        isLoading: false,
        sessionExpired: false,
      });
    } catch (err) {
      console.error("Logout error", err);
    }
  },

  restoreSession: async () => {
    const timer = setTimeout(() => {
      if (useAuthStore.getState().isLoading) {
        set({ isLoading: false });
      }
    }, 400);

    try {
      const storedUser = await AsyncStorage.getItem(AUTH_USER_KEY);
      const storedToken = await AsyncStorage.getItem(AUTH_TOKEN_KEY);
      const storedRefresh = await AsyncStorage.getItem(AUTH_REFRESH_KEY);

      clearTimeout(timer);
      if (storedUser && storedToken) {
        set({
          user: JSON.parse(storedUser),
          token: storedToken,
          refreshToken: storedRefresh,
          isAuthenticated: true,
          isLoading: false,
        });
      } else {
        set({ isLoading: false });
      }
    } catch {
      clearTimeout(timer);
      set({ isLoading: false });
    }
  },
}));
