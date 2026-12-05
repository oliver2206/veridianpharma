export type UserRole = 'admin' | 'seller';

export type DosageForm =
  | 'Tablet'
  | 'Capsule'
  | 'Syrup'
  | 'Injection'
  | 'Cream'
  | 'Inhaler'
  | 'Drops'
  | 'Other';

export type ProductClassification =
  | 'Branded (Rx)'
  | 'Generic (Rx)'
  | 'Over-the-Counter (OTC)'
  | 'Generic (OTC)'
  | 'Controlled / Regulated (S2)'
  | 'Vitamins & Supplements'
  | 'Medical Supply & Devices'
  | 'Herbal / Traditional';

export type PaymentMethod = 'Cash' | 'Card' | 'Insurance';

export type ExpiryStatus = 'expired' | 'critical' | 'expiring_soon' | 'warning' | 'nominal';

export type StockStatus = 'out_of_stock' | 'low_stock' | 'in_stock';

export type AlertType = 'expired' | 'expiring_soon' | 'low_stock' | 'out_of_stock';

export interface StaffMember {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  active: boolean;
  inviteId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StaffInvite {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  invitedBy: string;
  createdAt?: unknown;
}

export interface Medicine {
  id: string;
  name: string;
  brand?: string;
  genericName: string;
  sku: string;
  category: string;
  productClassification?: ProductClassification;
  dosageForm: DosageForm;
  strength: string;
  batchNumber: string;
  manufacturer: string;
  storageLocation: string;
  quantity: number;
  boxCount?: number;
  banigPerBox?: number;
  pcsPerBanig?: number;
  minStockLevel: number;
  costPrice: number;
  sellingPrice: number;
  expirationDate: string; // YYYY-MM-DD
  requiresPrescription: boolean;
  pharmacyBranch: 'main';
  createdBy: string;
  imageUrl?: string;
  imageData?: string;
  imageVersion?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MedicineFormValues {
  name: string;
  brand?: string;
  genericName: string;
  sku: string;
  category: string;
  productClassification: ProductClassification;
  dosageForm: DosageForm;
  strength: string;
  batchNumber: string;
  manufacturer: string;
  storageLocation: string;
  quantity: number;
  boxCount?: number;
  banigPerBox?: number;
  pcsPerBanig?: number;
  minStockLevel: number;
  costPrice: number;
  sellingPrice: number;
  expirationDate: string;
  requiresPrescription: boolean;
  imageData?: string;
}

export interface SaleItem {
  medicineId: string;
  medicineName: string;
  sku: string;
  batchNumber: string;
  quantity: number;
  unitCost: number;
  unitPrice: number;
  lineRevenue: number;
  lineProfit: number;
}

export interface SaleRecord {
  id: string;
  receiptNumber: string;
  pharmacyBranch: 'main';
  saleDate: string; // YYYY-MM-DD
  saleHour: number; // 0 - 23
  items: SaleItem[];
  itemCount: number;
  totalRevenue: number;
  totalCost: number;
  totalProfit: number;
  amountTendered?: number;
  changeDue?: number;
  paymentMethod: PaymentMethod;
  customerLabel: string;
  sellerUid: string;
  sellerName: string;
  status: 'completed' | 'voided';
  createdAt?: unknown;
}

export interface AlertAcknowledgment {
  id: string;
  medicineId: string;
  alertType: AlertType;
  pharmacyBranch: 'main';
  acknowledgedByUid: string;
  acknowledgedByName: string;
  note: string;
  createdAt?: unknown;
}

export interface ComputedAlert {
  key: string;
  medicine: Medicine;
  alertType: AlertType;
  severity: 'critical' | 'warning';
  title: string;
  detail: string;
  daysUntilExpiry: number;
  acknowledgedBy?: AlertAcknowledgment;
}

export interface DailyMetric {
  date: string;
  label: string;
  transactions: number;
  unitsSold: number;
  revenue: number;
  cost: number;
  profit: number;
  marginPct: number;
}

export interface HourlyMetric {
  hour: number;
  label: string;
  transactions: number;
  unitsSold: number;
  revenue: number;
  cost: number;
  profit: number;
}

export interface MedicationTrend {
  medicineId: string;
  medicineName: string;
  sku: string;
  unitsSold: number;
  revenue: number;
  profit: number;
  transactions: number;
  currentStock: number;
  expirationDate: string;
}
