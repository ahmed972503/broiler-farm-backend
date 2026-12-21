import { useAuthStore } from "../store/useAuthStore";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useState, useEffect, useCallback } from "react";

export const STORAGE_KEY_API_URL = "@broiler_farm_api_url";

// =========================================================================
// CLIENT-SIDE CACHE & STALE-WHILE-REVALIDATE (SWR) ENGINE
// =========================================================================

interface CacheEntry<T = any> {
  data: T;
  timestamp: number;
}

const memoryCache = new Map<string, CacheEntry>();
const cacheSubscribers = new Map<string, Set<(data: any) => void>>();
const CACHE_STORAGE_PREFIX = "@broiler_cache_swr_";
const DEFAULT_STALE_TIME_MS = 45 * 1000; // 45 seconds fresh time

function normalizePath(p: string): string {
  return p.startsWith("/") ? p : `/${p}`;
}

export function getCachedApiData<T = any>(path: string): T | null {
  const norm = normalizePath(path);
  const entry = memoryCache.get(norm);
  if (!entry) return null;
  return entry.data as T;
}

export function setCachedApiData(path: string, data: any) {
  const norm = normalizePath(path);
  memoryCache.set(norm, { data, timestamp: Date.now() });
  try {
    AsyncStorage.setItem(
      `${CACHE_STORAGE_PREFIX}${norm}`,
      JSON.stringify({ data, timestamp: Date.now() })
    ).catch(() => {});
  } catch {}

  const subs = cacheSubscribers.get(norm);
  if (subs) {
    subs.forEach((cb) => {
      try {
        cb(data);
      } catch (e) {
        console.warn("Error in cache subscriber:", e);
      }
    });
  }
}

export function invalidateApiCache(pattern?: string | RegExp) {
  if (!pattern) {
    memoryCache.clear();
    return;
  }
  for (const key of Array.from(memoryCache.keys())) {
    const shouldInvalidate =
      typeof pattern === "string" ? key.includes(pattern) : pattern.test(key);
    if (shouldInvalidate) {
      memoryCache.delete(key);
      try {
        AsyncStorage.removeItem(`${CACHE_STORAGE_PREFIX}${key}`).catch(() => {});
      } catch {}
    }
  }
}

export function subscribeToApiCache(
  path: string,
  callback: (data: any) => void
): () => void {
  const norm = normalizePath(path);
  if (!cacheSubscribers.has(norm)) {
    cacheSubscribers.set(norm, new Set());
  }
  cacheSubscribers.get(norm)!.add(callback);
  return () => {
    cacheSubscribers.get(norm)?.delete(callback);
  };
}

// Hydrate memory cache from storage on app launch for instantaneous renders
async function hydrateCacheFromStorage() {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const cacheKeys = keys.filter((k) => k.startsWith(CACHE_STORAGE_PREFIX));
    if (cacheKeys.length === 0) return;
    const pairs = await AsyncStorage.multiGet(cacheKeys);
    for (const [key, val] of pairs) {
      if (val) {
        try {
          const parsed = JSON.parse(val);
          const pathKey = key.replace(CACHE_STORAGE_PREFIX, "");
          if (parsed && parsed.data !== undefined) {
            memoryCache.set(pathKey, parsed);
          }
        } catch {}
      }
    }
  } catch {}
}
hydrateCacheFromStorage();

const CLOUD_API_URL =
  "https://broiler-farm-backend-3g4r-seven.vercel.app";

// Older builds defaulted to this deployment; migrate saved values to the live one.
const LEGACY_CLOUD_API_URL =
  "https://broiler-farm-backend-3g4r-aag-d348.vercel.app";

function isLocalApiUrl(url: string): boolean {
  const u = (url || "").toLowerCase();
  return (
    u.includes("localhost") ||
    u.includes("127.0.0.1") ||
    u.includes("0.0.0.0") ||
    u.includes("10.0.2.2")
  );
}

function getDefaultBaseUrl(): string {
  const fromEnv = (process.env.EXPO_PUBLIC_API_URL || "").replace(/\/$/, "");
  // Always prefer live cloud — never boot the farm app against machine-local API
  if (fromEnv && !isLocalApiUrl(fromEnv)) return fromEnv;
  return CLOUD_API_URL;
}

export let API_BASE_URL: string = getDefaultBaseUrl();

export function getApiBaseUrl(): string {
  return API_BASE_URL;
}

export async function initApiBaseUrl(): Promise<string> {
  try {
    const saved = await AsyncStorage.getItem(STORAGE_KEY_API_URL);
    if (saved && saved.trim()) {
      const sanitized = saved.trim().replace(/\/$/, "");
      if (isLocalApiUrl(sanitized)) {
        await AsyncStorage.removeItem(STORAGE_KEY_API_URL);
        API_BASE_URL = getDefaultBaseUrl();
      } else if (sanitized === LEGACY_CLOUD_API_URL) {
        API_BASE_URL = CLOUD_API_URL;
        await AsyncStorage.setItem(STORAGE_KEY_API_URL, CLOUD_API_URL);
      } else {
        API_BASE_URL = sanitized;
      }
    } else {
      API_BASE_URL = getDefaultBaseUrl();
    }
  } catch {
    API_BASE_URL = getDefaultBaseUrl();
  }
  return API_BASE_URL;
}

// Initialize on module load
initApiBaseUrl();

export async function setApiBaseUrl(newUrl: string): Promise<string> {
  const sanitized = newUrl.trim().replace(/\/$/, "");
  try {
    if (isLocalApiUrl(sanitized)) {
      await AsyncStorage.removeItem(STORAGE_KEY_API_URL);
      API_BASE_URL = getDefaultBaseUrl();
    } else {
      API_BASE_URL = sanitized;
      await AsyncStorage.setItem(STORAGE_KEY_API_URL, sanitized);
    }
  } catch (err) {
    console.error("Failed to save custom API URL:", err);
    API_BASE_URL = sanitized;
  }
  return API_BASE_URL;
}

export async function testServerConnection(urlToTest?: string): Promise<{
  success: boolean;
  message: string;
}> {
  const target = (urlToTest || getApiBaseUrl()).trim().replace(/\/$/, "");
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);

    let res: Response;
    try {
      res = await fetch(`${target}/health`, {
        method: "GET",
        signal: controller.signal,
      });
      if (!res.ok) {
        res = await fetch(`${target}/`, {
          method: "GET",
          signal: controller.signal,
        });
      }
    } catch (e: any) {
      res = await fetch(`${target}/`, {
        method: "GET",
        signal: controller.signal,
      });
    }
    clearTimeout(timer);

    const text = await res.text();
    if (text.includes("Protected by Vercel Authentication")) {
      return {
        success: false,
        message: "Vercel Authentication is ON! Please disable Deployment Protection in Vercel Settings.",
      };
    }

    if (res.ok) {
      return { success: true, message: `Connected successfully to ${target}` };
    }
    return {
      success: false,
      message: `Server returned HTTP status ${res.status} (${res.statusText})`,
    };
  } catch (err: any) {
    if (err.name === "AbortError") {
      return {
        success: false,
        message: `Connection timed out to ${target}. Check internet connection or server status.`,
      };
    }
    return {
      success: false,
      message:
        err.message ||
        `Failed to reach server at ${target}. Check if backend is running.`,
    };
  }
}

export interface ApiFetchOptions extends RequestInit {
  forceRefresh?: boolean;
  skipCache?: boolean;
}

async function executeNetworkFetch<T = any>(
  path: string,
  options: RequestInit,
  headers: Record<string, string>,
): Promise<{ success: boolean; data?: T; error?: string }> {
  const baseUrl = getApiBaseUrl();
  const url = `${baseUrl}${path.startsWith("/") ? path : `/${path}`}`;

  const res = await fetch(url, { ...options, headers });

  // Handle token expiration / 401
  if (
    res.status === 401 &&
    !path.includes("/auth/login") &&
    !path.includes("/auth/refresh")
  ) {
    const refreshToken = useAuthStore.getState().refreshToken;
    if (refreshToken) {
      try {
        const refreshRes = await fetch(`${baseUrl}/api/auth/refresh`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ refreshToken }),
        });
        const refreshData = await refreshRes.json();
        if (refreshData.success && refreshData.data?.accessToken) {
          // Server rotates the refresh token on every refresh: persist
          // the new one, otherwise the stored token is already invalid
          // and the next 401 (e.g. offline sync) cannot recover.
          const auth = useAuthStore.getState();
          if (auth.user) {
            await auth.setAuth(
              auth.user,
              refreshData.data.accessToken,
              refreshData.data.refreshToken || refreshToken,
            );
          }
          headers.Authorization = `Bearer ${refreshData.data.accessToken}`;
          // Retry original request with fresh token
          const retryRes = await fetch(url, { ...options, headers });
          const retryData = await retryRes.json();
          return retryData;
        }
      } catch {
        useAuthStore.getState().logout();
      }
    }
  }

  const contentType = res.headers.get("content-type") || "";
  if (res.status === 404 || !contentType.includes("application/json")) {
    const text = await res.text();
    if (text.includes("Protected by Vercel Authentication")) {
      return {
        success: false,
        error:
          "Vercel Authentication is ON! Disable Deployment Protection in Vercel Settings -> Deployment Protection.",
      };
    }
    if (res.status === 404) {
      return {
        success: false,
        error:
          "Server endpoint not found (404). Cloud API route missing — check Vercel deploy.",
      };
    }
    const cleanText = text.replace(/<[^>]*>?/gm, "").slice(0, 100).trim();
    return {
      success: false,
      error: `Server error (${res.status}): ${cleanText || `Status ${res.status}`}`,
    };
  }

  const data = await res.json();
  return data;
}

export async function apiFetch<T = any>(
  path: string,
  options: ApiFetchOptions = {},
): Promise<{ success: boolean; data?: T; error?: string }> {
  const normPath = normalizePath(path);
  const method = (options.method || "GET").toUpperCase();
  const isGet = method === "GET";

  const token = useAuthStore.getState().token;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...((options.headers as Record<string, string>) || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  // 1. GET requests: Client-Side Cache & Stale-While-Revalidate
  if (isGet && !options.skipCache && !options.forceRefresh) {
    const cached = memoryCache.get(normPath);
    if (cached) {
      const isFresh = Date.now() - cached.timestamp < DEFAULT_STALE_TIME_MS;
      if (isFresh && !options.forceRefresh) {
        // Instant 0ms return from memory cache
        return { success: true, data: cached.data as T };
      }

      // Stale-While-Revalidate: Trigger silent background update
      executeNetworkFetch<T>(normPath, options, headers)
        .then((freshRes) => {
          if (freshRes.success && freshRes.data !== undefined) {
            setCachedApiData(normPath, freshRes.data);
          }
        })
        .catch(() => {});

      // Return cached data immediately so UI switches instantaneously
      return { success: true, data: cached.data as T };
    }
  }

  // 2. Network Fetch if not in cache or if a mutation
  try {
    const res = await executeNetworkFetch<T>(normPath, options, headers);

    if (res.success && res.data !== undefined) {
      if (isGet) {
        // Cache successful GET results
        setCachedApiData(normPath, res.data);
      } else {
        // Automatic Mutation Cache Invalidation
        if (normPath.includes("/daily-records")) {
          invalidateApiCache("/api/daily-records");
          invalidateApiCache("/api/dashboard");
          invalidateApiCache("/api/sheds");
          invalidateApiCache("/api/reports");
        } else if (normPath.includes("/expenses")) {
          invalidateApiCache("/api/expenses");
          invalidateApiCache("/api/dashboard");
          invalidateApiCache("/api/batches");
          invalidateApiCache("/api/reports");
        } else if (normPath.includes("/feed")) {
          invalidateApiCache("/api/feed");
          invalidateApiCache("/api/dashboard");
        } else if (normPath.includes("/sales")) {
          invalidateApiCache("/api/sales");
          invalidateApiCache("/api/sheets");
          invalidateApiCache("/api/dashboard");
          invalidateApiCache("/api/batches");
          invalidateApiCache("/api/reports");
        } else if (normPath.includes("/batches")) {
          invalidateApiCache("/api/batches");
          invalidateApiCache("/api/sheds");
          invalidateApiCache("/api/dashboard");
          invalidateApiCache("/api/reports");
        } else if (normPath.includes("/sheds")) {
          invalidateApiCache("/api/sheds");
          invalidateApiCache("/api/dashboard");
        } else if (normPath.includes("/settings")) {
          invalidateApiCache("/api/settings");
          invalidateApiCache("/api/dashboard");
        } else if (normPath.includes("/alerts")) {
          invalidateApiCache("/api/alerts");
          invalidateApiCache("/api/dashboard");
        } else if (normPath.includes("/vaccinations")) {
          invalidateApiCache("/api/vaccinations");
          invalidateApiCache("/api/dashboard");
        } else if (normPath.includes("/staff")) {
          // Leave/advance saves POST to /api/staff/attendance|advances.
          // Without this, only that exact path was invalidated and the
          // cached /api/staff/wages list kept showing pre-save values.
          invalidateApiCache("/api/staff");
          invalidateApiCache("/api/expenses");
          invalidateApiCache("/api/dashboard");
          invalidateApiCache("/api/reports");
        } else if (normPath.includes("/auth") || normPath.includes("/users")) {
          invalidateApiCache("/api/auth/users");
          invalidateApiCache("/api/sheds");
        } else {
          invalidateApiCache(normPath);
        }
      }
    }

    return res;
  } catch (err: any) {
    const baseUrl = getApiBaseUrl();
    return {
      success: false,
      error:
        err.message ||
        `Network request failed: Cannot connect to ${baseUrl}. Check internet and server status.`,
    };
  }
}

/**
 * Universal React Hook for SWR cached data fetching across tabs
 */
export function useCachedApi<T = any>(
  path: string | null,
  options: { enabled?: boolean; forceFresh?: boolean; defaultData?: T } = {},
) {
  const norm = path ? normalizePath(path) : null;
  const initialCached = norm ? getCachedApiData<T>(norm) : null;
  const [data, setData] = useState<T | null>(
    initialCached !== null ? initialCached : options.defaultData || null,
  );
  const [loading, setLoading] = useState<boolean>(!initialCached);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!norm || options.enabled === false) return;

    let isMounted = true;
    const cached = getCachedApiData<T>(norm);
    if (cached !== null) {
      setData(cached);
      setLoading(false);
    }

    const unsubscribe = subscribeToApiCache(norm, (freshData) => {
      if (isMounted) {
        setData(freshData);
        setLoading(false);
      }
    });

    apiFetch<T>(norm, { forceRefresh: options.forceFresh })
      .then((res) => {
        if (!isMounted) return;
        if (res.success && res.data !== undefined) {
          setData(res.data);
          setError(null);
        } else if (res.error) {
          setError(res.error);
        }
      })
      .catch((err) => {
        if (isMounted) setError(err.message);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, [norm, options.enabled, options.forceFresh]);

  const refetch = useCallback(async () => {
    if (!norm) return;
    setLoading(true);
    const res = await apiFetch<T>(norm, { forceRefresh: true });
    if (res.success && res.data !== undefined) {
      setData(res.data);
    }
    setLoading(false);
    return res;
  }, [norm]);

  return {
    data,
    loading,
    error,
    refetch,
    isInitialLoading: loading && data === null,
  };
}
