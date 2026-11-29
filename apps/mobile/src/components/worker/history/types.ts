export interface WorkerExpensePreset {
  label: string;
  labelUr: string;
  category: string;
  defaultDesc: string;
  defaultDescUr: string;
  icon: string;
  suggestedAmount: string;
}

export interface WorkerCategoryDetail {
  labelUr: string;
  labelEn: string;
  color: string;
  icon: string;
}

export interface WorkerExpenseItem {
  _id?: string;
  id?: string;
  category: string;
  amount: number | string;
  description?: string;
  paidTo?: string;
  paymentMethod?: string;
  date?: string;
  formattedDate?: string;
  loggedBy?: string;
}
