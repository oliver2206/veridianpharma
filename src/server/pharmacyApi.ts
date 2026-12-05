import { Router, type ErrorRequestHandler, type Request, type RequestHandler } from 'express';
import type { Db, Document, Filter } from 'mongodb';
import {
  createEntityId,
  getDaysUntilExpiry,
  getLocalDateString,
  PRODUCT_CLASSIFICATIONS,
  sanitizeId,
} from '../lib/pharmacyUtils';
import { getSeedMedicines, getSeedSales } from '../lib/seedData';
import type {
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
import { decodeProductImageDataUrl } from './productImage';
import { createInventoryStore, type InventoryStore } from './inventoryStore';
import {
  ApiError,
  asyncHandler,
  createAuthMiddleware,
  createDatabaseSessionResolver,
  getBootstrapAdminEmail,
  loadActiveStaff,
  requireAdmin,
  validateRequestOrigin,
} from './auth';

const DOSAGE_FORMS = ['Tablet', 'Capsule', 'Syrup', 'Injection', 'Cream', 'Inhaler', 'Drops', 'Other'];
const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'Card', 'Insurance'];
const ALERT_TYPES: AlertType[] = ['expired', 'expiring_soon', 'low_stock', 'out_of_stock'];
const ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
type MongoDocument<T> = T & Document & { _id: string };

function objectBody(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new ApiError(400, 'A JSON object is required.');
  }
  return value as Record<string, unknown>;
}

function assertOnlyKeys(body: Record<string, unknown>, allowed: string[]): void {
  const unexpected = Object.keys(body).find((key) => !allowed.includes(key));
  if (unexpected) throw new ApiError(400, `Unexpected field: ${unexpected}.`);
}

function assertId(id: string): void {
  if (!ID_PATTERN.test(id)) throw new ApiError(400, 'The requested record ID is invalid.');
}

function readString(
  body: Record<string, unknown>,
  key: string,
  maxLength: number,
  required = true
): string | undefined {
  const value = body[key];
  if (value === undefined && !required) return undefined;
  if (typeof value !== 'string') throw new ApiError(400, `${key} must be a string.`);
  const clean = value.trim();
  if (clean.length > maxLength) throw new ApiError(400, `${key} is too long.`);
  if (required && !clean) throw new ApiError(400, `${key} cannot be empty.`);
  return clean;
}

function readNumber(
  body: Record<string, unknown>,
  key: string,
  min: number,
  max: number,
  integer = false,
  required = true
): number | undefined {
  const value = body[key];
  if (value === undefined && !required) return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new ApiError(400, `${key} must be a number.`);
  }
  if (value < min || value > max || (integer && !Number.isInteger(value))) {
    throw new ApiError(400, `${key} is outside the allowed range.`);
  }
  return value;
}

function readBoolean(
  body: Record<string, unknown>,
  key: string,
  required = true
): boolean | undefined {
  const value = body[key];
  if (value === undefined && !required) return undefined;
  if (typeof value !== 'boolean') throw new ApiError(400, `${key} must be a boolean.`);
  return value;
}

function readProductImageDataUrl(body: Record<string, unknown>, optional = false): string | undefined {
  const value = body.imageData;
  if (value === undefined && optional) return undefined;
  if (value === '') return '';
  if (typeof value !== 'string' || !decodeProductImageDataUrl(value)) {
    throw new ApiError(400, 'Product image must be a supported JPEG, PNG, or WebP under 700 KB.');
  }
  return value;
}

function sanitizeMedicineInput(body: Record<string, unknown>): Omit<MedicineFormValues, 'productClassification'> & {
  productClassification: MedicineFormValues['productClassification'];
} {
  const allowed = [
    'name', 'brand', 'genericName', 'sku', 'category', 'productClassification', 'dosageForm',
    'strength', 'batchNumber', 'manufacturer', 'storageLocation', 'quantity', 'boxCount',
    'banigPerBox', 'pcsPerBanig', 'minStockLevel', 'costPrice', 'sellingPrice',
    'expirationDate', 'requiresPrescription', 'imageData',
  ];
  assertOnlyKeys(body, allowed);

  const rawClassification = body.productClassification;
  const classification = PRODUCT_CLASSIFICATIONS.includes(rawClassification as MedicineFormValues['productClassification'])
    ? (rawClassification as MedicineFormValues['productClassification'])
    : body.requiresPrescription === true
      ? 'Branded (Rx)'
      : 'Over-the-Counter (OTC)';
  const dosageForm = readString(body, 'dosageForm', 20);
  if (!DOSAGE_FORMS.includes(dosageForm || '')) throw new ApiError(400, 'dosageForm is invalid.');
  const imageData = readProductImageDataUrl(body, true);

  return {
    name: readString(body, 'name', 120) || '',
    brand: readString(body, 'brand', 100, false) ?? '',
    genericName: readString(body, 'genericName', 120) || '',
    sku: (readString(body, 'sku', 40) || '').toUpperCase(),
    category: readString(body, 'category', 60) || '',
    productClassification: classification,
    dosageForm: dosageForm as MedicineFormValues['dosageForm'],
    strength: readString(body, 'strength', 40) || '',
    batchNumber: (readString(body, 'batchNumber', 50) || '').toUpperCase(),
    manufacturer: readString(body, 'manufacturer', 100) || '',
    storageLocation: readString(body, 'storageLocation', 40) || '',
    quantity: readNumber(body, 'quantity', 0, 1000000, true) || 0,
    boxCount: readNumber(body, 'boxCount', 0, 100000, true, false) ?? 0,
    banigPerBox: readNumber(body, 'banigPerBox', 1, 1000, true, false) ?? 1,
    pcsPerBanig: readNumber(body, 'pcsPerBanig', 1, 1000, true, false) ?? 1,
    minStockLevel: readNumber(body, 'minStockLevel', 0, 100000, true) || 0,
    costPrice: readNumber(body, 'costPrice', 0, 1000000) || 0,
    sellingPrice: readNumber(body, 'sellingPrice', 0, 1000000) || 0,
    expirationDate: readString(body, 'expirationDate', 10) || '',
    requiresPrescription: readBoolean(body, 'requiresPrescription') || false,
    ...(imageData !== undefined ? { imageData } : {}),
  };
}

function sanitizeMedicineUpdate(body: Record<string, unknown>): Record<string, unknown> {
  const fields: Record<string, [number, boolean?]> = {
    name: [120], brand: [100], genericName: [120], sku: [40], category: [60],
    strength: [40], batchNumber: [50], manufacturer: [100], storageLocation: [40],
    expirationDate: [10],
  };
  const allowed = [
    ...Object.keys(fields), 'productClassification', 'dosageForm', 'quantity', 'boxCount',
    'banigPerBox', 'pcsPerBanig', 'minStockLevel', 'costPrice', 'sellingPrice',
    'requiresPrescription', 'imageData',
  ];
  assertOnlyKeys(body, allowed);
  const updates: Record<string, unknown> = {};

  for (const [key, [maxLength]] of Object.entries(fields)) {
    if (body[key] !== undefined) {
      const value = readString(body, key, maxLength);
      updates[key] = key === 'sku' || key === 'batchNumber' ? value?.toUpperCase() : value;
    }
  }

  if (body.productClassification !== undefined) {
    if (!PRODUCT_CLASSIFICATIONS.includes(body.productClassification as MedicineFormValues['productClassification'])) {
      throw new ApiError(400, 'productClassification is invalid.');
    }
    updates.productClassification = body.productClassification;
  }
  if (body.dosageForm !== undefined) {
    const form = readString(body, 'dosageForm', 20);
    if (!DOSAGE_FORMS.includes(form || '')) throw new ApiError(400, 'dosageForm is invalid.');
    updates.dosageForm = form;
  }
  const numericFields: Record<string, [number, number, boolean]> = {
    quantity: [0, 1000000, true], boxCount: [0, 100000, true],
    banigPerBox: [1, 1000, true], pcsPerBanig: [1, 1000, true],
    minStockLevel: [0, 100000, true], costPrice: [0, 1000000, false],
    sellingPrice: [0, 1000000, false],
  };
  for (const [key, [min, max, integer]] of Object.entries(numericFields)) {
    if (body[key] !== undefined) updates[key] = readNumber(body, key, min, max, integer);
  }
  if (body.requiresPrescription !== undefined) {
    updates.requiresPrescription = readBoolean(body, 'requiresPrescription');
  }
  if (body.imageData !== undefined) {
    updates.imageData = readProductImageDataUrl(body);
  }
  if (Object.keys(updates).length === 0) throw new ApiError(400, 'At least one field is required.');
  return updates;
}

function errorMiddleware(logger: typeof console.error): ErrorRequestHandler {
  return (error: unknown, _req, res, _next) => {
    if (error instanceof ApiError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    logger('Pharmacy API request failed:', error);
    res.status(500).json({ error: 'The request could not be completed. Please try again.' });
  };
}

async function ensureStaffProfile(req: Request, database: Db): Promise<StaffMember> {
  const identity = req.identity;
  if (!identity) throw new ApiError(401, 'Sign in is required.');
  const staffCollection = database.collection<MongoDocument<StaffMember>>('staff');
  const existing = await staffCollection.findOne({ uid: identity.uid });
  if (existing) return existing;

  const email = (identity.email || '').trim().toLowerCase();
  const invite = email
    ? await database.collection<MongoDocument<StaffInvite>>('staffInvites').findOne({
        email,
        role: { $in: ['admin', 'seller'] },
      })
    : null;
  const role: UserRole =
    email === getBootstrapAdminEmail()
      ? 'admin'
      : invite?.role === 'admin' || invite?.role === 'seller'
        ? invite.role
        : 'seller';
  const displayName = (identity.name || email.split('@')[0] || 'Pharmacy Staff').slice(0, 100);
  const profile: MongoDocument<StaffMember> = {
    _id: identity.uid,
    uid: identity.uid,
    email: email || `${identity.uid}@pharmacy.local`,
    displayName,
    role,
    active: true,
    ...(invite ? { inviteId: sanitizeId(invite.id) } : {}),
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  try {
    await staffCollection.insertOne(profile);
    return profile;
  } catch (error) {
    if ((error as { code?: number }).code === 11000) {
      const concurrentProfile = await staffCollection.findOne({ uid: identity.uid });
      if (concurrentProfile) return concurrentProfile;
    }
    throw error;
  }
}

function buildSaleRecord(
  inventory: InventoryStore,
  body: Record<string, unknown>,
  seller: StaffMember
): SaleRecord {
  assertOnlyKeys(body, ['cartItems', 'paymentMethod', 'amountTendered', 'customerLabel']);
  const items = body.cartItems;
  if (!Array.isArray(items) || items.length < 1 || items.length > 25) {
    throw new ApiError(400, 'Checkout requires between 1 and 25 distinct line items.');
  }

  const cartItems = items.map((item) => {
    const entry = objectBody(item);
    assertOnlyKeys(entry, ['medicineId', 'quantity']);
    const medicineId = readString(entry, 'medicineId', 128) || '';
    assertId(medicineId);
    const quantity = readNumber(entry, 'quantity', 1, 10000, true) || 0;
    return { medicineId, quantity };
  });
  if (new Set(cartItems.map((item) => item.medicineId)).size !== cartItems.length) {
    throw new ApiError(400, 'Checkout line items must reference distinct medicines.');
  }

  const paymentMethod = body.paymentMethod;
  if (!PAYMENT_METHODS.includes(paymentMethod as PaymentMethod)) {
    throw new ApiError(400, 'Choose a valid payment method.');
  }
  const tenderInput = body.amountTendered;
  if (typeof tenderInput !== 'number' || !Number.isFinite(tenderInput) || tenderInput < 0) {
    throw new ApiError(400, 'amountTendered must be a non-negative number.');
  }

  const saleItems: SaleItem[] = [];
  let itemCount = 0;
  let totalRevenue = 0;
  let totalCost = 0;

  for (const item of cartItems) {
    const medicine = inventory.get(item.medicineId);
    if (!medicine) throw new ApiError(404, `Medicine record ${item.medicineId} was not found.`);
    if (getDaysUntilExpiry(medicine.expirationDate) < 0) {
      throw new ApiError(409, `${medicine.name} (${medicine.batchNumber}) is expired and cannot be dispensed.`);
    }
    if (item.quantity > medicine.quantity) {
      throw new ApiError(409, `Insufficient stock for ${medicine.name}. Available: ${medicine.quantity}.`);
    }

    const lineRevenue = Number((medicine.sellingPrice * item.quantity).toFixed(2));
    const lineCost = Number((medicine.costPrice * item.quantity).toFixed(2));
    saleItems.push({
      medicineId: medicine.id,
      medicineName: medicine.name.slice(0, 120),
      sku: medicine.sku.slice(0, 40),
      batchNumber: medicine.batchNumber.slice(0, 50),
      quantity: item.quantity,
      unitCost: medicine.costPrice,
      unitPrice: medicine.sellingPrice,
      lineRevenue,
      lineProfit: Number((lineRevenue - lineCost).toFixed(2)),
    });
    itemCount += item.quantity;
    totalRevenue += lineRevenue;
    totalCost += lineCost;
  }

  totalRevenue = Number(totalRevenue.toFixed(2));
  totalCost = Number(totalCost.toFixed(2));
  const totalProfit = Number((totalRevenue - totalCost).toFixed(2));
  if (itemCount > 10000 || totalRevenue > 10000000 || totalCost > 10000000 ||
    totalProfit < -1000000 || totalProfit > 10000000) {
    throw new ApiError(400, 'The checkout total exceeds the allowed limits.');
  }
  const amountTendered = Number(
    ((tenderInput > 0 || paymentMethod === 'Cash' ? tenderInput : totalRevenue)).toFixed(2)
  );
  if (amountTendered < totalRevenue) {
    throw new ApiError(
      400,
      `Payment amount (${amountTendered.toFixed(2)}) is less than total due (${totalRevenue.toFixed(2)}).`
    );
  }
  if (amountTendered > 10000000) {
    throw new ApiError(400, 'amountTendered exceeds the allowed limit.');
  }

  const now = new Date();
  const saleId = createEntityId('sale');
  const sale: SaleRecord = {
    id: saleId,
    receiptNumber: `VRX-${getLocalDateString(now).replace(/-/g, '').slice(4)}-${String(now.getTime()).slice(-5)}`,
    pharmacyBranch: 'main',
    saleDate: getLocalDateString(now),
    saleHour: now.getHours(),
    items: saleItems,
    itemCount,
    totalRevenue,
    totalCost,
    totalProfit,
    amountTendered,
    changeDue: Number(Math.max(0, amountTendered - totalRevenue).toFixed(2)),
    paymentMethod: paymentMethod as PaymentMethod,
    customerLabel: body.customerLabel === undefined
      ? 'Walk-in Customer'
      : readString(body, 'customerLabel', 80, false) || 'Walk-in Customer',
    sellerUid: seller.uid,
    sellerName: (seller.displayName || 'Staff').trim().slice(0, 100) || 'Staff',
    status: 'completed',
    createdAt: now,
  };
  return sale;
}

export function createPharmacyRouter(database: Db): Router {
  const router = Router();
  const inventory = createInventoryStore();
  router.use(validateRequestOrigin);
  router.use(createAuthMiddleware(createDatabaseSessionResolver(database)));

  router.post(
    '/profile/ensure',
    asyncHandler(async (req, res) => {
      res.json({ profile: await ensureStaffProfile(req, database) });
    })
  );

  const requireActiveStaff: RequestHandler = (req, _res, next) => {
    void loadActiveStaff(req, database, next).catch(next);
  };
  router.use(requireActiveStaff);

  router.get('/medicines', asyncHandler(async (_req, res) => {
    const medicines = inventory.list().map(({ imageData: _imageData, imageVersion, ...medicine }) => ({
      ...medicine,
      ...(imageVersion
        ? { imageUrl: `/api/data/medicines/${encodeURIComponent(medicine.id)}/image?v=${encodeURIComponent(imageVersion)}` }
        : {}),
    }));
    res.json({ medicines });
  }));

  router.get('/medicines/:id/image', asyncHandler(async (req, res) => {
    const medicineId = req.params.id;
    assertId(medicineId);
    const medicine = inventory.get(medicineId);
    const image = decodeProductImageDataUrl(medicine?.imageData);
    if (!image) throw new ApiError(404, 'Product image was not found.');
    res
      .type(image.contentType)
      .set('Cache-Control', 'private, max-age=3600')
      .set('X-Content-Type-Options', 'nosniff')
      .send(image.data);
  }));

  router.get('/sales', asyncHandler(async (req, res) => {
    const staff = req.staff!;
    const filter: Filter<MongoDocument<SaleRecord>> = staff.role === 'admin'
      ? { pharmacyBranch: 'main' }
      : { pharmacyBranch: 'main', sellerUid: staff.uid };
    const sales = await database
      .collection<MongoDocument<SaleRecord>>('sales')
      .find(filter)
      .sort({ saleDate: -1, saleHour: -1, receiptNumber: -1 })
      .toArray();
    res.json({ sales });
  }));

  router.get('/alert-acks', asyncHandler(async (_req, res) => {
    const acks = await database
      .collection<MongoDocument<AlertAcknowledgment>>('alertAcks')
      .find({ pharmacyBranch: 'main' })
      .toArray();
    res.json({ acks });
  }));

  router.get('/staff', asyncHandler(async (req, res) => {
    requireAdmin(req);
    const staff = await database.collection<MongoDocument<StaffMember>>('staff')
      .find({}, { projection: { _id: 0 } })
      .sort({ displayName: 1 })
      .toArray();
    res.json({ staff });
  }));

  router.get('/staff-invites', asyncHandler(async (req, res) => {
    requireAdmin(req);
    const invites = await database.collection<MongoDocument<StaffInvite>>('staffInvites')
      .find({}, { projection: { _id: 0 } })
      .toArray();
    res.json({ invites });
  }));

  router.post('/medicines', asyncHandler(async (req, res) => {
    const admin = requireAdmin(req);
    const values = sanitizeMedicineInput(objectBody(req.body));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(values.expirationDate)) {
      throw new ApiError(400, 'expirationDate must use YYYY-MM-DD format.');
    }
    const id = createEntityId('med');
    const now = new Date();
    const medicine: Medicine = {
      id,
      ...values,
      ...(values.imageData ? { imageVersion: createEntityId('img') } : {}),
      pharmacyBranch: 'main',
      createdBy: admin.uid,
      createdAt: now,
      updatedAt: now,
    };
    await inventory.runExclusive(() => inventory.add(medicine));
    res.status(201).json({ id });
  }));

  router.patch('/medicines/:id', asyncHandler(async (req, res) => {
    const medicineId = req.params.id;
    assertId(medicineId);
    const updates = sanitizeMedicineUpdate(objectBody(req.body));
    const staff = req.staff!;
    if (
      typeof updates.expirationDate === 'string' &&
      !/^\d{4}-\d{2}-\d{2}$/.test(updates.expirationDate)
    ) {
      throw new ApiError(400, 'expirationDate must use YYYY-MM-DD format.');
    }
    await inventory.runExclusive(() => {
      const existing = inventory.get(medicineId);
      if (!existing) throw new ApiError(404, 'Medicine record was not found.');
      const hasImageUpdate = Object.prototype.hasOwnProperty.call(updates, 'imageData');
      const imageData = updates.imageData;
      if (staff.role !== 'admin') {
        if (hasImageUpdate || Object.keys(updates).some((key) => key !== 'quantity')) {
          throw new ApiError(403, 'Sellers may only decrease medicine stock.');
        }
        if (typeof updates.quantity !== 'number' || updates.quantity >= existing.quantity) {
          throw new ApiError(403, 'Sellers may only decrease medicine stock.');
        }
      }

      const medicineUpdates = { ...updates } as Partial<Medicine>;
      if (hasImageUpdate) {
        if (typeof imageData !== 'string') throw new ApiError(400, 'imageData must be a string.');
        if (imageData) {
          medicineUpdates.imageVersion = createEntityId('img');
        } else {
          medicineUpdates.imageData = undefined;
          delete medicineUpdates.imageVersion;
        }
      }
      if (inventory.update(medicineId, medicineUpdates) === undefined) {
        throw new ApiError(404, 'Medicine record was not found.');
      }
    });
    res.status(204).end();
  }));

  router.delete('/medicines/:id', asyncHandler(async (req, res) => {
    requireAdmin(req);
    const medicineId = req.params.id;
    assertId(medicineId);
    const deleted = await inventory.runExclusive(() => inventory.delete(medicineId));
    if (!deleted) throw new ApiError(404, 'Medicine record was not found.');
    res.status(204).end();
  }));

  router.post('/sales/checkout', asyncHandler(async (req, res) => {
    const sale = await inventory.runExclusive(async () => {
      const nextSale = buildSaleRecord(inventory, objectBody(req.body), req.staff!);
      const saleDocument: MongoDocument<SaleRecord> = { ...nextSale, _id: nextSale.id };
      await database.collection<MongoDocument<SaleRecord>>('sales').insertOne(saleDocument);
      for (const item of nextSale.items) inventory.decreaseStock(item.medicineId, item.quantity);
      return nextSale;
    });
    res.status(201).json({ sale });
  }));

  router.post('/sales/:id/void', asyncHandler(async (req, res) => {
    requireAdmin(req);
    const saleId = req.params.id;
    assertId(saleId);
    const result = await database.collection<MongoDocument<SaleRecord>>('sales')
      .updateOne({ _id: saleId, status: 'completed' }, { $set: { status: 'voided' } });
    if (result.matchedCount !== 1) {
      const existing = await database.collection<MongoDocument<SaleRecord>>('sales')
        .findOne({ _id: saleId });
      throw new ApiError(existing ? 409 : 404, existing ? 'This sale cannot be voided.' : 'Sale record was not found.');
    }
    res.status(204).end();
  }));

  router.post('/alert-acks', asyncHandler(async (req, res) => {
    const staff = req.staff!;
    const body = objectBody(req.body);
    assertOnlyKeys(body, ['medicineId', 'alertType', 'note']);
    const medicineId = readString(body, 'medicineId', 128) || '';
    assertId(medicineId);
    if (!ALERT_TYPES.includes(body.alertType as AlertType)) {
      throw new ApiError(400, 'alertType is invalid.');
    }
    if (!inventory.get(medicineId)) throw new ApiError(400, 'The medicine for this alert was not found.');

    const ackId = sanitizeId(`ack_${medicineId}_${body.alertType}`);
    const ack: MongoDocument<AlertAcknowledgment> = {
      _id: ackId,
      id: ackId,
      medicineId,
      alertType: body.alertType as AlertType,
      pharmacyBranch: 'main',
      acknowledgedByUid: staff.uid,
      acknowledgedByName: staff.displayName.trim().slice(0, 100) || 'Staff',
      note: body.note === undefined
        ? 'Reviewed by pharmacy staff'
        : readString(body, 'note', 200, false) || 'Reviewed by pharmacy staff',
      createdAt: new Date(),
    };
    await database.collection<MongoDocument<AlertAcknowledgment>>('alertAcks')
      .replaceOne({ _id: ackId }, ack, { upsert: true });
    res.status(201).json({ ack });
  }));

  router.delete('/alert-acks/:id', asyncHandler(async (req, res) => {
    requireAdmin(req);
    const ackId = req.params.id;
    assertId(ackId);
    const result = await database.collection<MongoDocument<AlertAcknowledgment>>('alertAcks')
      .deleteOne({ _id: ackId });
    if (result.deletedCount !== 1) throw new ApiError(404, 'Alert acknowledgment was not found.');
    res.status(204).end();
  }));

  router.patch('/staff/:uid', asyncHandler(async (req, res) => {
    requireAdmin(req);
    const uid = req.params.uid;
    assertId(uid);
    const body = objectBody(req.body);
    assertOnlyKeys(body, ['role', 'active', 'displayName']);
    const updates: Record<string, unknown> = {};
    if (body.role !== undefined) {
      if (body.role !== 'admin' && body.role !== 'seller') throw new ApiError(400, 'role is invalid.');
      updates.role = body.role;
    }
    if (body.active !== undefined) updates.active = readBoolean(body, 'active');
    if (body.displayName !== undefined) updates.displayName = readString(body, 'displayName', 100);
    if (Object.keys(updates).length === 0) throw new ApiError(400, 'At least one field is required.');
    updates.updatedAt = new Date();
    const result = await database.collection<MongoDocument<StaffMember>>('staff')
      .updateOne({ uid }, { $set: updates });
    if (result.matchedCount !== 1) throw new ApiError(404, 'Staff profile was not found.');
    res.status(204).end();
  }));

  router.post('/staff-invites', asyncHandler(async (req, res) => {
    const admin = requireAdmin(req);
    const body = objectBody(req.body);
    assertOnlyKeys(body, ['email', 'displayName', 'role']);
    const email = (readString(body, 'email', 200) || '').toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError(400, 'Enter a valid email address.');
    const role = body.role;
    if (role !== 'admin' && role !== 'seller') throw new ApiError(400, 'role is invalid.');
    const id = sanitizeId(`inv_${email.replace(/[@.]/g, '_')}`);
    const invite: MongoDocument<StaffInvite> = {
      _id: id,
      id,
      email,
      displayName: readString(body, 'displayName', 100, false) || email.split('@')[0],
      role,
      invitedBy: admin.uid,
      createdAt: new Date(),
    };
    await database.collection<MongoDocument<StaffInvite>>('staffInvites')
      .replaceOne({ _id: id }, invite, { upsert: true });
    res.status(201).json({ invite });
  }));

  router.delete('/staff-invites/:id', asyncHandler(async (req, res) => {
    requireAdmin(req);
    const inviteId = req.params.id;
    assertId(inviteId);
    const result = await database.collection<MongoDocument<StaffInvite>>('staffInvites')
      .deleteOne({ _id: inviteId });
    if (result.deletedCount !== 1) throw new ApiError(404, 'Staff invite was not found.');
    res.status(204).end();
  }));

  router.post('/seed-sample-data', asyncHandler(async (req, res) => {
    const admin = requireAdmin(req);
    const today = new Date();
    const medicines = getSeedMedicines(today);
    const sales = getSeedSales(medicines, today);
    const saleCollection = database.collection<MongoDocument<SaleRecord>>('sales');
    const now = new Date();

    await saleCollection.bulkWrite(sales.map((sale) => {
      const document: MongoDocument<SaleRecord> = {
        ...sale,
        _id: sale.id,
        pharmacyBranch: 'main',
        sellerUid: admin.uid,
        sellerName: admin.displayName.slice(0, 100),
        status: 'completed',
        createdAt: now,
      };
      return { replaceOne: { filter: { _id: sale.id }, replacement: document, upsert: true } };
    }));
    await inventory.runExclusive(() => inventory.replaceAll(medicines));
    res.status(204).end();
  }));

  router.use(errorMiddleware(console.error));
  return router;
}
