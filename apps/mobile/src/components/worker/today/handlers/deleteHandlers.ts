import { useState } from "react";
import {
  FeedEntry,
  ChoozaEntry,
  DoctorContactItem,
  MedicalGuideItem,
  DeleteTarget,
} from "../types";
import { showToast } from "../../../../store/useToastStore";
import {
  toDateKey,
  isChoozaEntryLocked,
  isFeedEntryDeleteLocked,
} from "../helpers";
import { pushDailyRecordDelete, ServerSyncContext } from "./serverSync";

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

  const showLocked = () =>
    showToast({
      type: "warning",
      title: tx("Entry Locked", "Entry Lock Hai"),
      message: tx(
        "This entry is saved and locked. It cannot be deleted.",
        "Ye entry save ho chuki hai aur lock hai. Delete nahi ho sakti.",
      ),
    });

  const handleDeleteFeedRow = (item: FeedEntry) => {
    if (isFeedEntryDeleteLocked(item)) {
      showLocked();
      return;
    }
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
    if (isChoozaEntryLocked(item)) {
      showLocked();
      return;
    }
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
      const row =
        deleteTarget.type === "feed"
          ? feedLog.find((item) => item.id === targetId)
          : choozaLog.find((item) => item.id === targetId);
      // One daily record holds both sections: a locked counterpart
      // section also blocks deleting the whole day's record.
      const counterpartLocked =
        deleteTarget.type === "feed"
          ? isChoozaEntryLocked(
              choozaLog.find((c) => toDateKey(c.date) === toDateKey(row?.date || "")),
            )
          : isFeedEntryDeleteLocked(
              feedLog.find((f) => toDateKey(f.date) === toDateKey(row?.date || "")),
            );
      const locked =
        counterpartLocked ||
        (deleteTarget.type === "feed"
          ? isFeedEntryDeleteLocked(row as FeedEntry)
          : isChoozaEntryLocked(row as ChoozaEntry));
      if (!row || locked) {
        showLocked();
        setDeleteTarget(null);
        return;
      }
      // Server first (or queued sync when offline): a local-only delete
      // resurrects on the next hydrate and admin keeps the old row.
      // Note: the daily record is one row per day holding both sections;
      // the backend rejects the delete if either section is locked.
      let reloadAfter = false;
      if (serverSync) {
        const result = await pushDailyRecordDelete(serverSync, targetId, {
          date: toDateKey(row.date),
          entrySection: deleteTarget.type,
        });
        if (!result.ok) {
          if (result.locked) showLocked();
          else
            showToast({
              type: "error",
              title: tx("Delete Failed", "Delete Nahi Hua"),
              message: result.error,
            });
          if (result.locked) reloadRecords?.().catch(() => {});
          setDeleteTarget(null);
          return;
        }
        reloadAfter = !result.queued;
      }
      if (deleteTarget.type === "feed") {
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
