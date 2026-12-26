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
    let deleteQueued = false;

    if (deleteTarget.type === "feed" || deleteTarget.type === "chooza") {
      const isFeed = deleteTarget.type === "feed";
      const row = isFeed
        ? feedLog.find((item) => item.id === targetId)
        : choozaLog.find((item) => item.id === targetId);
      if (!row) {
        setDeleteTarget(null);
        return;
      }
      // One daily record holds both sections. Always send a SECTION
      // delete: the server zeroes only this section and deletes the
      // whole row only when both sections are empty. Local counterpart
      // presence must not decide this — a zero-mortality chooza day or
      // opening-stock-only feed day still has counterpart data, and a
      // counterpart missing locally may exist on the server.
      let reloadAfter = false;
      if (serverSync) {
        const entryDate = toDateKey(row.date);
        const result = await pushDailyRecordDelete(serverSync, targetId, {
          date: entryDate,
          entrySection: deleteTarget.type,
        });
        if (!result.ok) {
          showToast({
            type: "error",
            title: tx("Delete Failed", "Delete Nahi Hua"),
            message: (result as any).error,
          });
          setDeleteTarget(null);
          return;
        }
        reloadAfter = !result.queued;
        deleteQueued = result.queued;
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
        `${deletedTitle} removed${deleteQueued ? " on this device — sync pending hai" : " successfully"}.`,
        `${deletedTitle} hata diya gaya hai${deleteQueued ? " — sync pending hai" : ""}.`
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
