import { DEFAULT_FARM_SETTINGS } from "@broiler/shared";
import { normalizeFarmSettings } from "../controllers/settingsController";

describe("normalizeFarmSettings", () => {
  it("fills missing identity fields on a sparse toggle-only settings row", () => {
    const normalized = normalizeFarmSettings({
      currency: "PKR",
      showFeedBrandManagement: false,
      showHatcheriesBreedsCatalog: false,
    });

    expect(normalized.farmName).toBe(DEFAULT_FARM_SETTINGS.farmName);
    expect(normalized.ownerName).toBe(DEFAULT_FARM_SETTINGS.ownerName);
    expect(normalized.location).toBe(DEFAULT_FARM_SETTINGS.location);
    expect(normalized.phone).toBe(DEFAULT_FARM_SETTINGS.phone);
    expect(normalized.showFeedBrandManagement).toBe(false);
    expect(normalized.showHatcheriesBreedsCatalog).toBe(false);
    expect(normalized.alertThresholds.lowFeedStockBags).toBe(
      DEFAULT_FARM_SETTINGS.alertThresholds.lowFeedStockBags,
    );
  });

  it("keeps an existing farm name", () => {
    const normalized = normalizeFarmSettings({
      farmName: "  Green Valley Farm  ",
      ownerName: "Ali",
    });
    expect(normalized.farmName).toBe("Green Valley Farm");
    expect(normalized.ownerName).toBe("Ali");
  });
});
