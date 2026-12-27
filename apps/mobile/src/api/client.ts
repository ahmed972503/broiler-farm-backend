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
  extras?: Record<string, unknown>;
}

// Sibling keys beside `data` that cached GETs must preserve, otherwise
// totals/summary cards blank out on the instant cached render.
const CACHE_EXTRA_KEYS = [
  "totalAmount",
  "grandTotal",
  "kharchaTotal",
  "summary",
  "totals",
  "totalBags",
  "paidAmount",
  "balanceAmount",
  "supplierLedger",
] as const;

function extrasFromResponse(res: Record<string, unknown> | null | undefined) {
  const extras: Record<string, unknown> = {};
  if (!res) return extras;
  for (const key of CACHE_EXTRA_KEYS) {
    if (res[key] !== undefined) extras[key] = res[key];
  }
  return extras;
}

function cachedGetResult<T>(cached: CacheEntry): {
  success: true;
  data: T;
  totalAmount?: unknown;
  grandTotal?: unknown;
  kharchaTotal?: unknown;
  summary?: unknown;
  totals?: unknown;
  totalBags?: unknown;
  paidAmount?: unknown;
  balanceAmount?: unknown;
  supplierLedger?: unknown;
} {
  return {
    success: true,
    data: cached.data as T,
    ...(cached.extras || {}),
  };
}

const memoryCache = new Map<string, CacheEntry>();
const cacheSubscribers = new Map<
  string,
  Set<(data: any, extras?: Record<string, unknown>) => void>
>();
// Incremented on every mutation invalidation. A background SWR GET
// started BEFORE an edit must never write its pre-edit payload back
// into cache after the edit landed — that resurrected stale totals
// on Daily Records after a successful edit.
let cacheEpoch = 0;
const CACHE_STORAGE_PREFIX = "@broiler_cache_swr_";
const DEFAULT_STALE_TIME_MS = 45 * 1000; // 45 seconds fresh time

/** Raw API path with any cache scope stripped. NEVER send scope to server. */
function rawApiPath(p: string): string {
  const idx = p.indexOf("|/");
  const path = idx >= 0 ? p.slice(idx + 1) : p;
  return path.startsWith("/") ? path : `/${path}`;
}

function normalizePath(p: string): string {
  const path = rawApiPath(p);
  // STRICT SHED/USER ISOLATION: cache KEY is per logged-in user+shed.
  // A shared cache showed Shed 1 kharcha/feed to Shed 4/5 workers
  // on the same device. No user = no shared entry.
  // BUG FIX: this key must never be used as the network URL —
  // `scope|/api/dashboard` 404s every endpoint (dashboard 0 sheds).
  try {
    const u: any = useAuthStore.getState().user;
    const shed = u?.assignedShedId?.id || u?.assignedShedId?._id || u?.assignedShedId || "";
    const scope = u ? `${u.id || u._id || u.username || "user"}:${shed}` : "anon";
    return `${scope}|${path}`;
  } catch {
    return `anon|${path}`;
  }
}

/**
 * Guardrail: an EMPTY dashboard/sheds payload is never trusted from
 * cache. A stale empty response once stuck as "Rs 0 / 0 sheds" while
 * real data existed; empty results must always re-fetch fresh.
 */
export function isEmptyGuardedPayload(path: string, data: any): boolean {
  const norm = rawApiPath(path);
  if (!data) return true;
  if (norm.startsWith("/api/dashboard")) {
    return !Array.isArray(data.sheds) || data.sheds.length === 0;
  }
  if (norm === "/api/sheds") {
    return !Array.isArray(data) || data.length === 0;
  }
  return false;
}

export function getCachedApiData<T = any>(path: string): T | null {
  const norm = normalizePath(path);
  const entry = memoryCache.get(norm);
  if (!entry) return null;
  if (isEmptyGuardedPayload(norm, entry.data)) return null;
  // Authentic-server rule: a seed older than the fresh window is
  // stale (e.g. server-deleted TEST shed / 299 bags) and must never
  // paint as current. Screens show loading until the server answers.
  if (Date.now() - entry.timestamp >= DEFAULT_STALE_TIME_MS) return null;
  return entry.data as T;
}

/** Logout / account switch: drop every cached payload, memory + disk. */
export async function clearApiCache(): Promise<void> {
  cacheEpoch += 1;
  memoryCache.clear();
  try {
    const keys = await AsyncStorage.getAllKeys();
    const cacheKeys = keys.filter((k) => k.startsWith(CACHE_STORAGE_PREFIX));
    if (cacheKeys.length) await AsyncStorage.multiRemove(cacheKeys);
  } catch {}
}

export function setCachedApiData(
  path: string,
  data: any,
  extras?: Record<string, unknown>,
) {
  const norm = normalizePath(path);
  if (isEmptyGuardedPayload(norm, data)) {
    memoryCache.delete(norm);
    AsyncStorage.removeItem(`${CACHE_STORAGE_PREFIX}${norm}`).catch(() => {});
    return;
  }
  const entry = { data, timestamp: Date.now(), extras: extras || {} };
  memoryCache.set(norm, entry);
  try {
    AsyncStorage.setItem(
      `${CACHE_STORAGE_PREFIX}${norm}`,
      JSON.stringify(entry),
    ).catch(() => {});
  } catch {}

  const subs = cacheSubscribers.get(norm);
  if (subs) {
    subs.forEach((cb) => {
      try {
        cb(data, entry.extras);
      } catch (e) {
        console.warn("Error in cache subscriber:", e);
      }
    });
  }
}

export function invalidateApiCache(pattern?: string | RegExp) {
  cacheEpoch += 1;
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
  callback: (data: any, extras?: Record<string, unknown>) => void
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
          // Never resurrect an old payload on launch: server-deleted
          // records must stay deleted after restart/relogin.
          if (
            parsed &&
            parsed.data !== undefined &&
            Date.now() - (parsed.timestamp || 0) < DEFAULT_STALE_TIME_MS
          ) {
            memoryCache.set(pathKey, parsed);
          } else {
            AsyncStorage.removeItem(key).catch(() => {});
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


/**
 * Serialized token refresh: concurrent 401s (screens + offline sync)
 * share ONE refresh request instead of racing rotations against each
 * other. Returns the new access token, or null when refresh is
 * impossible (no token / server rejected it / network down).
 * A rejected refresh token marks the session expired ONCE; queued
 * offline data is kept and no logout loop is triggered.
 */
let refreshInFlight: Promise<string | null> | null = null;

export function refreshSession(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    const refreshToken =
      useAuthStore.getState().refreshToken ||
      (await AsyncStorage.getItem("@broiler_farm_auth_refresh"));
    if (!refreshToken) return null;
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success && data.data?.accessToken) {
        const auth = useAuthStore.getState();
        if (auth.user) {
          await auth.setAuth(
            auth.user,
            data.data.accessToken,
            data.data.refreshToken || refreshToken,
          );
        }
        return data.data.accessToken as string;
      }
      if (res.status === 401 || res.status === 403) {
        // Refresh token truly invalid/revoked: ask for one login,
        // keep local/queued data intact.
        useAuthStore.getState().setSessionExpired(true);
      }
      return null;
    } catch {
      // Network down: stay logged in, retry on next request/sync.
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

function accessTokenExpiringSoon(token: string | null): boolean {
  if (!token) return false;
  try {
    const payload = JSON.parse(
      atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")),
    );
    return typeof payload.exp === "number" && payload.exp * 1000 < Date.now() + 60_000;
  } catch {
    return false;
  }
}

async function executeNetworkFetch<T = any>(
  path: string,
  options: RequestInit,
  headers: Record<string, string>,
): Promise<{ success: boolean; data?: T; error?: string }> {
  const baseUrl = getApiBaseUrl();
  const cleanPath = rawApiPath(path);
  const url = `${baseUrl}${cleanPath}`;

  const res = await fetch(url, { ...options, headers });

  // Handle token expiration / 401: one shared refresh, then retry once.
  if (
    res.status === 401 &&
    !path.includes("/auth/login") &&
    !path.includes("/auth/refresh")
  ) {
    const nextAccess = await refreshSession();
    if (nextAccess) {
      headers.Authorization = `Bearer ${nextAccess}`;
      const retryRes = await fetch(url, { ...options, headers });
      return retryRes.json();
    }
    if (useAuthStore.getState().sessionExpired) {
      return {
        success: false,
        error: "Session khatam ho gaya hai — ek dafa dobara login karein.",
      };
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
  const netPath = rawApiPath(path);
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
    if (cached && !isEmptyGuardedPayload(normPath, cached.data)) {
      const isFresh = Date.now() - cached.timestamp < DEFAULT_STALE_TIME_MS;
      if (isFresh && !options.forceRefresh) {
        // Instant 0ms return from memory cache, including totals that
        // live beside `data` (grandTotal / totalAmount).
        return cachedGetResult<T>(cached);
      }

      // Stale entry: do NOT return it as current. Screens that read
      // apiFetch directly never receive the background update, so a
      // server-deleted shed / old bag count stuck on screen. Fall
      // through to the network fetch below; only a network failure
      // may surface the stale copy, labelled by the caller as error.
    }
  }

  // Proactive refresh so an expired access token never surfaces as 401
  if (
    token &&
    accessTokenExpiringSoon(token) &&
    !netPath.includes("/auth/")
  ) {
    const nextAccess = await refreshSession();
    if (nextAccess) headers.Authorization = `Bearer ${nextAccess}`;
  }

  // 2. Network Fetch if not in cache or if a mutation
  const epochAtStart = cacheEpoch;
  try {
    const res = await executeNetworkFetch<T>(netPath, options, headers);

    // Mutations invalidate even when the response carries no `data`
    // (e.g. DELETE {success,message}): gating on data left deleted
    // sales lots in the persistent cache, resurrecting them on screen.
    if (res.success && (isGet ? res.data !== undefined : true)) {
      if (isGet) {
        // A mutation landed while this GET was in flight: payload may
        // predate it, so do not cache (caller still gets the response
        // and its own sequence guard decides whether to apply it).
        if (epochAtStart !== cacheEpoch) return res;
        // Cache successful GET results, including sibling totals.
        setCachedApiData(
          normPath,
          res.data,
          extrasFromResponse(res as Record<string, unknown>),
        );
        // Server-deletion reconciliation: a fresh unfiltered sheds /
        // batches list is the truth — queued mutations pointing at a
        // shed/flock absent from it are dropped, never re-uploaded.
        // Filtered lists (status=active) must not prune closed flocks.
        if (
          Array.isArray(res.data) &&
          (netPath === "/api/sheds" || netPath === "/api/batches")
        ) {
          const ids = (res.data as any[])
            .map((r) => String(r?.id || r?._id || ""))
            .filter(Boolean);
          if (ids.length) {
            import("../db/offlineStore")
              .then(({ OfflineStore }) =>
                netPath === "/api/sheds"
                  ? OfflineStore.pruneDeletedParents(ids, [])
                  : OfflineStore.pruneDeletedParents([], ids),
              )
              .catch(() => {});
          }
        }
      } else {
        // Automatic Mutation Cache Invalidation
        if (netPath.includes("/daily-records")) {
          invalidateApiCache("/api/daily-records");
          invalidateApiCache("/api/dashboard");
          invalidateApiCache("/api/sheds");
          invalidateApiCache("/api/reports");
          // Daily feed use/out changes shed-feed sheet + feed balance.
          invalidateApiCache("/api/feed");
          invalidateApiCache("/api/sheets");
        } else if (netPath.includes("/expenses")) {
          invalidateApiCache("/api/expenses");
          invalidateApiCache("/api/dashboard");
          invalidateApiCache("/api/batches");
          invalidateApiCache("/api/reports");
        } else if (netPath.includes("/feed")) {
          invalidateApiCache("/api/feed");
          invalidateApiCache("/api/dashboard");
          // Feed purchase/payment syncs supplier khata + expenses view
          // (payment adds no new expense, but lists must re-read).
          invalidateApiCache("/api/expenses");
          invalidateApiCache("/api/reports");
          // Dispatch/purchase changes shed-feed + feed-bags sheets.
          invalidateApiCache("/api/sheets");
        } else if (netPath.includes("/sales")) {
          invalidateApiCache("/api/sales");
          invalidateApiCache("/api/sheets");
          invalidateApiCache("/api/dashboard");
          invalidateApiCache("/api/batches");
          invalidateApiCache("/api/reports");
        } else if (netPath.includes("/sheets")) {
          // Worker Kharcha reads /api/sheets/worker-overview, not /kharcha.
          // Invalidating only the POST path left the saved row off the list.
          invalidateApiCache("/api/sheets");
          invalidateApiCache("/api/expenses");
          invalidateApiCache("/api/dashboard");
          invalidateApiCache("/api/batches");
          invalidateApiCache("/api/reports");
          // Feed-bags sheet out / buyer-khata payment move feed + sales.
          invalidateApiCache("/api/feed");
          invalidateApiCache("/api/sales");
        } else if (netPath.includes("/batches")) {
          invalidateApiCache("/api/batches");
          invalidateApiCache("/api/sheds");
          invalidateApiCache("/api/dashboard");
          invalidateApiCache("/api/reports");
        } else if (netPath.includes("/sheds")) {
          invalidateApiCache("/api/sheds");
          invalidateApiCache("/api/dashboard");
        } else if (netPath.includes("/settings")) {
          invalidateApiCache("/api/settings");
          invalidateApiCache("/api/dashboard");
        } else if (netPath.includes("/alerts")) {
          invalidateApiCache("/api/alerts");
          invalidateApiCache("/api/dashboard");
        } else if (netPath.includes("/vaccinations")) {
          invalidateApiCache("/api/vaccinations");
          invalidateApiCache("/api/dashboard");
        } else if (netPath.includes("/staff")) {
          // Leave/advance saves POST to /api/staff/attendance|advances.
          // Without this, only that exact path was invalidated and the
          // cached /api/staff/wages list kept showing pre-save values.
          invalidateApiCache("/api/staff");
          invalidateApiCache("/api/expenses");
          invalidateApiCache("/api/dashboard");
          invalidateApiCache("/api/reports");
        } else if (netPath.includes("/auth") || netPath.includes("/users")) {
          invalidateApiCache("/api/auth/users");
          invalidateApiCache("/api/sheds");
        } else {
          invalidateApiCache(netPath);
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
