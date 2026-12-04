/**
 * Security Rule Verification Spec for Veridian Rx Pharmacy Inventory & POS
 * Verifies the "Dirty Dozen" adversarial payloads defined in security_spec.md.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  actor: 'seller' | 'admin' | 'unverified';
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Self-Promotion on Signup',
    collectionPath: 'staff/seller_uid_1',
    operation: 'create',
    actor: 'seller',
    payload: { uid: 'seller_uid_1', email: 'seller@pharmacy.local', displayName: 'Seller', role: 'admin', active: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Seller Adds Medicine',
    collectionPath: 'medicines/med_unauthorized',
    operation: 'create',
    actor: 'seller',
    payload: { id: 'med_unauthorized', name: 'Amoxicillin', quantity: 100 },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Seller Edits Selling Price',
    collectionPath: 'medicines/med_1',
    operation: 'update',
    actor: 'seller',
    payload: { sellingPrice: 0.01 },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Seller Increases Stock',
    collectionPath: 'medicines/med_1',
    operation: 'update',
    actor: 'seller',
    payload: { quantity: 9999 },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow Ghost Field on Medicine',
    collectionPath: 'medicines/med_ghost',
    operation: 'create',
    actor: 'admin',
    payload: { id: 'med_ghost', name: 'Aspirin', isBypassed: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Unverified Email Spoofing',
    collectionPath: 'medicines/med_1',
    operation: 'get',
    actor: 'unverified',
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'PII Scraping on Staff Directory',
    collectionPath: 'staff',
    operation: 'list',
    actor: 'seller',
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'ID Poisoning with Invalid Characters',
    collectionPath: 'medicines/invalid$id!withSpaces',
    operation: 'create',
    actor: 'admin',
    payload: { id: 'invalid$id!withSpaces' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Sale Attribution Spoofing',
    collectionPath: 'sales/sale_spoof',
    operation: 'create',
    actor: 'seller',
    payload: { id: 'sale_spoof', sellerUid: 'other_seller_uid' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Unbounded Sale Items Array',
    collectionPath: 'sales/sale_overflow',
    operation: 'create',
    actor: 'seller',
    payload: { id: 'sale_overflow', items: new Array(30).fill({ medicineId: 'm1' }) },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Terminal State Bypass on Voided Sale',
    collectionPath: 'sales/sale_voided_1',
    operation: 'update',
    actor: 'admin',
    payload: { status: 'completed' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Orphaned Alert Acknowledgment',
    collectionPath: 'alertAcks/ack_orphan',
    operation: 'create',
    actor: 'seller',
    payload: { medicineId: 'non_existent_med_999', alertType: 'expired' },
    expectedResult: 'PERMISSION_DENIED',
  },
];
