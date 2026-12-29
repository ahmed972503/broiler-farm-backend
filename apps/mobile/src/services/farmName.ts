import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { getApiBaseUrl, initApiBaseUrl } from "../api/client";

/**
 * Single source for the farm display name (owner 2026-12-29).
 * The name lives in Farm Settings on the server; every surface that
 * used to hardcode "Al-Barakah" reads it from here instead.
 * Last known name is cached on device so login/offline still shows
 * it; the hardcoded value below is only the first-run fallback.
 */
export const DEFAULT_FARM_NAME = "Al-Barakah Broiler Farm";
const FARM_NAME_KEY = "@broiler_farm_farm_name";

let currentFarmName = DEFAULT_FARM_NAME;
let hydrated = false;
let lastRefreshAt = 0;
let refreshInFlight: Promise<string> | null = null;
const listeners = new Set<(name: string) => void>();

function cleanFarmName(value: unknown): string | null {
  const text = String(value ?? "").trim();
  return text.length >= 2 ? text : null;
}

export function getFarmName(): string {
  return currentFarmName;
}

/** Sidebar-short form: "Al-Barakah Broiler Farm" -> "Al-Barakah Farm". */
export function shortFarmName(name: string = currentFarmName): string {
  return name.replace(/\s+Broiler\s+(Farm)$/i, " $1");
}

export function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Update the cached name (settings fetch/save, public endpoint). */
export function setCachedFarmName(value: unknown): string {
  const next = cleanFarmName(value);
  if (!next) return currentFarmName;
  if (next !== currentFarmName) {
    currentFarmName = next;
    listeners.forEach((cb) => {
      try {
        cb(next);
      } catch {}
    });
  }
  AsyncStorage.setItem(FARM_NAME_KEY, next).catch(() => {});
  return currentFarmName;
}

async function hydrateFarmName(): Promise<void> {
  if (hydrated) return;
  hydrated = true;
  try {
    const saved = await AsyncStorage.getItem(FARM_NAME_KEY);
    const name = cleanFarmName(saved);
    // Never let a slow disk read overwrite a fresher server value.
    if (name && currentFarmName === DEFAULT_FARM_NAME) {
      setCachedFarmName(name);
    }
  } catch {}
}

/**
 * Refresh from the public farm-name-only endpoint (works pre-login).
 * Offline/failure keeps the cached name. Deduped + throttled.
 */
export function refreshFarmName(force = false): Promise<string> {
  if (refreshInFlight) return refreshInFlight;
  if (!force && Date.now() - lastRefreshAt < 30_000) {
    return Promise.resolve(currentFarmName);
  }
  refreshInFlight = (async () => {
    try {
      await initApiBaseUrl().catch(() => getApiBaseUrl());
      const controller =
        typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = controller
        ? setTimeout(() => controller.abort(), 8000)
        : null;
      try {
        const res = await fetch(
          `${getApiBaseUrl()}/api/settings/public/farm-name`,
          controller ? { signal: controller.signal } : undefined,
        );
        const data = await res.json().catch(() => null);
        if (res.ok && data?.success) {
          setCachedFarmName(data.data?.farmName);
          lastRefreshAt = Date.now();
        }
      } finally {
        if (timer) clearTimeout(timer);
      }
    } catch {
      // Offline: cached/default name stays.
    } finally {
      refreshInFlight = null;
    }
    return currentFarmName;
  })();
  return refreshInFlight;
}

/** React hook: cached name instantly, server name when it arrives. */
export function useFarmName(): string {
  const [name, setName] = useState(currentFarmName);
  useEffect(() => {
    const cb = (next: string) => setName(next);
    listeners.add(cb);
    setName(currentFarmName);
    hydrateFarmName().then(() => setName(currentFarmName));
    refreshFarmName().then(() => setName(currentFarmName));
    return () => {
      listeners.delete(cb);
    };
  }, []);
  return name;
}
