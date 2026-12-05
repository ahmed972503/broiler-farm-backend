/**
 * Expense IDs created on the device before the server assigns a real ID
 * (`exp-<timestamp>`) and the seeded demo rows (`exp-w-<n>`).
 */
export function isLocalExpenseId(id?: string | null): boolean {
  return typeof id === "string" && /^exp(?:-w)?-\d+$/.test(id);
}

export function expenseItemId(item: any): string | undefined {
  return item?._id || item?.id;
}
