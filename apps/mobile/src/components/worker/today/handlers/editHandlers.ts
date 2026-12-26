import { useState } from "react";
import { Alert, Linking } from "react-native";
import {
  FeedEntry,
  ChoozaEntry,
  DoctorContactItem,
  MedicalGuideItem,
} from "../types";
import {
  formattedDateToISO,
  toDateKey,
  isChoozaEntryLocked,
  isFeedEntryEditLocked,
  feedShiftLocks,
} from "../helpers";
import { pushDailyRecordUpdate, ServerSyncContext } from "./serverSync";
import { FeedBrandItem } from "../../../../services/feedBrandService";
import { showToast } from "../../../../store/useToastStore";
import { showDialog } from "../../../ui/AppDialog";

export interface UseEditHandlersParams {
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
  feedBrandsList: FeedBrandItem[];
  /** Server wiring for edit (flag 7); without it edits stay local-only. */
  serverSync?: ServerSyncContext;
  reloadRecords?: () => Promise<void>;
}

export function useEditHandlers({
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
  feedBrandsList,
  serverSync,
  reloadRecords,
}: UseEditHandlersParams) {
  const showLocked = (section: "feed" | "chooza") =>
    showToast({
      type: "warning",
      title: tx("Entry Locked", "Entry Lock Hai"),
      message:
        section === "chooza"
          ? tx(
              "This chooza entry is saved and locked. It cannot be edited.",
              "Ye chooza entry save ho chuki hai aur lock hai. Edit nahi ho sakti.",
            )
          : tx(
              "This feed entry is saved and locked. It cannot be edited.",
              "Ye feed entry save ho chuki hai aur lock hai. Edit nahi ho sakti.",
            ),
    });
  // Section 1: Edit Feed State
  const [editFeedTarget, setEditFeedTarget] = useState<FeedEntry | null>(null);
  const [editFeedDate, setEditFeedDate] = useState("");
  const [editFeedDateISO, setEditFeedDateISO] = useState("");
  const [editFeedDay, setEditFeedDay] = useState("");
  const [editFeedSfOpen, setEditFeedSfOpen] = useState("");
  const [editFeedDayUsed, setEditFeedDayUsed] = useState("");
  const [editFeedNightUsed, setEditFeedNightUsed] = useState("");
  const [editFeedReceivedBags, setEditFeedReceivedBags] = useState("");
  const [editFeedReceivedBrand, setEditFeedReceivedBrand] = useState("");
  const [editFeedRemarks, setEditFeedRemarks] = useState("");
  const [showEditFeedBrandDropdown, setShowEditFeedBrandDropdown] = useState(false);

  // Section 2: Edit Chooza State
  const [editChoozaTarget, setEditChoozaTarget] = useState<ChoozaEntry | null>(null);
  const [editChoozaDate, setEditChoozaDate] = useState("");
  const [editChoozaDateISO, setEditChoozaDateISO] = useState("");
  const [editChoozaDay, setEditChoozaDay] = useState("");
  const [editChoozaPlaced, setEditChoozaPlaced] = useState("");
  const [editChoozaMortDay, setEditChoozaMortDay] = useState("");
  const [editChoozaMortNight, setEditChoozaMortNight] = useState("");
  const [editChoozaCulls, setEditChoozaCulls] = useState("");
  const [editChoozaReason, setEditChoozaReason] = useState("Normal");
  const [showEditReasonList, setShowEditReasonList] = useState(false);

  // Section 3: Edit Doctor Contact State
  const [editDoctorTarget, setEditDoctorTarget] = useState<DoctorContactItem | null>(null);
  const [editDocName, setEditDocName] = useState("");
  const [editDocPhone, setEditDocPhone] = useState("");
  const [editDocSpec, setEditDocSpec] = useState("");
  const [editDocHours, setEditDocHours] = useState("");

  // Section 3: Edit Medicine Guide State
  const [editMedicineTarget, setEditMedicineTarget] = useState<MedicalGuideItem | null>(null);
  const [editMedDisease, setEditMedDisease] = useState("");
  const [editMedSolution, setEditMedSolution] = useState("");
  const [editMedDosage, setEditMedDosage] = useState("");
  const [editMedDoctorName, setEditMedDoctorName] = useState("");
  const [editMedDoctorPhone, setEditMedDoctorPhone] = useState("");

  // 1. Edit Feed Row Handlers
  const handleOpenEditFeed = (item: FeedEntry) => {
    // Same-day section lock: both shifts saved = not editable.
    if (isFeedEntryEditLocked(item)) {
      showLocked("feed");
      return;
    }
    setEditFeedTarget(item);
    setShowEditFeedBrandDropdown(false);
    setEditFeedDate(item.date);
    setEditFeedDateISO(formattedDateToISO(item.date));
    setEditFeedDay(`${item.dayNumber}`);
    setEditFeedSfOpen(`${item.sfOpen}`);
    setEditFeedDayUsed(`${item.feedDay}`);
    setEditFeedNightUsed(`${item.feedNight}`);
    setEditFeedReceivedBags(item.receivedBags > 0 ? `${item.receivedBags}` : "");
    setEditFeedReceivedBrand(item.receivedBrand !== "-" ? item.receivedBrand || "" : "");
    setEditFeedRemarks(item.remarks !== "-" ? item.remarks || "" : "");
  };

  const handleUpdateFeedRow = async () => {
    if (!editFeedTarget) return;
    const sfOpen = Math.max(0, parseInt(editFeedSfOpen, 10) || 0);
    const feedDay = Math.max(0, parseInt(editFeedDayUsed, 10) || 0);
    const feedNight = Math.max(0, parseInt(editFeedNightUsed, 10) || 0);
    const usedBags = feedDay + feedNight;
    const receivedBags = Math.max(0, parseInt(editFeedReceivedBags, 10) || 0);
    if (usedBags > sfOpen + receivedBags) {
      showDialog(
        tx("Feed Cannot Go Negative", "Feed Minus Nahi Ho Sakti"),
        tx(
          `Only ${sfOpen + receivedBags} bags available. You entered ${usedBags} used.`,
          `Sirf ${sfOpen + receivedBags} boriyan maujood hain. Aap ne ${usedBags} use ki.`,
        ),
      );
      return;
    }
    // Locked shift keeps its saved value; only the unlocked shift edits.
    const locks = feedShiftLocks(editFeedTarget);
    if (
      (locks.day && feedDay !== (Number(editFeedTarget.feedDay) || 0)) ||
      (locks.night && feedNight !== (Number(editFeedTarget.feedNight) || 0))
    ) {
      showLocked("feed");
      return;
    }
    const remainingBags = Math.max(0, sfOpen + receivedBags - usedBags);
    const entryDate = toDateKey(editFeedTarget.date);

    let reloadAfter = false;
    if (serverSync) {
      // Full payload (both sections): the update schema fills defaults
      // for omitted fields, so omitting chooza values would zero them.
      const sameDayChooza = choozaLog.find(
        (c) => toDateKey(c.date) === entryDate,
      );
      const result = await pushDailyRecordUpdate(serverSync, editFeedTarget.id, {
        date: entryDate,
        entrySection: "feed",
        openingFeedStockBags: sfOpen,
        feedUsedDayShiftBags: feedDay,
        feedUsedNightShiftBags: feedNight,
        feedUsedBags: usedBags,
        feedReceivedBags: receivedBags,
        feedTransferredOutBags: Number(editFeedTarget.transferredOutBags) || 0,
        closingFeedStockBags: remainingBags,
        feedRemarks: editFeedRemarks.trim() || "-",
        mortalityDayShift: Number(sameDayChooza?.mortDay) || 0,
        mortalityNightShift: Number(sameDayChooza?.mortNight) || 0,
        mortalityCount: Number(sameDayChooza?.totalMort24h) || 0,
        culls: Number(sameDayChooza?.culls) || 0,
        openingBirds: Number(sameDayChooza?.chicksPlaced) || undefined,
      });
      if (!result.ok) {
        if (result.locked) showLocked("feed");
        else
          showToast({
            type: "error",
            title: tx("Update Failed", "Update Nahi Hua"),
            message: result.error,
          });
        if (result.locked) reloadRecords?.().catch(() => {});
        return;
      }
      reloadAfter = !result.queued;
    }

    const updated = feedLog.map((item) =>
      item.id === editFeedTarget.id
        ? {
            ...item,
            date: item.date,
            dayNumber: item.dayNumber,
            sfOpen,
            feedDay,
            feedNight,
            usedBags,
            receivedBags,
            receivedBrand: editFeedReceivedBrand.trim() || "-",
            remainingBags,
            remarks: editFeedRemarks.trim() || "-",
          }
        : item
    );
    await saveAndPersistFeedLog(updated);
    if (reloadAfter) reloadRecords?.().catch(() => {});
    if (updated[0]?.remainingBags !== undefined) {
      setFeedSfOpen(`${updated[0].remainingBags}`);
    }
    setEditFeedTarget(null);
    showToast({
      type: "success",
      title: tx("Record Updated!", "Record Update Ho Gaya!"),
      message: tx(
        "Feed record updated successfully.",
        "Feed ka record kamyabi se update ho gaya hai."
      ),
    });
  };

  // 2. Edit Chooza Row Handlers
  const handleOpenEditChooza = (item: ChoozaEntry) => {
    if (isChoozaEntryLocked(item)) {
      showLocked("chooza");
      return;
    }
    setEditChoozaTarget(item);
    setShowEditReasonList(false);
    setEditChoozaDate(item.date);
    setEditChoozaDateISO(formattedDateToISO(item.date));
    setEditChoozaDay(`${item.dayNumber}`);
    setEditChoozaPlaced(`${item.chicksPlaced}`);
    setEditChoozaMortDay(`${item.mortDay}`);
    setEditChoozaMortNight(`${item.mortNight}`);
    setEditChoozaCulls(item.culls !== "-" ? `${item.culls || ""}` : "");
    setEditChoozaReason(item.deathReason || "Normal");
  };

  const handleUpdateChoozaRow = async () => {
    if (!editChoozaTarget) return;
    const chicksPlaced = parseInt(editChoozaPlaced, 10) || 0;
    const mortDay = parseInt(editChoozaMortDay, 10) || 0;
    const mortNight = parseInt(editChoozaMortNight, 10) || 0;
    const totalMort24h = mortDay + mortNight;
    if (isChoozaEntryLocked(editChoozaTarget)) {
      showLocked("chooza");
      return;
    }
    const remainingBirds = Math.max(0, chicksPlaced - totalMort24h);
    const entryDate = toDateKey(editChoozaTarget.date);
    const cullsNum = parseInt(editChoozaCulls, 10) || 0;

    let reloadAfter = false;
    if (serverSync) {
      const sameDayFeed = feedLog.find(
        (f) => toDateKey(f.date) === entryDate,
      );
      const result = await pushDailyRecordUpdate(serverSync, editChoozaTarget.id, {
        date: entryDate,
        entrySection: "chooza",
        mortalityDayShift: mortDay,
        mortalityNightShift: mortNight,
        mortalityCount: totalMort24h,
        culls: cullsNum,
        openingBirds: chicksPlaced,
        deathReason: editChoozaReason.trim() || "Normal",
        openingFeedStockBags: Number(sameDayFeed?.sfOpen) || 0,
        feedUsedDayShiftBags: Number(sameDayFeed?.feedDay) || 0,
        feedUsedNightShiftBags: Number(sameDayFeed?.feedNight) || 0,
        feedUsedBags: Number(sameDayFeed?.usedBags) || 0,
        feedReceivedBags: Number(sameDayFeed?.receivedBags) || 0,
        feedTransferredOutBags: Number(sameDayFeed?.transferredOutBags) || 0,
        closingFeedStockBags: Number(sameDayFeed?.remainingBags) || 0,
      });
      if (!result.ok) {
        if (result.locked) showLocked("chooza");
        else
          showToast({
            type: "error",
            title: tx("Update Failed", "Update Nahi Hua"),
            message: result.error,
          });
        if (result.locked) reloadRecords?.().catch(() => {});
        return;
      }
      reloadAfter = !result.queued;
    }

    const updated = choozaLog.map((item) =>
      item.id === editChoozaTarget.id
        ? {
            ...item,
            date: item.date,
            dayNumber: item.dayNumber,
            chicksPlaced,
            mortDay,
            mortNight,
            totalMort24h,
            culls: editChoozaCulls.trim() || "-",
            deathReason: editChoozaReason.trim() || "Normal",
            remainingBirds,
          }
        : item
    );
    await saveAndPersistChoozaLog(updated);
    if (reloadAfter) reloadRecords?.().catch(() => {});
    if (updated[0]?.remainingBirds !== undefined) {
      setChoozaStartingBirds(`${updated[0].remainingBirds}`);
    }
    setEditChoozaTarget(null);
    showToast({
      type: "success",
      title: tx("Record Updated!", "Record Update Ho Gaya!"),
      message: tx(
        "Chick record updated successfully.",
        "Chooza ka record kamyabi se update ho gaya hai."
      ),
    });
  };

  // 3. Edit Doctor Contact Handlers
  const handleOpenEditDoctor = (doc: DoctorContactItem) => {
    setEditDoctorTarget(doc);
    setEditDocName(doc.name);
    setEditDocPhone(doc.phone);
    setEditDocSpec(doc.specialization);
    setEditDocHours(doc.availableHours);
  };

  const handleUpdateDoctorContact = async () => {
    if (!editDoctorTarget) return;
    if (!editDocName.trim() || !editDocPhone.trim()) {
      showToast({
        type: "warning",
        title: tx("Enter Doctor Info", "Doctor Ki Maloomat Likhein"),
        message: tx(
          "Name and phone number are required.",
          "Doctor ka naam aur phone number likhna zaroori hai."
        ),
      });
      return;
    }
    const updated = doctorsList.map((doc) =>
      doc.id === editDoctorTarget.id
        ? {
            ...doc,
            name: editDocName.trim(),
            phone: editDocPhone.trim(),
            specialization: editDocSpec.trim() || doc.specialization,
            availableHours: editDocHours.trim() || doc.availableHours,
          }
        : doc
    );
    await saveAndPersistDoctorsList(updated);
    setEditDoctorTarget(null);
    showToast({
      type: "success",
      title: tx("Doctor Updated!", "Doctor Update Ho Gaya!"),
      message: tx(
        "Doctor details updated successfully.",
        "Doctor ki maloomat kamyabi se update ho gayi hai."
      ),
    });
  };

  // 4. Edit Medicine Guide Handlers
  const handleOpenEditMedicine = (med: MedicalGuideItem) => {
    setEditMedicineTarget(med);
    setEditMedDisease(med.diseaseName);
    setEditMedSolution(med.medicineSolution);
    setEditMedDosage(med.instructions);
    setEditMedDoctorName(med.doctorName);
    setEditMedDoctorPhone(med.doctorPhone);
  };

  const handleUpdateMedicineGuide = async () => {
    if (!editMedicineTarget) return;
    if (!editMedDisease.trim() || !editMedSolution.trim()) {
      showToast({
        type: "warning",
        title: tx("Enter Medicine Info", "Dawaai Ki Maloomat Likhein"),
        message: tx(
          "Disease and medicine solution are required.",
          "Bimari aur dawaai ka solution zaroori hain."
        ),
      });
      return;
    }
    const updated = medicalList.map((med) =>
      med.id === editMedicineTarget.id
        ? {
            ...med,
            diseaseName: editMedDisease.trim(),
            medicineSolution: editMedSolution.trim(),
            instructions: editMedDosage.trim() || med.instructions,
            doctorName: editMedDoctorName.trim() || med.doctorName,
            doctorPhone: editMedDoctorPhone.trim() || med.doctorPhone,
          }
        : med
    );
    await saveAndPersistMedicalList(updated);
    setEditMedicineTarget(null);
    showToast({
      type: "success",
      title: tx("Medicine Guide Updated!", "Dawaai Guide Update Ho Gayi!"),
      message: tx(
        "Treatment guide updated successfully.",
        "Dawaai guide kamyabi se update ho gayi hai."
      ),
    });
  };

  const handleCallDoctor = (phone: string, doctorName: string) => {
    const cleanPhone = phone.replace(/[^0-9+]/g, "");
    if (!cleanPhone) {
      showDialog(
        tx("No Phone Number", "Number Maujood Nahi"),
        tx("Doctor phone number is not available.", "Doctor ka phone number darj nahi hai.")
      );
      return;
    }

    showDialog(
      tx("Call Doctor", "Doctor Ko Call Milayein"),
      tx(
        `Do you want to call ${doctorName} at ${phone}?`,
        `Kya aap ${doctorName} ko (${phone}) par call milana chahtay hain?`
      ),
      [
        { text: tx("Cancel", "Radd Karein"), style: "cancel" },
        {
          text: tx("Call Now", "Call Karein"),
          onPress: () => {
            Linking.openURL(`tel:${cleanPhone}`).catch(() => {
              showDialog(
                tx("Error", "Ghalti"),
                tx("Could not open phone dialer.", "Phone call dialer open nahi ho saka.")
              );
            });
          },
        },
      ]
    );
  };

  return {
    // Feed Edit State & Setters
    editFeedTarget,
    setEditFeedTarget,
    editFeedDate,
    setEditFeedDate,
    editFeedDateISO,
    setEditFeedDateISO,
    editFeedDay,
    setEditFeedDay,
    editFeedSfOpen,
    setEditFeedSfOpen,
    editFeedDayUsed,
    setEditFeedDayUsed,
    editFeedNightUsed,
    setEditFeedNightUsed,
    editFeedReceivedBags,
    setEditFeedReceivedBags,
    editFeedReceivedBrand,
    setEditFeedReceivedBrand,
    editFeedRemarks,
    setEditFeedRemarks,
    showEditFeedBrandDropdown,
    setShowEditFeedBrandDropdown,

    // Chooza Edit State & Setters
    editChoozaTarget,
    setEditChoozaTarget,
    editChoozaDate,
    setEditChoozaDate,
    editChoozaDateISO,
    setEditChoozaDateISO,
    editChoozaDay,
    setEditChoozaDay,
    editChoozaPlaced,
    setEditChoozaPlaced,
    editChoozaMortDay,
    setEditChoozaMortDay,
    editChoozaMortNight,
    setEditChoozaMortNight,
    editChoozaCulls,
    setEditChoozaCulls,
    editChoozaReason,
    setEditChoozaReason,
    showEditReasonList,
    setShowEditReasonList,

    // Doctor Edit State & Setters
    editDoctorTarget,
    setEditDoctorTarget,
    editDocName,
    setEditDocName,
    editDocPhone,
    setEditDocPhone,
    editDocSpec,
    setEditDocSpec,
    editDocHours,
    setEditDocHours,

    // Medicine Edit State & Setters
    editMedicineTarget,
    setEditMedicineTarget,
    editMedDisease,
    setEditMedDisease,
    editMedSolution,
    setEditMedSolution,
    editMedDosage,
    setEditMedDosage,
    editMedDoctorName,
    setEditMedDoctorName,
    editMedDoctorPhone,
    setEditMedDoctorPhone,

    // Edit Handlers
    handleOpenEditFeed,
    handleUpdateFeedRow,
    handleOpenEditChooza,
    handleUpdateChoozaRow,
    handleOpenEditDoctor,
    handleUpdateDoctorContact,
    handleOpenEditMedicine,
    handleUpdateMedicineGuide,
    handleCallDoctor,
  };
}
