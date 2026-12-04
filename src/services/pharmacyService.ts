import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  createEntityId,
  getDaysUntilExpiry,
  getLocalDateString,
  PRODUCT_CLASSIFICATIONS,
  sanitizeId,
} from '../lib/pharmacyUtils';
import { getSeedMedicines, getSeedSales } from '../lib/seedData';
import {
  AlertAcknowledgment,
  AlertType,
  Medicine,
  MedicineFormValues,
  PaymentMethod,
  SaleItem,
  SaleRecord,
  StaffInvite,
  StaffMember,
  UserRole,
} from '../types/pharmacy';

const BOOTSTRAPPED_ADMIN_EMAIL = 'barbiebarn77@gmail.com';

export async function ensureStaffProfile(user: User): Promise<StaffMember> {
  const path = `staff/${user.uid}`;
  const staffRef = doc(db, 'staff', user.uid);

  let existingSnap;
  try {
    existingSnap = await getDoc(staffRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }

  if (existingSnap.exists()) {
    return existingSnap.data() as StaffMember;
  }

  const email = (user.email || '').trim().toLowerCase();
  const displayName = (user.displayName || email.split('@')[0] || 'Pharmacy Staff').slice(0, 100);

  let assignedRole: UserRole = email === BOOTSTRAPPED_ADMIN_EMAIL ? 'admin' : 'seller';
  let inviteId: string | undefined;

  if (assignedRole !== 'admin' && email) {
    try {
      const inviteQuery = query(collection(db, 'staffInvites'), where('email', '==', email));
      const inviteSnap = await getDocs(inviteQuery);
      if (!inviteSnap.empty) {
        const firstDoc = inviteSnap.docs[0];
        const inviteData = firstDoc.data() as StaffInvite;
        if (inviteData.role === 'admin' || inviteData.role === 'seller') {
          assignedRole = inviteData.role;
          inviteId = firstDoc.id;
        }
      }
    } catch {
      // Fall back to default seller role if no invite is accessible
    }
  }

  const profile: Record<string, unknown> = {
    uid: user.uid,
    email: email || `${user.uid}@pharmacy.local`,
    displayName,
    role: assignedRole,
    active: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (inviteId) {
    profile.inviteId = sanitizeId(inviteId);
  }

  try {
    await setDoc(staffRef, profile);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }

  return {
    uid: user.uid,
    email: profile.email as string,
    displayName,
    role: assignedRole,
    active: true,
    ...(inviteId ? { inviteId } : {}),
  };
}

export function subscribeMedicines(
  onData: (medicines: Medicine[]) => void
): () => void {
  const q = query(collection(db, 'medicines'), where('pharmacyBranch', '==', 'main'));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as Medicine);
      list.sort((a, b) => a.name.localeCompare(b.name));
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'medicines')
  );
}

export function subscribeSales(
  role: UserRole,
  uid: string,
  onData: (sales: SaleRecord[]) => void
): () => void {
  const q =
    role === 'admin'
      ? query(collection(db, 'sales'), where('pharmacyBranch', '==', 'main'))
      : query(collection(db, 'sales'), where('sellerUid', '==', uid));

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as SaleRecord);
      list.sort((a, b) => {
        if (a.saleDate !== b.saleDate) {
          return b.saleDate.localeCompare(a.saleDate);
        }
        if (a.saleHour !== b.saleHour) {
          return b.saleHour - a.saleHour;
        }
        return b.receiptNumber.localeCompare(a.receiptNumber);
      });
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'sales')
  );
}

export function subscribeAlertAcks(
  onData: (acks: AlertAcknowledgment[]) => void
): () => void {
  const q = query(collection(db, 'alertAcks'), where('pharmacyBranch', '==', 'main'));
  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<AlertAcknowledgment, 'id'>),
      }));
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'alertAcks')
  );
}

export function subscribeStaffDirectory(
  onData: (staff: StaffMember[]) => void
): () => void {
  return onSnapshot(
    collection(db, 'staff'),
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as StaffMember);
      list.sort((a, b) => a.displayName.localeCompare(b.displayName));
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'staff')
  );
}

export function subscribeStaffInvites(
  onData: (invites: StaffInvite[]) => void
): () => void {
  return onSnapshot(
    collection(db, 'staffInvites'),
    (snapshot) => {
      const list = snapshot.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<StaffInvite, 'id'>),
      }));
      onData(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'staffInvites')
  );
}

function sanitizeMedicinePayload(values: MedicineFormValues) {
  const classification = PRODUCT_CLASSIFICATIONS.includes(values.productClassification)
    ? values.productClassification
    : values.requiresPrescription
    ? 'Branded (Rx)'
    : 'Over-the-Counter (OTC)';

  return {
    name: values.name.trim().slice(0, 120),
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
  };
}

export async function addMedicine(values: MedicineFormValues, adminUid: string): Promise<string> {
  const id = createEntityId('med');
  const clean = sanitizeMedicinePayload(values);
  const path = `medicines/${id}`;

  try {
    await setDoc(doc(db, 'medicines', id), {
      id,
      ...clean,
      pharmacyBranch: 'main',
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }

  return id;
}

export async function updateMedicine(
  medicineId: string,
  values: Partial<MedicineFormValues>
): Promise<void> {
  const path = `medicines/${medicineId}`;
  const updates: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (values.name !== undefined) updates.name = values.name.trim().slice(0, 120);
  if (values.genericName !== undefined) updates.genericName = values.genericName.trim().slice(0, 120);
  if (values.sku !== undefined) updates.sku = values.sku.trim().toUpperCase().slice(0, 40);
  if (values.category !== undefined) updates.category = values.category.trim().slice(0, 60);
  if (
    values.productClassification !== undefined &&
    PRODUCT_CLASSIFICATIONS.includes(values.productClassification)
  ) {
    updates.productClassification = values.productClassification;
  }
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

  try {
    await updateDoc(doc(db, 'medicines', medicineId), updates);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteMedicine(medicineId: string): Promise<void> {
  const path = `medicines/${medicineId}`;
  try {
    await deleteDoc(doc(db, 'medicines', medicineId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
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
  if (input.cartItems.length === 0 || input.cartItems.length > 25) {
    throw new Error('Checkout requires between 1 and 25 distinct line items.');
  }

  const saleId = createEntityId('sale');
  const now = new Date();
  const saleDate = getLocalDateString(now);
  const saleHour = now.getHours();
  const receiptSuffix = String(now.getTime()).slice(-5);
  const receiptNumber = `VRX-${saleDate.replace(/-/g, '').slice(4)}-${receiptSuffix}`;

  let builtRecord: SaleRecord | null = null;

  try {
    await runTransaction(db, async (tx) => {
      const medSnapshots = [];
      for (const item of input.cartItems) {
        const medRef = doc(db, 'medicines', item.medicineId);
        const snap = await tx.get(medRef);
        if (!snap.exists()) {
          throw new Error(`Medicine record ${item.medicineId} was not found.`);
        }
        medSnapshots.push({ ref: medRef, med: snap.data() as Medicine, requestedQty: item.quantity });
      }

      const saleItems: SaleItem[] = [];
      let itemCount = 0;
      let totalRevenue = 0;
      let totalCost = 0;

      for (const entry of medSnapshots) {
        const { med, requestedQty } = entry;
        if (getDaysUntilExpiry(med.expirationDate) < 0) {
          throw new Error(`${med.name} (${med.batchNumber}) is expired and cannot be dispensed.`);
        }
        if (requestedQty < 1 || requestedQty > med.quantity) {
          throw new Error(`Insufficient stock for ${med.name}. Available: ${med.quantity}.`);
        }

        const lineRevenue = Number((med.sellingPrice * requestedQty).toFixed(2));
        const lineCost = Number((med.costPrice * requestedQty).toFixed(2));
        const lineProfit = Number((lineRevenue - lineCost).toFixed(2));

        saleItems.push({
          medicineId: med.id,
          medicineName: med.name.slice(0, 120),
          sku: med.sku.slice(0, 40),
          batchNumber: med.batchNumber.slice(0, 50),
          quantity: requestedQty,
          unitCost: med.costPrice,
          unitPrice: med.sellingPrice,
          lineRevenue,
          lineProfit,
        });

        itemCount += requestedQty;
        totalRevenue += lineRevenue;
        totalCost += lineCost;

        tx.update(entry.ref, {
          quantity: med.quantity - requestedQty,
          updatedAt: serverTimestamp(),
        });
      }

      totalRevenue = Number(totalRevenue.toFixed(2));
      totalCost = Number(totalCost.toFixed(2));
      const totalProfit = Number((totalRevenue - totalCost).toFixed(2));

      const tendered = Number(
        (input.amountTendered > 0 || input.paymentMethod === 'Cash'
          ? input.amountTendered
          : totalRevenue
        ).toFixed(2)
      );
      if (tendered < totalRevenue) {
        throw new Error(
          `Payment amount (${tendered.toFixed(2)}) is less than total due (${totalRevenue.toFixed(2)}).`
        );
      }
      const changeDue = Number(Math.max(0, tendered - totalRevenue).toFixed(2));

      const cleanCustomer = (input.customerLabel || 'Walk-in Customer').trim().slice(0, 80) || 'Walk-in Customer';
      const cleanSellerName = (input.sellerName || 'Staff').trim().slice(0, 100) || 'Staff';

      const payload = {
        id: saleId,
        receiptNumber,
        pharmacyBranch: 'main' as const,
        saleDate,
        saleHour,
        items: saleItems,
        itemCount,
        totalRevenue,
        totalCost,
        totalProfit,
        amountTendered: tendered,
        changeDue,
        paymentMethod: input.paymentMethod,
        customerLabel: cleanCustomer,
        sellerUid: input.sellerUid,
        sellerName: cleanSellerName,
        status: 'completed' as const,
        createdAt: serverTimestamp(),
      };

      tx.set(doc(db, 'sales', saleId), payload);
      builtRecord = payload;
    });
  } catch (err) {
    if (err instanceof Error && (err.message.includes('Insufficient stock') || err.message.includes('expired') || err.message.includes('not found'))) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `sales/${saleId}`);
  }

  if (!builtRecord) {
    throw new Error('Transaction did not complete.');
  }
  return builtRecord;
}

export async function voidSale(saleId: string): Promise<void> {
  const path = `sales/${saleId}`;
  try {
    await updateDoc(doc(db, 'sales', saleId), {
      status: 'voided',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function acknowledgeAlert(params: {
  medicineId: string;
  alertType: AlertType;
  uid: string;
  name: string;
  note: string;
}): Promise<void> {
  const ackId = sanitizeId(`ack_${params.medicineId}_${params.alertType}`);
  const path = `alertAcks/${ackId}`;
  try {
    await setDoc(doc(db, 'alertAcks', ackId), {
      medicineId: params.medicineId,
      alertType: params.alertType,
      pharmacyBranch: 'main',
      acknowledgedByUid: params.uid,
      acknowledgedByName: (params.name || 'Staff').trim().slice(0, 100),
      note: (params.note || 'Reviewed by pharmacy staff').trim().slice(0, 200),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function clearAlertAck(ackId: string): Promise<void> {
  const path = `alertAcks/${ackId}`;
  try {
    await deleteDoc(doc(db, 'alertAcks', ackId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function updateStaffMember(
  uid: string,
  updates: { role?: UserRole; active?: boolean; displayName?: string }
): Promise<void> {
  const path = `staff/${uid}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.role !== undefined) payload.role = updates.role;
  if (updates.active !== undefined) payload.active = updates.active;
  if (updates.displayName !== undefined) payload.displayName = updates.displayName.trim().slice(0, 100);

  try {
    await updateDoc(doc(db, 'staff', uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function inviteStaffMember(params: {
  email: string;
  displayName: string;
  role: UserRole;
  adminUid: string;
}): Promise<void> {
  const cleanEmail = params.email.trim().toLowerCase().slice(0, 200);
  const inviteId = sanitizeId(`inv_${cleanEmail.replace(/[@.]/g, '_')}`);
  const path = `staffInvites/${inviteId}`;
  try {
    await setDoc(doc(db, 'staffInvites', inviteId), {
      email: cleanEmail,
      displayName: (params.displayName || cleanEmail.split('@')[0]).trim().slice(0, 100),
      role: params.role,
      invitedBy: params.adminUid,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteStaffInvite(inviteId: string): Promise<void> {
  const path = `staffInvites/${inviteId}`;
  try {
    await deleteDoc(doc(db, 'staffInvites', inviteId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function seedSampleData(adminUid: string, adminName: string): Promise<void> {
  const today = new Date();
  const meds = getSeedMedicines(today);
  const sales = getSeedSales(meds, today);

  try {
    const batch = writeBatch(db);
    for (const m of meds) {
      const { id, ...rest } = m;
      batch.set(doc(db, 'medicines', id), {
        id,
        ...rest,
        pharmacyBranch: 'main',
        createdBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const s of sales) {
      batch.set(doc(db, 'sales', s.id), {
        ...s,
        pharmacyBranch: 'main',
        sellerUid: adminUid,
        sellerName: adminName.slice(0, 100),
        status: 'completed',
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'medicines/seed');
  }
}
