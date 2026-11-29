import { useState, useMemo } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";

export const INITIAL_REAL_FEED_IN = [
  {
    id: "in-1",
    date: "23-Nov-2026",
    millParty: "Chenab Grower Feed",
    bags: 100,
    vehicleNo: "GL-4821",
    receivedBy: "Bashir Ahmed",
  },
  {
    id: "in-2",
    date: "22-Nov-2026",
    millParty: "Crystal Grower Feed",
    bags: 200,
    vehicleNo: "FD-7182",
    receivedBy: "Bashir Ahmed",
  },
  {
    id: "in-3",
    date: "12-Nov-2026",
    millParty: "Supreme Starter 14",
    bags: 150,
    vehicleNo: "LR-9920",
    receivedBy: "Bashir Ahmed",
  },
];

export const INITIAL_REAL_FEED_OUT = [
  {
    id: "out-1",
    date: "21-Nov-2026",
    recipientParty: "Shed 2 Transfer",
    bags: 20,
    reason: "Grower feed balance adjustment",
  },
  {
    id: "out-2",
    date: "14-Nov-2026",
    recipientParty: "Emergency Farm Transfer",
    bags: 25,
    reason: "Feed shortage transfer",
  },
];

export interface UseFeedTransactionStateProps {
  isShed1?: boolean;
  assignedShedId?: string;
}

export function useFeedTransactionState({
  isShed1 = true,
  assignedShedId = "shed_001",
}: UseFeedTransactionStateProps) {
  const STORAGE_KEY_FEED_IN = `@broiler_farm_feed_in_${assignedShedId}`;
  const STORAGE_KEY_FEED_OUT = `@broiler_farm_feed_out_${assignedShedId}`;
  const STORAGE_KEY_CLOSING_STOCK = `@broiler_farm_daily_closing_stock_${assignedShedId}`;

  // Feed IN & OUT Transaction Lists
  const [feedInList, setFeedInList] = useState<any[]>(isShed1 ? INITIAL_REAL_FEED_IN : []);
  const [feedOutList, setFeedOutList] = useState<any[]>(isShed1 ? INITIAL_REAL_FEED_OUT : []);
  const [availableStockBags, setAvailableStockBags] = useState<number>(isShed1 ? 191 : 0);

  // Quick Feed Transaction Form State
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [transType, setTransType] = useState<"in" | "out">("in");
  const [partyName, setPartyName] = useState<string>("");
  const [bagCount, setBagCount] = useState<string>("");
  const [transRemarks, setTransRemarks] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);

  // Derived stock totals
  const totalBagsIn = useMemo(() => {
    return feedInList.reduce((sum, item) => sum + (Number(item.bags) || 0), 0);
  }, [feedInList]);

  const totalBagsOut = useMemo(() => {
    return feedOutList.reduce((sum, item) => sum + (Number(item.bags) || 0), 0);
  }, [feedOutList]);

  // Load feed transactions & closing stock from persistent AsyncStorage
  const loadFeedData = async () => {
    try {
      // 1. Load Real Feed IN from storage
      const storedIn = await AsyncStorage.getItem(STORAGE_KEY_FEED_IN);
      if (storedIn) {
        const parsed = JSON.parse(storedIn);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setFeedInList(parsed);
        } else {
          setFeedInList(isShed1 ? INITIAL_REAL_FEED_IN : []);
        }
      } else {
        setFeedInList(isShed1 ? INITIAL_REAL_FEED_IN : []);
      }

      // 2. Load Real Feed OUT from storage
      const storedOut = await AsyncStorage.getItem(STORAGE_KEY_FEED_OUT);
      if (storedOut) {
        const parsed = JSON.parse(storedOut);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setFeedOutList(parsed);
        } else {
          setFeedOutList(isShed1 ? INITIAL_REAL_FEED_OUT : []);
        }
      } else {
        setFeedOutList(isShed1 ? INITIAL_REAL_FEED_OUT : []);
      }

      // 3. Load Available Closing Stock from farm register
      const storedStock = await AsyncStorage.getItem(STORAGE_KEY_CLOSING_STOCK);
      if (storedStock) {
        const numStock = parseInt(storedStock, 10);
        if (!isNaN(numStock)) {
          setAvailableStockBags(numStock);
        }
      } else {
        const storedFeed = await AsyncStorage.getItem(`@broiler_farm_feed_log_${assignedShedId}`);
        if (storedFeed) {
          const parsed = JSON.parse(storedFeed);
          if (Array.isArray(parsed) && parsed[0]?.remainingBags !== undefined) {
            setAvailableStockBags(parsed[0].remainingBags);
          }
        } else {
          setAvailableStockBags(isShed1 ? 191 : 0);
        }
      }
    } catch (err) {
      console.warn("Error loading feed transaction data", err);
    }
  };

  return {
    // State values
    feedInList,
    setFeedInList,
    feedOutList,
    setFeedOutList,
    availableStockBags,
    setAvailableStockBags,
    showAddModal,
    setShowAddModal,
    transType,
    setTransType,
    partyName,
    setPartyName,
    bagCount,
    setBagCount,
    transRemarks,
    setTransRemarks,
    submitting,
    setSubmitting,

    // Derived values
    totalBagsIn,
    totalBagsOut,

    // Storage Keys & Loaders
    STORAGE_KEY_FEED_IN,
    STORAGE_KEY_FEED_OUT,
    STORAGE_KEY_CLOSING_STOCK,
    loadFeedData,
  };
}
