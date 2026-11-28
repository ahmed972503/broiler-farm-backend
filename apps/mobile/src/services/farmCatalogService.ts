import AsyncStorage from "@react-native-async-storage/async-storage";

export const STORAGE_KEY_FARM_SUPPLIERS = "@broiler_farm_suppliers_v1";
export const STORAGE_KEY_FARM_BREEDS = "@broiler_farm_breeds_v1";

export interface SupplierItem {
  id: string;
  name: string;
  type?: "Hatchery" | "Feed Mill" | "Medicine" | "General";
  phone?: string;
  isDefault?: boolean;
}

export interface BreedItem {
  id: string;
  name: string;
  standardGrowthDays?: number;
  description?: string;
  isDefault?: boolean;
}

export const DEFAULT_SUPPLIERS: SupplierItem[] = [
  { id: "sup-1", name: "Jadeed Chicks", type: "Hatchery", phone: "0300-1112223", isDefault: true },
  { id: "sup-2", name: "Big Bird Hatchery", type: "Hatchery", phone: "0300-2223334", isDefault: true },
  { id: "sup-3", name: "Sadiq Poultry Chicks", type: "Hatchery", phone: "0300-3334445", isDefault: true },
  { id: "sup-4", name: "SB Chicks Hatchery", type: "Hatchery", phone: "0300-4445556", isDefault: true },
  { id: "sup-5", name: "National Hatchery Ltd", type: "Hatchery", phone: "0300-5556667", isDefault: true },
  { id: "sup-6", name: "Hi-Tech Poultry", type: "Hatchery", phone: "0300-6667778", isDefault: true },
];

export const DEFAULT_BREEDS: BreedItem[] = [
  { id: "br-1", name: "Cobb 500", standardGrowthDays: 42, description: "High breast yield & fast feed conversion", isDefault: true },
  { id: "br-2", name: "Ross 308", standardGrowthDays: 42, description: "Robust bird with excellent livability", isDefault: true },
  { id: "br-3", name: "Hubbard Classic", standardGrowthDays: 42, description: "High vitality and balanced growth", isDefault: true },
  { id: "br-4", name: "Arbor Acres", standardGrowthDays: 40, description: "Uniform carcass weight & meat quality", isDefault: true },
  { id: "br-5", name: "Indian River", standardGrowthDays: 42, description: "Heat-tolerant broiler breed", isDefault: true },
];

export async function getFarmSuppliers(): Promise<SupplierItem[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY_FARM_SUPPLIERS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn("Error reading suppliers", err);
  }
  return DEFAULT_SUPPLIERS;
}

export async function saveFarmSuppliers(suppliers: SupplierItem[]): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY_FARM_SUPPLIERS, JSON.stringify(suppliers));
  } catch (err) {
    console.warn("Error saving suppliers", err);
  }
}

export async function getFarmBreeds(): Promise<BreedItem[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY_FARM_BREEDS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn("Error reading breeds", err);
  }
  return DEFAULT_BREEDS;
}

export async function saveFarmBreeds(breeds: BreedItem[]): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY_FARM_BREEDS, JSON.stringify(breeds));
  } catch (err) {
    console.warn("Error saving breeds", err);
  }
}
