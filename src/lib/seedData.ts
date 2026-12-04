import { MedicineFormValues, PaymentMethod, SaleItem } from '../types/pharmacy';
import { addDaysToDateString } from './pharmacyUtils';

export interface SeedMedicineSpec extends MedicineFormValues {
  id: string;
}

export function getSeedMedicines(today: Date = new Date()): SeedMedicineSpec[] {
  return [
    {
      id: 'med_amoxicillin_500',
      name: 'Amoxicillin Trihydrate',
      genericName: 'Amoxicillin',
      sku: 'RX-AMX-500',
      category: 'Antibiotics',
      productClassification: 'Generic (Rx)',
      dosageForm: 'Capsule',
      strength: '500 mg',
      batchNumber: 'B26-AMX-09',
      manufacturer: 'Sandoz Pharmaceuticals',
      storageLocation: 'Bay A-02',
      quantity: 148,
      boxCount: 1,
      banigPerBox: 10,
      pcsPerBanig: 10,
      minStockLevel: 40,
      costPrice: 185.0,
      sellingPrice: 345.0,
      expirationDate: addDaysToDateString(today, 11), // Critical: 11 days left
      requiresPrescription: true,
    },
    {
      id: 'med_atorvastatin_20',
      name: 'Lipitor (Atorvastatin)',
      genericName: 'Atorvastatin Calcium',
      sku: 'RX-ATR-020',
      category: 'Cardiovascular',
      productClassification: 'Branded (Rx)',
      dosageForm: 'Tablet',
      strength: '20 mg',
      batchNumber: 'B26-ATR-44',
      manufacturer: 'Pfizer Labs',
      storageLocation: 'Bay B-04',
      quantity: 230,
      boxCount: 2,
      banigPerBox: 10,
      pcsPerBanig: 10,
      minStockLevel: 50,
      costPrice: 320.0,
      sellingPrice: 680.0,
      expirationDate: addDaysToDateString(today, 210),
      requiresPrescription: true,
    },
    {
      id: 'med_metformin_850',
      name: 'Glucophage XR',
      genericName: 'Metformin Hydrochloride',
      sku: 'RX-MET-850',
      category: 'Endocrine',
      productClassification: 'Branded (Rx)',
      dosageForm: 'Tablet',
      strength: '850 mg',
      batchNumber: 'B26-MET-17',
      manufacturer: 'Merck Healthcare',
      storageLocation: 'Bay B-11',
      quantity: 18, // Low stock
      boxCount: 0,
      banigPerBox: 10,
      pcsPerBanig: 10,
      minStockLevel: 35,
      costPrice: 140.0,
      sellingPrice: 285.0,
      expirationDate: addDaysToDateString(today, 145),
      requiresPrescription: true,
    },
    {
      id: 'med_ibuprofen_400',
      name: 'Advil Relief',
      genericName: 'Ibuprofen',
      sku: 'OTC-IBU-400',
      category: 'Analgesics',
      productClassification: 'Over-the-Counter (OTC)',
      dosageForm: 'Tablet',
      strength: '400 mg',
      batchNumber: 'B26-IBU-81',
      manufacturer: 'Haleon Consumer',
      storageLocation: 'OTC C-01',
      quantity: 310,
      boxCount: 3,
      banigPerBox: 10,
      pcsPerBanig: 10,
      minStockLevel: 60,
      costPrice: 85.0,
      sellingPrice: 180.0,
      expirationDate: addDaysToDateString(today, 320),
      requiresPrescription: false,
    },
    {
      id: 'med_salbutamol_inh',
      name: 'Ventolin HFA Inhaler',
      genericName: 'Albuterol Sulfate',
      sku: 'RX-ALB-100',
      category: 'Respiratory',
      productClassification: 'Branded (Rx)',
      dosageForm: 'Inhaler',
      strength: '90 mcg/act',
      batchNumber: 'B25-VNT-03',
      manufacturer: 'GSK Respiratory',
      storageLocation: 'Bay D-01',
      quantity: 24,
      minStockLevel: 15,
      costPrice: 420.0,
      sellingPrice: 790.0,
      expirationDate: addDaysToDateString(today, 22), // Expiring soon: 22 days
      requiresPrescription: true,
    },
    {
      id: 'med_omeprazole_20',
      name: 'Prilosec DR',
      genericName: 'Omeprazole',
      sku: 'OTC-OMP-020',
      category: 'Gastrointestinal',
      productClassification: 'Over-the-Counter (OTC)',
      dosageForm: 'Capsule',
      strength: '20 mg',
      batchNumber: 'B26-OMP-62',
      manufacturer: 'AstraZeneca',
      storageLocation: 'OTC C-08',
      quantity: 92,
      boxCount: 0,
      banigPerBox: 10,
      pcsPerBanig: 10,
      minStockLevel: 30,
      costPrice: 210.0,
      sellingPrice: 425.0,
      expirationDate: addDaysToDateString(today, 175),
      requiresPrescription: false,
    },
    {
      id: 'med_cetirizine_10',
      name: 'Zyrtec Allergy',
      genericName: 'Cetirizine Hydrochloride',
      sku: 'OTC-CET-010',
      category: 'Allergy',
      productClassification: 'Over-the-Counter (OTC)',
      dosageForm: 'Tablet',
      strength: '10 mg',
      batchNumber: 'B25-CET-19',
      manufacturer: 'Johnson & Johnson',
      storageLocation: 'OTC C-12',
      quantity: 45,
      boxCount: 0,
      banigPerBox: 10,
      pcsPerBanig: 10,
      minStockLevel: 25,
      costPrice: 115.0,
      sellingPrice: 260.0,
      expirationDate: addDaysToDateString(today, 6), // Critical: 6 days
      requiresPrescription: false,
    },
    {
      id: 'med_azithromycin_250',
      name: 'Zithromax Z-Pak',
      genericName: 'Azithromycin',
      sku: 'RX-AZM-250',
      category: 'Antibiotics',
      productClassification: 'Branded (Rx)',
      dosageForm: 'Tablet',
      strength: '250 mg',
      batchNumber: 'B25-AZM-04',
      manufacturer: 'Pfizer Labs',
      storageLocation: 'Bay A-07',
      quantity: 12,
      boxCount: 1,
      banigPerBox: 2,
      pcsPerBanig: 6,
      minStockLevel: 20,
      costPrice: 380.0,
      sellingPrice: 750.0,
      expirationDate: addDaysToDateString(today, -4), // Expired batch
      requiresPrescription: true,
    },
    {
      id: 'med_lisinopril_10',
      name: 'Zestril',
      genericName: 'Lisinopril',
      sku: 'RX-LIS-010',
      category: 'Cardiovascular',
      productClassification: 'Generic (Rx)',
      dosageForm: 'Tablet',
      strength: '10 mg',
      batchNumber: 'B26-LIS-31',
      manufacturer: 'Lupin Pharma',
      storageLocation: 'Bay B-08',
      quantity: 195,
      boxCount: 1,
      banigPerBox: 10,
      pcsPerBanig: 10,
      minStockLevel: 40,
      costPrice: 105.0,
      sellingPrice: 240.0,
      expirationDate: addDaysToDateString(today, 260),
      requiresPrescription: true,
    },
    {
      id: 'med_paracetamol_syr',
      name: 'Calpol Pediatric Suspension',
      genericName: 'Acetaminophen',
      sku: 'OTC-PAR-120',
      category: 'Analgesics',
      productClassification: 'Over-the-Counter (OTC)',
      dosageForm: 'Syrup',
      strength: '120 mg/5mL',
      batchNumber: 'B26-CAL-55',
      manufacturer: 'GSK Consumer',
      storageLocation: 'OTC D-04',
      quantity: 64,
      minStockLevel: 20,
      costPrice: 145.0,
      sellingPrice: 275.0,
      expirationDate: addDaysToDateString(today, 28), // Expiring soon: 28 days
      requiresPrescription: false,
    },
    {
      id: 'med_hydrocortisone_1',
      name: 'Cortaid Topical Cream',
      genericName: 'Hydrocortisone 1%',
      sku: 'OTC-HYD-001',
      category: 'Dermatology',
      productClassification: 'Over-the-Counter (OTC)',
      dosageForm: 'Cream',
      strength: '1% w/w',
      batchNumber: 'B26-HYD-11',
      manufacturer: 'Bayer HealthCare',
      storageLocation: 'OTC E-02',
      quantity: 8, // Low stock
      minStockLevel: 15,
      costPrice: 130.0,
      sellingPrice: 255.0,
      expirationDate: addDaysToDateString(today, 190),
      requiresPrescription: false,
    },
    {
      id: 'med_vitamind3_2000',
      name: 'D3 Complete Softgels',
      genericName: 'Cholecalciferol',
      sku: 'SUP-VD3-200',
      category: 'Supplements',
      productClassification: 'Vitamins & Supplements',
      dosageForm: 'Capsule',
      strength: '2000 IU',
      batchNumber: 'B26-VD3-78',
      manufacturer: 'NatureMade',
      storageLocation: 'OTC F-06',
      quantity: 175,
      boxCount: 1,
      banigPerBox: 10,
      pcsPerBanig: 10,
      minStockLevel: 30,
      costPrice: 175.0,
      sellingPrice: 395.0,
      expirationDate: addDaysToDateString(today, 410),
      requiresPrescription: false,
    },
  ];
}

export interface SeedSaleSpec {
  id: string;
  receiptNumber: string;
  saleDate: string;
  saleHour: number;
  items: SaleItem[];
  itemCount: number;
  totalRevenue: number;
  totalCost: number;
  totalProfit: number;
  amountTendered: number;
  changeDue: number;
  paymentMethod: PaymentMethod;
  customerLabel: string;
}

export function getSeedSales(
  medicines: SeedMedicineSpec[],
  today: Date = new Date()
): SeedSaleSpec[] {
  const sellable = medicines.filter((m) => m.id !== 'med_azithromycin_250');
  const medById = new Map(sellable.map((m) => [m.id, m]));

  const makeLine = (medId: string, qty: number): SaleItem => {
    const m = medById.get(medId) ?? sellable[0];
    const lineRevenue = Number((m.sellingPrice * qty).toFixed(2));
    const lineCost = Number((m.costPrice * qty).toFixed(2));
    return {
      medicineId: m.id,
      medicineName: m.name,
      sku: m.sku,
      batchNumber: m.batchNumber,
      quantity: qty,
      unitCost: m.costPrice,
      unitPrice: m.sellingPrice,
      lineRevenue,
      lineProfit: Number((lineRevenue - lineCost).toFixed(2)),
    };
  };

  const templates: Array<{
    dayOffset: number;
    hour: number;
    payment: PaymentMethod;
    customer: string;
    lines: Array<[string, number]>;
  }> = [
    // Today (hour-by-hour spread across shift hours)
    { dayOffset: 0, hour: 8, payment: 'Card', customer: 'Rx #4102 — Walk-in', lines: [['med_atorvastatin_20', 2], ['med_lisinopril_10', 1]] },
    { dayOffset: 0, hour: 9, payment: 'Insurance', customer: 'Rx #4103 — M. Patel', lines: [['med_amoxicillin_500', 2], ['med_omeprazole_20', 1]] },
    { dayOffset: 0, hour: 10, payment: 'Cash', customer: 'Walk-in OTC', lines: [['med_ibuprofen_400', 3], ['med_cetirizine_10', 2]] },
    { dayOffset: 0, hour: 11, payment: 'Card', customer: 'Rx #4104 — D. Kim', lines: [['med_salbutamol_inh', 1], ['med_paracetamol_syr', 2]] },
    { dayOffset: 0, hour: 13, payment: 'Insurance', customer: 'Rx #4105 — L. Gomez', lines: [['med_atorvastatin_20', 3], ['med_metformin_850', 2]] },
    { dayOffset: 0, hour: 14, payment: 'Card', customer: 'Walk-in OTC', lines: [['med_vitamind3_2000', 2], ['med_ibuprofen_400', 2]] },
    { dayOffset: 0, hour: 16, payment: 'Cash', customer: 'Rx #4106 — R. Chen', lines: [['med_amoxicillin_500', 1], ['med_cetirizine_10', 1]] },
    { dayOffset: 0, hour: 17, payment: 'Card', customer: 'Rx #4107 — A. Brooks', lines: [['med_lisinopril_10', 2], ['med_omeprazole_20', 2]] },

    // Yesterday (-1)
    { dayOffset: -1, hour: 9, payment: 'Card', customer: 'Rx #4091 — Walk-in', lines: [['med_atorvastatin_20', 2], ['med_vitamind3_2000', 1]] },
    { dayOffset: -1, hour: 11, payment: 'Insurance', customer: 'Rx #4092 — T. Nguyen', lines: [['med_salbutamol_inh', 2], ['med_amoxicillin_500', 1]] },
    { dayOffset: -1, hour: 14, payment: 'Cash', customer: 'Walk-in OTC', lines: [['med_ibuprofen_400', 4], ['med_paracetamol_syr', 1]] },
    { dayOffset: -1, hour: 16, payment: 'Card', customer: 'Rx #4093 — S. Ali', lines: [['med_omeprazole_20', 2], ['med_lisinopril_10', 2]] },

    // -2 days
    { dayOffset: -2, hour: 10, payment: 'Insurance', customer: 'Rx #4084 — K. Davis', lines: [['med_atorvastatin_20', 2], ['med_metformin_850', 1]] },
    { dayOffset: -2, hour: 12, payment: 'Card', customer: 'Walk-in OTC', lines: [['med_cetirizine_10', 3], ['med_ibuprofen_400', 2]] },
    { dayOffset: -2, hour: 15, payment: 'Cash', customer: 'Rx #4085 — J. Morales', lines: [['med_amoxicillin_500', 2]] },

    // -3 days
    { dayOffset: -3, hour: 9, payment: 'Card', customer: 'Rx #4076 — Walk-in', lines: [['med_lisinopril_10', 3], ['med_vitamind3_2000', 2]] },
    { dayOffset: -3, hour: 13, payment: 'Insurance', customer: 'Rx #4077 — E. Vance', lines: [['med_salbutamol_inh', 1], ['med_omeprazole_20', 2]] },
    { dayOffset: -3, hour: 17, payment: 'Card', customer: 'Walk-in OTC', lines: [['med_ibuprofen_400', 2], ['med_hydrocortisone_1', 1]] },

    // -4 days
    { dayOffset: -4, hour: 10, payment: 'Card', customer: 'Rx #4068 — P. Singh', lines: [['med_atorvastatin_20', 3], ['med_amoxicillin_500', 2]] },
    { dayOffset: -4, hour: 15, payment: 'Cash', customer: 'Walk-in OTC', lines: [['med_paracetamol_syr', 3], ['med_cetirizine_10', 2]] },

    // -5 days
    { dayOffset: -5, hour: 11, payment: 'Insurance', customer: 'Rx #4059 — N. Ortiz', lines: [['med_metformin_850', 3], ['med_lisinopril_10', 2]] },
    { dayOffset: -5, hour: 16, payment: 'Card', customer: 'Walk-in OTC', lines: [['med_vitamind3_2000', 3], ['med_ibuprofen_400', 2]] },

    // -6 days
    { dayOffset: -6, hour: 9, payment: 'Card', customer: 'Rx #4048 — B. Taylor', lines: [['med_atorvastatin_20', 2], ['med_omeprazole_20', 2]] },
    { dayOffset: -6, hour: 14, payment: 'Cash', customer: 'Walk-in OTC', lines: [['med_ibuprofen_400', 3], ['med_cetirizine_10', 1]] },
  ];

  return templates.map((tpl, idx) => {
    const items = tpl.lines.map(([medId, qty]) => makeLine(medId, qty));
    const itemCount = items.reduce((acc, item) => acc + item.quantity, 0);
    const totalRevenue = Number(items.reduce((acc, item) => acc + item.lineRevenue, 0).toFixed(2));
    const totalCost = Number(items.reduce((acc, item) => acc + item.unitCost * item.quantity, 0).toFixed(2));
    const totalProfit = Number((totalRevenue - totalCost).toFixed(2));
    const saleDate = addDaysToDateString(today, tpl.dayOffset);
    const num = 4100 + idx;
    return {
      id: `seed_sale_${saleDate.replace(/-/g, '')}_${String(idx + 1).padStart(2, '0')}`,
      receiptNumber: `VRX-${saleDate.replace(/-/g, '').slice(4)}-${num}`,
      saleDate,
      saleHour: tpl.hour,
      items,
      itemCount,
      totalRevenue,
      totalCost,
      totalProfit,
      amountTendered: tpl.payment === 'Cash' ? Math.ceil(totalRevenue / 500) * 500 : totalRevenue,
      changeDue:
        tpl.payment === 'Cash'
          ? Number((Math.ceil(totalRevenue / 500) * 500 - totalRevenue).toFixed(2))
          : 0,
      paymentMethod: tpl.payment,
      customerLabel: tpl.customer,
    };
  });
}
