import {
  PRODUCT_CLASSIFICATIONS,
} from '../lib/pharmacyUtils';
import type { AuthenticatedUser } from '../types/auth';
import type {
  AlertAcknowledgment,
  AlertType,
  Medicine,
  MedicineFormValues,
  PaymentMethod,
  SaleRecord,
  StaffInvite,
  StaffMember,
  UserRole,
} from '../types/pharmacy';

const API_BASE = '/api/data';

async function authApiRequest<T>(path: string, payload: Record<string, string>): Promise<T> {
  const response = await fetch(`/api/auth${path}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  let result: { error?: string } & Record<string, unknown> = {};
  try {
    result = (await response.json()) as typeof result;
  } catch {
    if (response.ok) throw new Error('The authentication service returned an invalid response.');
  }
  if (!response.ok) {
    throw new Error(typeof result.error === 'string' ? result.error : 'Unable to complete the request.');
  }
  return result as T;
}

async function apiRequest<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: 'same-origin',
    headers: {
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    },
  });

  if (!response.ok) {
    let message = `Request failed (${response.status}).`;
    try {
      const payload = (await response.json()) as { error?: unknown };
      if (typeof payload.error === 'string') message = payload.error;
    } catch {
      // Keep the HTTP status message when the server does not return JSON.
    }
    throw new Error(message);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

function subscribe<T>(path: string, key: string, onData: (data: T[]) => void): () => void {
  let stopped = false;
  let inFlight = false;
  const poll = async () => {
    if (stopped || inFlight) return;
    inFlight = true;
    try {
      const payload = await apiRequest<Record<string, T[]>>(path);
      if (!stopped) onData(payload[key] || []);
    } catch (error) {
      if (!stopped) console.error(`Unable to load ${path}:`, error);
    } finally {
      inFlight = false;
    }
  };

  void poll();
  const intervalId = window.setInterval(() => void poll(), 5000);
  return () => {
    stopped = true;
    window.clearInterval(intervalId);
  };
}

export async function ensureStaffProfile(user: AuthenticatedUser): Promise<StaffMember> {
  const payload = await apiRequest<{ profile: StaffMember }>('/profile/ensure', {
    method: 'POST',
  });
  if (payload.profile.uid !== user.uid) {
    throw new Error('The server returned a staff profile for a different account.');
  }
  return payload.profile;
}

export async function getCurrentUser(): Promise<AuthenticatedUser | null> {
  const response = await fetch('/api/auth/session', {
    credentials: 'same-origin',
  });
  if (!response.ok) {
    if (response.status === 401) return null;
    throw new Error('Unable to check the current sign-in session.');
  }
  const payload = (await response.json()) as { user: AuthenticatedUser | null };
  return payload.user;
}

export async function signOut(): Promise<void> {
  const response = await fetch('/api/auth/logout', {
    method: 'POST',
    credentials: 'same-origin',
  });
  if (!response.ok) throw new Error('Unable to sign out. Please try again.');
}

export async function changePassword(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ message: string }> {
  return authApiRequest('/password/change', input);
}

export async function requestPasswordReset(email: string): Promise<{ message: string }> {
  return authApiRequest('/password-reset/request', { email: email.trim() });
}

export function subscribeMedicines(onData: (medicines: Medicine[]) => void): () => void {
  return subscribe('/medicines', 'medicines', onData);
}

export function subscribeSales(
  _role: UserRole,
  _uid: string,
  onData: (sales: SaleRecord[]) => void
): () => void {
  return subscribe('/sales', 'sales', onData);
}

export function subscribeAlertAcks(
  onData: (acks: AlertAcknowledgment[]) => void
): () => void {
  return subscribe('/alert-acks', 'acks', onData);
}

export function subscribeStaffDirectory(
  onData: (staff: StaffMember[]) => void
): () => void {
  return subscribe('/staff', 'staff', onData);
}

export function subscribeStaffInvites(
  onData: (invites: StaffInvite[]) => void
): () => void {
  return subscribe('/staff-invites', 'invites', onData);
}

function sanitizeMedicinePayload(values: MedicineFormValues) {
  const classification = PRODUCT_CLASSIFICATIONS.includes(values.productClassification)
    ? values.productClassification
    : values.requiresPrescription
      ? 'Branded (Rx)'
      : 'Over-the-Counter (OTC)';

  return {
    name: values.name.trim().slice(0, 120),
    brand: (values.brand ?? '').trim().slice(0, 100),
    genericName: values.genericName.trim().slice(0, 120),
    sku: values.sku.trim().toUpperCase().slice(0, 40),
    category: values.category.trim().slice(0, 60),
    productClassification: classification,
    dosageForm: values.dosageForm,
    strength: values.strength.trim().slice(0, 40),
    batchNumber: values.batchNumber.trim().toUpperCase().slice(0, 50),
    manufacturer: values.manufacturer.trim().slice(0, 100),
    storageLocation: values.storageLocation.trim().slice(0, 40),
    quantity: Math.max(0, Math.min(1000000, Math.round(Number(values.quantity) || 0))),
    boxCount: Math.max(0, Math.min(100000, Math.round(Number(values.boxCount ?? 0) || 0))),
    banigPerBox: Math.max(1, Math.min(1000, Math.round(Number(values.banigPerBox ?? 1) || 1))),
    pcsPerBanig: Math.max(1, Math.min(1000, Math.round(Number(values.pcsPerBanig ?? 1) || 1))),
    minStockLevel: Math.max(0, Math.min(100000, Math.round(Number(values.minStockLevel) || 0))),
    costPrice: Math.max(0, Math.min(1000000, Number(Number(values.costPrice).toFixed(2)) || 0)),
    sellingPrice: Math.max(0, Math.min(1000000, Number(Number(values.sellingPrice).toFixed(2)) || 0)),
    expirationDate: values.expirationDate.trim().slice(0, 10),
    requiresPrescription: Boolean(values.requiresPrescription),
    ...(values.imageData !== undefined ? { imageData: values.imageData } : {}),
  };
}

export async function addMedicine(
  values: MedicineFormValues,
  _adminUid: string
): Promise<string> {
  const payload = await apiRequest<{ id: string }>('/medicines', {
    method: 'POST',
    body: JSON.stringify(sanitizeMedicinePayload(values)),
  });
  return payload.id;
}

export async function updateMedicine(
  medicineId: string,
  values: Partial<MedicineFormValues>
): Promise<void> {
  const updates: Record<string, unknown> = {};
  if (values.name !== undefined) updates.name = values.name.trim().slice(0, 120);
  if (values.brand !== undefined) updates.brand = values.brand.trim().slice(0, 100);
  if (values.genericName !== undefined) updates.genericName = values.genericName.trim().slice(0, 120);
  if (values.sku !== undefined) updates.sku = values.sku.trim().toUpperCase().slice(0, 40);
  if (values.category !== undefined) updates.category = values.category.trim().slice(0, 60);
  if (values.productClassification !== undefined) updates.productClassification = values.productClassification;
  if (values.dosageForm !== undefined) updates.dosageForm = values.dosageForm;
  if (values.strength !== undefined) updates.strength = values.strength.trim().slice(0, 40);
  if (values.batchNumber !== undefined) updates.batchNumber = values.batchNumber.trim().toUpperCase().slice(0, 50);
  if (values.manufacturer !== undefined) updates.manufacturer = values.manufacturer.trim().slice(0, 100);
  if (values.storageLocation !== undefined) updates.storageLocation = values.storageLocation.trim().slice(0, 40);
  if (values.quantity !== undefined) updates.quantity = Math.max(0, Math.min(1000000, Math.round(Number(values.quantity) || 0)));
  if (values.boxCount !== undefined) updates.boxCount = Math.max(0, Math.min(100000, Math.round(Number(values.boxCount) || 0)));
  if (values.banigPerBox !== undefined) updates.banigPerBox = Math.max(1, Math.min(1000, Math.round(Number(values.banigPerBox) || 1)));
  if (values.pcsPerBanig !== undefined) updates.pcsPerBanig = Math.max(1, Math.min(1000, Math.round(Number(values.pcsPerBanig) || 1)));
  if (values.minStockLevel !== undefined) updates.minStockLevel = Math.max(0, Math.min(100000, Math.round(Number(values.minStockLevel) || 0)));
  if (values.costPrice !== undefined) updates.costPrice = Math.max(0, Math.min(1000000, Number(Number(values.costPrice).toFixed(2)) || 0));
  if (values.sellingPrice !== undefined) updates.sellingPrice = Math.max(0, Math.min(1000000, Number(Number(values.sellingPrice).toFixed(2)) || 0));
  if (values.expirationDate !== undefined) updates.expirationDate = values.expirationDate.trim().slice(0, 10);
  if (values.requiresPrescription !== undefined) updates.requiresPrescription = Boolean(values.requiresPrescription);
  if (values.imageData !== undefined) updates.imageData = values.imageData;

  await apiRequest<void>(`/medicines/${encodeURIComponent(medicineId)}`, {
    method: 'PATCH',
    body: JSON.stringify(updates),
  });
}

export async function deleteMedicine(medicineId: string): Promise<void> {
  await apiRequest<void>(`/medicines/${encodeURIComponent(medicineId)}`, { method: 'DELETE' });
}

export interface CartCheckoutInput {
  cartItems: Array<{ medicineId: string; quantity: number }>;
  paymentMethod: PaymentMethod;
  amountTendered: number;
  customerLabel: string;
  sellerUid: string;
  sellerName: string;
}

export async function processSaleCheckout(input: CartCheckoutInput): Promise<SaleRecord> {
  const payload = await apiRequest<{ sale: SaleRecord }>('/sales/checkout', {
    method: 'POST',
    body: JSON.stringify({
      cartItems: input.cartItems,
      paymentMethod: input.paymentMethod,
      amountTendered: input.amountTendered,
      customerLabel: input.customerLabel,
    }),
  });
  return payload.sale;
}

export async function voidSale(saleId: string): Promise<void> {
  await apiRequest<void>(`/sales/${encodeURIComponent(saleId)}/void`, { method: 'POST' });
}

export async function acknowledgeAlert(params: {
  medicineId: string;
  alertType: AlertType;
  uid: string;
  name: string;
  note: string;
}): Promise<void> {
  await apiRequest<void>('/alert-acks', {
    method: 'POST',
    body: JSON.stringify({
      medicineId: params.medicineId,
      alertType: params.alertType,
      note: params.note,
    }),
  });
}

export async function clearAlertAck(ackId: string): Promise<void> {
  await apiRequest<void>(`/alert-acks/${encodeURIComponent(ackId)}`, { method: 'DELETE' });
}

export async function updateStaffMember(
  uid: string,
  updates: { role?: UserRole; active?: boolean; displayName?: string }
): Promise<void> {
  const payload: Record<string, unknown> = {};
  if (updates.role !== undefined) payload.role = updates.role;
  if (updates.active !== undefined) payload.active = updates.active;
  if (updates.displayName !== undefined) payload.displayName = updates.displayName.trim().slice(0, 100);
  await apiRequest<void>(`/staff/${encodeURIComponent(uid)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export async function inviteStaffMember(params: {
  email: string;
  displayName: string;
  role: UserRole;
  adminUid: string;
}): Promise<void> {
  const cleanEmail = params.email.trim().toLowerCase().slice(0, 200);
  await apiRequest<void>('/staff-invites', {
    method: 'POST',
    body: JSON.stringify({
      email: cleanEmail,
      displayName: (params.displayName || cleanEmail.split('@')[0]).trim().slice(0, 100),
      role: params.role,
    }),
  });
}

export async function deleteStaffInvite(inviteId: string): Promise<void> {
  await apiRequest<void>(`/staff-invites/${encodeURIComponent(inviteId)}`, { method: 'DELETE' });
}

export async function seedSampleData(_adminUid: string, _adminName: string): Promise<void> {
  await apiRequest<void>('/seed-sample-data', { method: 'POST' });
}
