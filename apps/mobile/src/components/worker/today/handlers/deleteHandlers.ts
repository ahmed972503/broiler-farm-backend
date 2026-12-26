import { useState } from "react";
import {
  FeedEntry,
  ChoozaEntry,
  DoctorContactItem,
  MedicalGuideItem,
  DeleteTarget,
} from "../types";
import { showToast } from "../../../../store/useToastStore";
import { toDateKey } from "../helpers";
import {
  pushDailyRecordDelete,
  pushDailyRecordUpdate,
  ServerSyncContext,
} from "./serverSync";

export interface UseDeleteHandlersParams {
  feedLog: FeedEntry[];
  setFeedLog: (log: FeedEntry[]) => void;
  choozaLog: ChoozaEntry[];
  setChoozaLog: (log: ChoozaEntry[]) => void;
  doctorsList: DoctorContactItem[];
  setDoctorsList: (list: DoctorContactItem[]) => void;
  medicalList: MedicalGuideItem[];
  setMedicalList: (list: MedicalGuideItem[]) => void;
  saveAndPersistFeedLog: (updated: FeedEntry[]) => Promise<void>;
  saveAndPersistChoozaLog: (updated: ChoozaEntry[]) => Promise<void>;
  saveAndPersistDoctorsList: (updated: DoctorContactItem[]) => Promise<void>;
  saveAndPersistMedicalList: (updated: MedicalGuideItem[]) => Promise<void>;
  tx: (en: string, ur: string) => string;
  setFeedSfOpen: (val: string) => void;
  setChoozaStartingBirds: (val: string) => void;
  serverSync?: ServerSyncContext;
  reloadRecords?: () => Promise<void>;
}

export function useDeleteHandlers({
  feedLog,
  setFeedLog,
  choozaLog,
  setChoozaLog,
  doctorsList,
  setDoctorsList,
  medicalList,
  setMedicalList,
  saveAndPersistFeedLog,
  saveAndPersistChoozaLog,
  saveAndPersistDoctorsList,
  saveAndPersistMedicalList,
  tx,
  setFeedSfOpen,
  setChoozaStartingBirds,
  serverSync,
  reloadRecords,
}: UseDeleteHandlersParams) {
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);

  const handleDeleteFeedRow = (item: FeedEntry) => {
    // Entries are never locked: delete confirm always opens.
    setDeleteTarget({
      id: item.id,
      type: "feed",
      title: tx(
        `Delete Day ${item.dayNumber} Feed Entry?`,
        `Day ${item.dayNumber} Ki Feed Entry Delete Karein?`
      ),
      subtitle: tx(
        `Date: ${item.date} • Used: ${item.usedBags} Bags • Balance: ${item.remainingBags} Bags`,
        `Tareekh: ${item.date} • Istemaal: ${item.usedBags} Borian • Baqi: ${item.remainingBags} Borian`
      ),
    });
  };

  const handleDeleteChoozaRow = (item: ChoozaEntry) => {
    setDeleteTarget({
      id: item.id,
      type: "chooza",
      title: tx(
        `Delete Day ${item.dayNumber} Chick Entry?`,
        `Day ${item.dayNumber} Ki Chooza Entry Delete Karein?`
      ),
      subtitle: tx(
        `Date: ${item.date} • Mort: ${item.totalMort24h} Birds • Surviving: ${item.remainingBirds.toLocaleString()} Birds`,
        `Tareekh: ${item.date} • Maut: ${item.totalMort24h} Chooza • Baqi: ${item.remainingBirds.toLocaleString()} Chooza`
      ),
    });
  };

  const handleDeleteDoctorContact = (doc: DoctorContactItem) => {
    setDeleteTarget({
      id: doc.id,
      type: "doctor_contact",
      title: tx(
        `Delete Doctor ${doc.name}?`,
        `Doctor ${doc.name} Ko List Se Hatayein?`
      ),
      subtitle: tx(
        `Phone: ${doc.phone} • ${doc.specialization}`,
        `Phone: ${doc.phone} • ${doc.specialization}`
      ),
    });
  };

  const handleDeleteDoctorRow = (med: MedicalGuideItem) => {
    setDeleteTarget({
      id: med.id,
      type: "doctor",
      title: tx(
        `Delete ${med.diseaseName} Guide?`,
        `${med.diseaseName} Ka Ilaj Guide Delete Karein?`
      ),
      subtitle: tx(
        `Doctor: ${med.doctorName} • Medicine: ${med.medicineSolution}`,
        `Doctor: ${med.doctorName} • Dawaai: ${med.medicineSolution}`
      ),
    });
  };

  const handleExecuteDelete = async () => {
    if (!deleteTarget) return;
    const targetId = deleteTarget.id;
    const deletedTitle = deleteTarget.title.replace("?", "");

    if (deleteTarget.type === "feed" || deleteTarget.type === "chooza") {
      const isFeed = deleteTarget.type === "feed";
      const row = isFeed
        ? feedLog.find((item) => item.id === targetId)
        : choozaLog.find((item) => item.id === targetId);
      if (!row) {
        setDeleteTarget(null);
        return;
      }
      // One daily record holds both sections. Deleting one section
      // must not wipe the other: when the counterpart section has
      // data, zero only this section on the same server row (PUT /
      // queued UPDATE); otherwise delete the whole record (DELETE /
      // queued DELETE). Entries are never locked.
      const counterpart = isFeed
        ? choozaLog.find((c) => toDateKey(c.date) === toDateKey(row.date))
        : feedLog.find((f) => toDateKey(f.date) === toDateKey(row.date));
      const counterpartHasData = isFeed
        ? !!counterpart &&
          ((Number((counterpart as ChoozaEntry).totalMort24h) || 0) > 0 ||
            (Number((counterpart as ChoozaEntry).culls) || 0) > 0)
        : !!counterpart &&
          ((Number((counterpart as FeedEntry).usedBags) || 0) > 0 ||
            (Number((counterpart as FeedEntry).receivedBags) || 0) > 0 ||
            (Number((counterpart as FeedEntry).transferredOutBags) || 0) > 0);
      let reloadAfter = false;
      if (serverSync) {
        const entryDate = toDateKey(row.date);
        const result = counterpartHasData
          ? await pushDailyRecordUpdate(
              serverSync,
              targetId,
              isFeed
                ? {
                    date: entryDate,
                    entrySection: "feed",
                    openingFeedStockBags: Number((row as FeedEntry).sfOpen) || 0,
                    feedUsedDayShiftBags: 0,
                    feedUsedNightShiftBags: 0,
                    feedUsedBags: 0,
                    feedReceivedBags: 0,
                    feedTransferredOutBags: 0,
                    closingFeedStockBags: Number((row as FeedEntry).sfOpen) || 0,
                    feedRemarks: "-",
                    mortalityDayShift:
                      Number((counterpart as ChoozaEntry).mortDay) || 0,
                    mortalityNightShift:
                      Number((counterpart as ChoozaEntry).mortNight) || 0,
                    mortalityCount:
                      Number((counterpart as ChoozaEntry).totalMort24h) || 0,
                    culls: Number((counterpart as ChoozaEntry).culls) || 0,
                    openingBirds:
                      Number((counterpart as ChoozaEntry).chicksPlaced) ||
                      undefined,
                  }
                : {
                    date: entryDate,
                    entrySection: "chooza",
                    mortalityDayShift: 0,
                    mortalityNightShift: 0,
                    mortalityCount: 0,
                    culls: 0,
                    openingBirds:
                      Number((row as ChoozaEntry).chicksPlaced) || undefined,
                    deathReason: "Normal",
                    openingFeedStockBags:
                      Number((counterpart as FeedEntry).sfOpen) || 0,
                    feedUsedDayShiftBags:
                      Number((counterpart as FeedEntry).feedDay) || 0,
                    feedUsedNightShiftBags:
                      Number((counterpart as FeedEntry).feedNight) || 0,
                    feedUsedBags:
                      Number((counterpart as FeedEntry).usedBags) || 0,
                    feedReceivedBags:
                      Number((counterpart as FeedEntry).receivedBags) || 0,
                    feedTransferredOutBags:
                      Number((counterpart as FeedEntry).transferredOutBags) ||
                      0,
                    closingFeedStockBags:
                      Number((counterpart as FeedEntry).remainingBags) || 0,
                  },
            )
          : await pushDailyRecordDelete(serverSync, targetId, {
              date: entryDate,
              entrySection: deleteTarget.type,
            });
        if (!result.ok) {
          showToast({
            type: "error",
            title: tx("Delete Failed", "Delete Nahi Hua"),
            message: result.error,
          });
          setDeleteTarget(null);
          return;
        }
        reloadAfter = !result.queued;
      }
      if (isFeed) {
        const updated = feedLog.filter((item) => item.id !== targetId);
        await saveAndPersistFeedLog(updated);
      } else {
        const updated = choozaLog.filter((item) => item.id !== targetId);
        await saveAndPersistChoozaLog(updated);
      }
      if (reloadAfter) reloadRecords?.().catch(() => {});
    } else if (deleteTarget.type === "doctor_contact") {
      const updated = doctorsList.filter((item) => item.id !== targetId);
      await saveAndPersistDoctorsList(updated);
    } else if (deleteTarget.type === "doctor") {
      const updated = medicalList.filter((item) => item.id !== targetId);
      await saveAndPersistMedicalList(updated);
    }

    setDeleteTarget(null);
    showToast({
      type: "error",
      title: tx("Record Deleted", "Record Delete Ho Gaya"),
      message: tx(
        `${deletedTitle} removed successfully.`,
        `${deletedTitle} kamyabi se hata diya gaya hai.`
      ),
    });
  };

  return {
    deleteTarget,
    setDeleteTarget,
    handleDeleteFeedRow,
    handleDeleteChoozaRow,
    handleDeleteDoctorContact,
    handleDeleteDoctorRow,
    handleExecuteDelete,
  };
}
