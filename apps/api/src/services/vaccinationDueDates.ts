import { Batch, VaccinationTask } from "../models";
import { vaccinationDueDate } from "@broiler/shared";

/**
 * Guardrail: a vaccination task's dueDate is derived, never trusted
 * as stored. Placement day = Day 1, so due = placement + (age - 1).
 * Tasks created before this rule (placement + age, one day late) and
 * tasks whose flock placement date was later corrected are recomputed
 * from the batch placement date and persisted, so the Vaccinations
 * screen, dashboard, alerts and phone reminders all read the same
 * corrected date. Safe to call on every read: only rows that differ
 * are written.
 */
export async function recomputeVaccinationDueDates(
  taskQuery: Record<string, any> = {},
): Promise<number> {
  const tasks = await VaccinationTask.find(taskQuery);
  if (!tasks.length) return 0;

  const batchIds = Array.from(
    new Set(
      tasks
        .map((t: any) =>
          String(t.batchId?.id || t.batchId?._id || t.batchId || ""),
        )
        .filter(Boolean),
    ),
  );
  if (!batchIds.length) return 0;

  const batches = await Batch.find({ id: { $in: batchIds } });
  const placementByBatch = new Map<string, string>(
    (batches as any[]).map((b) => [
      String(b._id || b.id || ""),
      String(b.placementDate || "").slice(0, 10),
    ]),
  );

  let changed = 0;
  for (const task of tasks as any[]) {
    const batchId = String(
      task.batchId?.id || task.batchId?._id || task.batchId || "",
    );
    const due = vaccinationDueDate(
      placementByBatch.get(batchId),
      task.ageInDays,
    );
    if (due && String(task.dueDate || "").slice(0, 10) !== due) {
      task.dueDate = due;
      await task.save();
      changed += 1;
    }
  }
  return changed;
}
