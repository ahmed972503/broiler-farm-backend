import AsyncStorage from "@react-native-async-storage/async-storage";

export const STORAGE_KEY_FEED_BRANDS = "@broiler_farm_feed_brands_v1";

export interface FeedBrandItem {
  id: string;
  name: string;
  category?: "Starter" | "Grower" | "Finisher" | "Pre-Starter" | "All" | string;
  isDefault?: boolean;
}

export const DEFAULT_FEED_BRANDS: FeedBrandItem[] = [
  { id: "brand-1", name: "Chenab Grower", category: "Grower", isDefault: true },
  { id: "brand-2", name: "Crystal Grower", category: "Grower", isDefault: true },
  { id: "brand-3", name: "Supreme Starter", category: "Starter", isDefault: true },
  { id: "brand-4", name: "Supreme Grower", category: "Grower", isDefault: true },
  { id: "brand-5", name: "National Starter", category: "Starter", isDefault: true },
  { id: "brand-6", name: "National Finisher", category: "Finisher", isDefault: true },
  { id: "brand-7", name: "Hi-Tech Broiler", category: "All", isDefault: true },
  { id: "brand-8", name: "Jadeed Broiler", category: "All", isDefault: true },
  { id: "brand-9", name: "Sadiq Feeds", category: "All", isDefault: true },
];

export async function getFeedBrands(): Promise<FeedBrandItem[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY_FEED_BRANDS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn("Error reading feed brands from storage", err);
  }
  return DEFAULT_FEED_BRANDS;
}

export async function saveFeedBrands(brands: FeedBrandItem[]): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY_FEED_BRANDS, JSON.stringify(brands));
  } catch (err) {
    console.warn("Error saving feed brands to storage", err);
  }
}
