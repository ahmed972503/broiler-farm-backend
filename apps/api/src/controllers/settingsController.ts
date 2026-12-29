import { Response } from "express";
import { DEFAULT_FARM_SETTINGS } from "@broiler/shared";
import { FarmSettings } from "../models";
import { AuthRequest } from "../middleware/auth";
import { logAuditEvent } from "../services/auditService";

function asPlain(settings: any): Record<string, any> {
  if (!settings) return {};
  if (typeof settings.toObject === "function") return settings.toObject();
  return { ...settings };
}

function textOrDefault(value: unknown, fallback: string, min = 1): string {
  const text = String(value ?? "").trim();
  return text.length >= min ? text : fallback;
}

/** Sparse settings rows (toggle-only saves) must still expose a usable farm profile. */
export function normalizeFarmSettings(raw: any): Record<string, any> {
  const src = asPlain(raw);
  return {
    ...DEFAULT_FARM_SETTINGS,
    ...src,
    farmName: textOrDefault(src.farmName, DEFAULT_FARM_SETTINGS.farmName, 2),
    ownerName: textOrDefault(src.ownerName, DEFAULT_FARM_SETTINGS.ownerName),
    location: textOrDefault(src.location, DEFAULT_FARM_SETTINGS.location),
    phone: textOrDefault(src.phone, DEFAULT_FARM_SETTINGS.phone),
    totalSheds: Number(src.totalSheds) || DEFAULT_FARM_SETTINGS.totalSheds,
    currency: src.currency || DEFAULT_FARM_SETTINGS.currency,
    defaultLanguage: src.defaultLanguage || DEFAULT_FARM_SETTINGS.defaultLanguage,
    batchScope: src.batchScope || DEFAULT_FARM_SETTINGS.batchScope,
    showFeedBrandManagement:
      src.showFeedBrandManagement ?? true,
    showHatcheriesBreedsCatalog:
      src.showHatcheriesBreedsCatalog ?? true,
    alertThresholds: {
      ...DEFAULT_FARM_SETTINGS.alertThresholds,
      ...(src.alertThresholds || {}),
    },
  };
}

function assignDefined(target: any, source: Record<string, any>) {
  for (const [key, value] of Object.entries(source || {})) {
    if (value !== undefined) target[key] = value;
  }
}

async function persistIfIncomplete(settings: any, normalized: Record<string, any>) {
  const src = asPlain(settings);
  const missingIdentity =
    String(src.farmName || "").trim().length < 2 ||
    !src.ownerName ||
    !src.location ||
    !src.phone ||
    !src.alertThresholds;
  if (!missingIdentity) return settings;
  Object.assign(settings, normalized);
  await settings.save();
  return settings;
}

/** Farm display name from Settings, default when unset (owner 2026-12-29). */
export async function getFarmDisplayName(): Promise<string> {
  try {
    const settings = await FarmSettings.findOne();
    return normalizeFarmSettings(settings).farmName;
  } catch {
    return DEFAULT_FARM_SETTINGS.farmName;
  }
}

export class SettingsController {
  /** Public, farm-name only: login screen shows it before auth. */
  static async getPublicFarmName(_req: any, res: Response): Promise<void> {
    res.json({
      success: true,
      data: { farmName: await getFarmDisplayName() },
    });
  }

  static async getSettings(_req: AuthRequest, res: Response): Promise<void> {
    try {
      let settings = await FarmSettings.findOne();
      if (!settings) {
        settings = await FarmSettings.create({ ...DEFAULT_FARM_SETTINGS });
      }
      const normalized = normalizeFarmSettings(settings);
      settings = await persistIfIncomplete(settings, normalized);
      res.json({ success: true, data: normalizeFarmSettings(settings) });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }

  static async updateSettings(req: AuthRequest, res: Response): Promise<void> {
    try {
      const {
        customDailyColumn: _legacyCustomDailyColumn,
        customDailyColumnLabel: _legacyCustomDailyColumnLabel,
        customDailyColumnEnabled: _legacyCustomDailyColumnEnabled,
        ...settingsBody
      } = req.body || {};
      let settings = await FarmSettings.findOne();
      if (!settings) {
        settings = await FarmSettings.create(
          normalizeFarmSettings({ ...DEFAULT_FARM_SETTINGS, ...settingsBody }),
        );
      } else {
        const previousState = settings.toObject();
        const { alertThresholds, ...rest } = settingsBody;
        assignDefined(settings, rest);
        if (alertThresholds) {
          settings.alertThresholds = {
            ...(settings.alertThresholds as any),
            ...alertThresholds,
          } as any;
        }
        const normalized = normalizeFarmSettings(settings);
        Object.assign(settings, normalized);
        await settings.save();

        await logAuditEvent({
          entityType: "FarmSettings",
          entityId: settings._id.toString(),
          action: "UPDATE",
          performedBy: req.user!._id,
          previousState,
          newState: settings.toObject(),
        });
      }

      res.json({ success: true, data: normalizeFarmSettings(settings) });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err.message });
    }
  }
}
