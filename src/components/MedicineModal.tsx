import { DrugImage } from './DrugImage';
import React, { useMemo, useState } from 'react';
import { AlertTriangle, Calendar, CheckCircle2, ImagePlus, Loader2, Package, Search, X } from 'lucide-react';
import { searchDrugFormulary } from '../lib/drugFormulary';
import {
  addDaysToDateString,
  formatCurrency,
  getExpiryStatus,
  getProductClassification,
  getStockPackagingBreakdown,
  getStockStatus,
  isPrescriptionClassification,
  PHARMACEUTICAL_MANUFACTURERS,
  PRODUCT_CLASSIFICATIONS,
} from '../lib/pharmacyUtils';
import { prepareProductImage } from '../lib/productImageUpload';
import {
  DosageForm,
  Medicine,
  MedicineFormValues,
  ProductClassification,
} from '../types/pharmacy';

interface MedicineModalProps {
  open: boolean;
  editingMedicine: Medicine | null;
  existingManufacturers?: string[];
  onClose: () => void;
  onSubmit: (values: MedicineFormValues) => Promise<void>;
}

interface DrugSearchResult {
  name: string;
  genericName: string;
  sku: string;
  strength: string;
  dosageForm: DosageForm;
  category: string;
  productClassification: ProductClassification;
  manufacturer: string;
  storageLocation: string;
  banigPerBox: number;
  pcsPerBanig: number;
  costPrice: number;
  sellingPrice: number;
  requiresPrescription: boolean;
  summary: string;
  imageUrl?: string;
  brandLine?: string;
  indication?: string;
  packagingLabel?: string;
}

const DOSAGE_FORMS: DosageForm[] = [
  'Tablet',
  'Capsule',
  'Syrup',
  'Injection',
  'Cream',
  'Inhaler',
  'Drops',
  'Other',
];

const CATEGORIES = [
  'Antibiotics',
  'Analgesics',
  'Cardiovascular',
  'Endocrine',
  'Respiratory',
  'Gastrointestinal',
  'Allergy',
  'Dermatology',
  'Supplements',
  'Neurological',
  'Urological',
  'Medical Supplies',
  'Other',
];

export function MedicineModal({
  open,
  editingMedicine,
  existingManufacturers = [],
  onClose,
  onSubmit,
}: MedicineModalProps) {
  const manufacturerOptions = useMemo(() => {
    const set = new Set<string>([
      ...PHARMACEUTICAL_MANUFACTURERS,
      ...existingManufacturers.map((m) => m.trim()).filter(Boolean),
    ]);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [existingManufacturers]);

  const [form, setForm] = useState<MedicineFormValues>(() => {
    if (editingMedicine) {
      const banigPerBox = Math.max(1, editingMedicine.banigPerBox ?? 1);
      const pcsPerBanig = Math.max(1, editingMedicine.pcsPerBanig ?? 1);
      const pcsPerBox = banigPerBox * pcsPerBanig;
      const computedBoxes =
        pcsPerBox > 1
          ? Math.floor(editingMedicine.quantity / pcsPerBox)
          : editingMedicine.boxCount ?? editingMedicine.quantity;

      return {
        name: editingMedicine.name,
        brand: editingMedicine.brand ?? '',
        genericName: editingMedicine.genericName,
        sku: editingMedicine.sku,
        category: editingMedicine.category,
        productClassification: getProductClassification(editingMedicine),
        dosageForm: editingMedicine.dosageForm,
        strength: editingMedicine.strength,
        batchNumber: editingMedicine.batchNumber,
        manufacturer: editingMedicine.manufacturer,
        storageLocation: editingMedicine.storageLocation,
        quantity: editingMedicine.quantity,
        boxCount: computedBoxes,
        banigPerBox,
        pcsPerBanig,
        minStockLevel: editingMedicine.minStockLevel,
        costPrice: editingMedicine.costPrice,
        sellingPrice: editingMedicine.sellingPrice,
        expirationDate: editingMedicine.expirationDate,
        requiresPrescription: editingMedicine.requiresPrescription,
        imageData: undefined,
      };
    }

    return {
      name: '',
      brand: '',
      genericName: '',
      sku: '',
      category: 'Antibiotics',
      productClassification: 'Branded (Rx)',
      dosageForm: 'Tablet',
      strength: '',
      batchNumber: '',
      manufacturer: '',
      storageLocation: 'Bay A-01',
      quantity: 500,
      boxCount: 5,
      banigPerBox: 10,
      pcsPerBanig: 10,
      minStockLevel: 50,
      costPrice: 2.5,
      sellingPrice: 5.0,
      expirationDate: addDaysToDateString(new Date(), 180),
      requiresPrescription: true,
      imageData: undefined,
    };
  });
  const [imagePreviewUrl, setImagePreviewUrl] = useState(editingMedicine?.imageUrl ?? '');
  const [processingImage, setProcessingImage] = useState(false);
  const [customManufacturerMode, setCustomManufacturerMode] = useState<boolean>(() => {
    if (!editingMedicine?.manufacturer) return false;
    return !manufacturerOptions.includes(editingMedicine.manufacturer.trim());
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedDrugDetails, setSelectedDrugDetails] = useState<DrugSearchResult | null>(null);

  const [drugSearchQuery, setDrugSearchQuery] = useState('');
  const [searchingDrugs, setSearchingDrugs] = useState(false);
  const [drugSearchError, setDrugSearchError] = useState<string | null>(null);
  const [drugSearchResults, setDrugSearchResults] = useState<DrugSearchResult[]>([]);

  const handleProductImageChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setProcessingImage(true);
    setError(null);
    try {
      const imageData = await prepareProductImage(file);
      setForm((prev) => ({ ...prev, imageData }));
      setImagePreviewUrl(imageData);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process this product image.');
    } finally {
      setProcessingImage(false);
    }
  };

  const removeProductImage = () => {
    setForm((prev) => ({ ...prev, imageData: '' }));
    setImagePreviewUrl('');
  };

  if (!open) return null;

  const generateSuggestedSku = (
    name: string,
    generic: string,
    strength: string,
    isRx: boolean
  ): string => {
    const prefix = isRx ? 'RX' : 'OTC';
    const wordSource = (generic || name).replace(/[^a-zA-Z]/g, '').toUpperCase();
    const code = wordSource.slice(0, 3) || 'MED';
    const numMatch = strength.match(/\d+/);
    const numPart = numMatch ? numMatch[0].slice(0, 4) : '01';
    return `${prefix}-${code}-${numPart}`;
  };

  const handleSearchInputChange = (nextValue: string) => {
    setDrugSearchQuery(nextValue);
    setDrugSearchError(null);
    const trimmed = nextValue.trim();
    if (!trimmed) {
      setDrugSearchResults([]);
      return;
    }
    setDrugSearchResults(searchDrugFormulary(trimmed));
  };

  const handleDrugSearch = async (overrideQuery?: string) => {
    const q = (overrideQuery ?? drugSearchQuery).trim();
    if (overrideQuery !== undefined) {
      setDrugSearchQuery(overrideQuery);
    }
    if (q.length < 1) {
      setDrugSearchError('Type any letter or drug name (e.g. B, P, Paracetamol, Vitamins).');
      return;
    }

    setDrugSearchError(null);
    const localMatches = searchDrugFormulary(q);
    if (localMatches.length > 0) {
      setDrugSearchResults(localMatches);
      return;
    }

    if (q.length < 2) {
      setDrugSearchResults([]);
      setDrugSearchError(`No medications starting with "${q.toUpperCase()}" found in local reference. Try another letter or full name.`);
      return;
    }

    setSearchingDrugs(true);
    try {
      const response = await fetch('/api/search-drugs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'Unable to search drug database.');
      }
      const list = Array.isArray(data.results) ? (data.results as DrugSearchResult[]) : [];
      setDrugSearchResults(list);
      if (list.length === 0) {
        setDrugSearchError(`No matching medications found for "${q}". Try another generic or brand name.`);
      }
    } catch (err) {
      setDrugSearchError(
        err instanceof Error ? err.message : 'Unable to search drug database.'
      );
    } finally {
      setSearchingDrugs(false);
    }
  };

  const applyDrugSuggestion = (item: DrugSearchResult) => {
    const mfrRaw = item.manufacturer.trim();
    const matchedManufacturer = mfrRaw
      ? manufacturerOptions.find(
          (opt) =>
            opt.toLowerCase() === mfrRaw.toLowerCase() ||
            opt.toLowerCase().includes(mfrRaw.toLowerCase()) ||
            mfrRaw.toLowerCase().includes(opt.toLowerCase())
        )
      : undefined;

    if (mfrRaw) {
      setCustomManufacturerMode(!matchedManufacturer);
    }

    setForm((prev) => {
      const nextBanig = Math.max(1, item.banigPerBox || 1);
      const nextPcs = Math.max(1, item.pcsPerBanig || 1);
      const hasBlisterPack = nextBanig > 1 || nextPcs > 1;
      const currentBoxes = Math.max(0, Math.round(Number(prev.boxCount ?? 0) || 0));
      const nextBoxes = currentBoxes > 0 ? currentBoxes : hasBlisterPack ? 5 : 10;
      const nextQty = Math.min(1000000, nextBoxes * nextBanig * nextPcs);

      const nextSku =
        item.sku ||
        generateSuggestedSku(
          item.name,
          item.genericName,
          item.strength,
          item.requiresPrescription
        );
      const wordCode =
        (item.genericName || item.name).replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 3) ||
        'MED';
      const nextBatch = prev.batchNumber.trim()
        ? prev.batchNumber
        : `B${String(new Date().getFullYear()).slice(-2)}-${wordCode}-01`;

      return {
        ...prev,
        name: item.name,
        brand: item.brandLine || prev.brand || '',
        genericName: item.genericName,
        sku: nextSku,
        batchNumber: nextBatch,
        category: item.category,
        productClassification: item.productClassification,
        dosageForm: item.dosageForm,
        strength: item.strength,
        manufacturer: matchedManufacturer || mfrRaw || prev.manufacturer,
        storageLocation: item.storageLocation || prev.storageLocation,
        boxCount: nextBoxes,
        banigPerBox: nextBanig,
        pcsPerBanig: nextPcs,
        quantity: nextQty,
        minStockLevel: hasBlisterPack ? Math.max(20, nextBanig * nextPcs) : 10,
        costPrice: item.costPrice,
        sellingPrice: item.sellingPrice,
        requiresPrescription: item.requiresPrescription,
      };
    });

    setDrugSearchResults([]);
    setDrugSearchError(null);
    setSelectedDrugDetails(item);
  };

  const safeBoxes = Math.max(0, Math.round(Number(form.boxCount ?? 0) || 0));
  const safeBanigPerBox = Math.max(1, Math.round(Number(form.banigPerBox ?? 1) || 1));
  const safePcsPerBanig = Math.max(1, Math.round(Number(form.pcsPerBanig ?? 1) || 1));
  const breakdown = getStockPackagingBreakdown(form.quantity, safeBanigPerBox, safePcsPerBanig);
  const stockStatus = getStockStatus(form.quantity, form.minStockLevel);
  const expiryStatus = getExpiryStatus(form.expirationDate);
  const formattedExpiry = /^\d{4}-\d{2}-\d{2}$/.test(form.expirationDate)
    ? new Date(`${form.expirationDate}T12:00:00`).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : form.expirationDate || 'Not set';

  const handlePackagingChange = (
    field: 'boxCount' | 'banigPerBox' | 'pcsPerBanig',
    rawValue: number
  ) => {
    const cleaned = Number.isFinite(rawValue) ? Math.max(0, Math.round(rawValue)) : 0;
    const nextBoxes = field === 'boxCount' ? cleaned : safeBoxes;
    const nextBanig = field === 'banigPerBox' ? Math.max(1, cleaned) : safeBanigPerBox;
    const nextPcs = field === 'pcsPerBanig' ? Math.max(1, cleaned) : safePcsPerBanig;

    setForm((prev) => ({
      ...prev,
      boxCount: nextBoxes,
      banigPerBox: nextBanig,
      pcsPerBanig: nextPcs,
      quantity: Math.min(1000000, nextBoxes * nextBanig * nextPcs),
    }));
  };

  const handleTotalPcsChange = (rawValue: number) => {
    const nextQty = Number.isFinite(rawValue)
      ? Math.max(0, Math.min(1000000, Math.round(rawValue)))
      : 0;
    const pcsPerBox = safeBanigPerBox * safePcsPerBanig;
    setForm((prev) => ({
      ...prev,
      quantity: nextQty,
      boxCount: Math.floor(nextQty / Math.max(1, pcsPerBox)),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (
      !form.name.trim() ||
      !form.genericName.trim() ||
      !form.sku.trim() ||
      !form.batchNumber.trim() ||
      !form.manufacturer.trim()
    ) {
      setError('Please complete all required medication, SKU, batch, and manufacturer fields.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.expirationDate)) {
      setError('Expiration date must be in YYYY-MM-DD format.');
      return;
    }
    if (form.sellingPrice < 0 || form.costPrice < 0 || form.quantity < 0) {
      setError('Stock quantity and prices must be non-negative.');
      return;
    }
    if (safeBanigPerBox < 1 || safePcsPerBanig < 1) {
      setError('Banig per box and pieces per banig must be at least 1.');
      return;
    }

    setSaving(true);
    try {
      await onSubmit({
        ...form,
        boxCount: safeBoxes,
        banigPerBox: safeBanigPerBox,
        pcsPerBanig: safePcsPerBanig,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save medicine record.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-3 sm:p-4">
      <div
        className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden"
        role="dialog"
        aria-label={editingMedicine ? 'Edit Medication Batch' : 'Add Medication Batch'}
      >
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {editingMedicine ? 'Edit Medication Batch' : 'Add New Medication Batch'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Admin-only catalog entry with real-time stock and expiration tracking.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer shrink-0"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Drug Reference Search & Auto-Fill */}
          <div className="p-3.5 sm:p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
            <div className="space-y-2">
              <div>
                <p className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                  <Search className="w-3.5 h-3.5 text-emerald-700" />
                  Search Drug Reference to Auto-Fill
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  Search any medication, strength, or vitamin (e.g. &ldquo;Biogesic&rdquo;, &ldquo;Solmux Advance&rdquo;, &ldquo;Vitamins&rdquo;, &ldquo;Enervon-C&rdquo;) to view product pictures, brand details, and auto-fill packaging.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={drugSearchQuery}
                    onChange={(e) => handleSearchInputChange(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleDrugSearch();
                      }
                    }}
                    placeholder="Type any letter or drug name (e.g. A, B, P, Solmux, Vitamins)..."
                    className="w-full pl-8 pr-3 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                  />
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={searchingDrugs}
                    onClick={() => handleDrugSearch()}
                    className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {searchingDrugs ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Search className="w-3.5 h-3.5" />
                    )}
                    {searchingDrugs ? 'Searching...' : 'Search Drug'}
                  </button>
                  <button
                    type="button"
                    disabled={searchingDrugs}
                    onClick={() => handleDrugSearch('Vitamins & Supplements')}
                    className="inline-flex items-center justify-center px-3 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    All Vitamins
                  </button>
                </div>
              </div>

              {drugSearchError && (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  {drugSearchError}
                </p>
              )}

              {drugSearchResults.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200 overflow-hidden">
                  <div className="px-3 py-2 bg-slate-100/70 flex items-center justify-between text-[11px] font-medium text-slate-600">
                    <span>Select a match to auto-fill all drug fields ({drugSearchResults.length})</span>
                    <button
                      type="button"
                      onClick={() => setDrugSearchResults([])}
                      className="text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {drugSearchResults.map((item, idx) => (
                      <button
                        key={`${item.name}_${item.manufacturer}_${idx}`}
                        type="button"
                        onClick={() => applyDrugSuggestion(item)}
                        className="w-full text-left px-3 py-2.5 hover:bg-emerald-50/70 transition-colors flex items-start gap-3 cursor-pointer"
                      >
                        <DrugImage
                          sku={item.sku}
                          fallbackUrl={item.imageUrl}
                          alt={`${item.name} packaging`}
                          className="w-14 h-14 rounded-lg object-contain bg-white border border-slate-200 p-0.5 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="text-xs font-semibold text-slate-900">
                              {item.name}
                            </p>
                            <span className="text-[11px] font-medium text-slate-500">
                              · {item.genericName} ({item.strength} {item.dosageForm})
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-600 mt-0.5">
                            <span className="font-semibold text-emerald-800">
                              {item.brandLine || item.manufacturer}
                            </span>{' '}
                            · {item.productClassification} · {item.category}
                          </p>
                          {(item.indication || item.packagingLabel || item.summary) && (
                            <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                              {item.indication ? `${item.indication} · ` : ''}
                              {item.packagingLabel || item.summary}
                            </p>
                          )}
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <p className="text-xs font-mono font-semibold text-slate-900">
                            {formatCurrency(item.sellingPrice)} / pc
                          </p>
                          <p className="text-[11px] font-medium text-emerald-700 mt-0.5">
                            Auto-Fill &rarr;
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {selectedDrugDetails && (
              <div className="p-3 rounded-lg border bg-emerald-50/80 border-emerald-200 text-emerald-950 flex flex-col sm:flex-row sm:items-center gap-3">
                <DrugImage
                  sku={selectedDrugDetails.sku}
                  fallbackUrl={selectedDrugDetails.imageUrl}
                  alt={`${selectedDrugDetails.name} packaging`}
                  className="w-16 h-16 rounded-lg object-contain bg-white border border-emerald-200 p-1 shrink-0"
                />
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-emerald-900 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>
                        {selectedDrugDetails.name} · {selectedDrugDetails.strength}{' '}
                        {selectedDrugDetails.dosageForm}
                      </span>
                    </p>
                    <button
                      type="button"
                      onClick={() => setSelectedDrugDetails(null)}
                      className="text-[11px] text-emerald-700 hover:text-emerald-950 cursor-pointer shrink-0"
                    >
                      Hide
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-0.5 text-[11px] text-emerald-900">
                    <p className="truncate">
                      <span className="font-semibold">Brand / Maker:</span>{' '}
                      {selectedDrugDetails.brandLine || selectedDrugDetails.manufacturer}
                    </p>
                    <p className="truncate">
                      <span className="font-semibold">Generic:</span>{' '}
                      {selectedDrugDetails.genericName}
                    </p>
                    <p className="truncate">
                      <span className="font-semibold">Packaging:</span>{' '}
                      {selectedDrugDetails.packagingLabel ||
                        `${selectedDrugDetails.banigPerBox} banig × ${selectedDrugDetails.pcsPerBanig} pcs`}
                    </p>
                    <p className="truncate">
                      <span className="font-semibold">Indication:</span>{' '}
                      {selectedDrugDetails.indication || selectedDrugDetails.summary}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {error && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Product Name
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Biogesic 500 mg"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Brand
              </label>
              <input
                type="text"
                maxLength={100}
                value={form.brand ?? ''}
                onChange={(e) => setForm({ ...form, brand: e.target.value })}
                placeholder="e.g. Biogesic (optional)"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Generic Name
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={form.genericName}
                onChange={(e) => setForm({ ...form, genericName: e.target.value })}
                placeholder="e.g. Amoxicillin"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                SKU Code
              </label>
              <input
                type="text"
                required
                maxLength={40}
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                placeholder="e.g. RX-AMX-500"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Batch Number
              </label>
              <input
                type="text"
                required
                maxLength={50}
                value={form.batchNumber}
                onChange={(e) => setForm({ ...form, batchNumber: e.target.value })}
                placeholder="e.g. B26-AMX-09"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Therapeutic Category
              </label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Product Classification
              </label>
              <select
                value={form.productClassification}
                onChange={(e) => {
                  const nextClass = e.target.value as ProductClassification;
                  setForm({
                    ...form,
                    productClassification: nextClass,
                    requiresPrescription: isPrescriptionClassification(nextClass),
                  });
                }}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              >
                {PRODUCT_CLASSIFICATIONS.map((classification) => (
                  <option key={classification} value={classification}>
                    {classification}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Dosage Form
                </label>
                <select
                  value={form.dosageForm}
                  onChange={(e) =>
                    setForm({ ...form, dosageForm: e.target.value as DosageForm })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                >
                  {DOSAGE_FORMS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Strength
                </label>
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={form.strength}
                  onChange={(e) => setForm({ ...form, strength: e.target.value })}
                  placeholder="500 mg"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-start gap-4">
                <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-white">
                  {imagePreviewUrl ? (
                    <img
                      src={imagePreviewUrl}
                      alt={`${form.name || 'Product'} preview`}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <ImagePlus className="h-7 w-7 text-slate-300" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900">Product image</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Upload JPEG, PNG, or WebP. Images are resized and stored with this MongoDB product.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <label className={`inline-flex cursor-pointer items-center gap-2 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 ${processingImage ? 'pointer-events-none opacity-60' : ''}`}>
                      {processingImage ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImagePlus className="h-3.5 w-3.5" />}
                      {processingImage ? 'Processing…' : imagePreviewUrl ? 'Change image' : 'Upload image'}
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleProductImageChange}
                        disabled={processingImage || saving}
                        className="sr-only"
                      />
                    </label>
                    {imagePreviewUrl && (
                      <button
                        type="button"
                        onClick={removeProductImage}
                        disabled={processingImage || saving}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                      >
                        Remove image
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Shelf / Bin Location
              </label>
              <input
                type="text"
                required
                maxLength={40}
                value={form.storageLocation}
                onChange={(e) => setForm({ ...form, storageLocation: e.target.value })}
                placeholder="e.g. Bay A-02"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Drug Manufacturer
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  required={!customManufacturerMode}
                  value={
                    customManufacturerMode
                      ? '__custom__'
                      : manufacturerOptions.includes(form.manufacturer)
                      ? form.manufacturer
                      : ''
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '__custom__') {
                      setCustomManufacturerMode(true);
                      if (manufacturerOptions.includes(form.manufacturer)) {
                        setForm({ ...form, manufacturer: '' });
                      }
                    } else {
                      setCustomManufacturerMode(false);
                      setForm({ ...form, manufacturer: val });
                    }
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                >
                  <option value="" disabled>
                    Select pharmaceutical manufacturer...
                  </option>
                  {manufacturerOptions.map((mfr) => (
                    <option key={mfr} value={mfr}>
                      {mfr}
                    </option>
                  ))}
                  <option value="__custom__">+ Other / Enter Custom Manufacturer</option>
                </select>

                {(customManufacturerMode ||
                  (form.manufacturer !== '' && !manufacturerOptions.includes(form.manufacturer))) && (
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={form.manufacturer}
                    onChange={(e) => setForm({ ...form, manufacturer: e.target.value })}
                    placeholder="Enter custom drug manufacturer..."
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                  />
                )}
              </div>
            </div>
          </div>

          {/* Box -> Banig -> Pcs Packaging Breakdown */}
          <div className="pt-4 border-t border-slate-200 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <p className="text-xs font-semibold text-slate-800">
                Box &amp; Banig Stock Calculator
              </p>
              <p className="text-xs text-slate-500 font-mono tabular-nums">
                {safeBoxes} box × {safeBanigPerBox} banig/box × {safePcsPerBanig} pcs/banig ={' '}
                <span className="font-semibold text-emerald-700">
                  {form.quantity.toLocaleString()} total pcs
                </span>
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Boxes
                </label>
                <input
                  type="number"
                  min={0}
                  max={100000}
                  value={safeBoxes}
                  onChange={(e) => handlePackagingChange('boxCount', Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Banig / Box
                </label>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={safeBanigPerBox}
                  onChange={(e) => handlePackagingChange('banigPerBox', Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Pcs / Banig
                </label>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={safePcsPerBanig}
                  onChange={(e) => handlePackagingChange('pcsPerBanig', Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Total Pcs (Live Stock)
                </label>
                <input
                  type="number"
                  required
                  min={0}
                  max={1000000}
                  value={form.quantity}
                  onChange={(e) => handleTotalPcsChange(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm font-mono font-semibold text-emerald-800 bg-emerald-50/50 tabular-nums border border-emerald-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>
            </div>

            {breakdown.hasPackaging && (
              <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 tabular-nums">
                Current batch equivalence:{' '}
                <span className="font-mono font-semibold text-slate-900">
                  {breakdown.summaryLabel}
                </span>{' '}
                ({breakdown.totalBanig} full banig · {form.quantity} pcs total)
              </p>
            )}
          </div>

          <div className="pt-4 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Min Threshold (Pcs)
              </label>
              <input
                type="number"
                required
                min={0}
                max={100000}
                value={form.minStockLevel}
                onChange={(e) =>
                  setForm({ ...form, minStockLevel: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Cost / Pc (₱)
              </label>
              <input
                type="number"
                required
                min={0}
                step="0.01"
                value={form.costPrice}
                onChange={(e) => setForm({ ...form, costPrice: Number(e.target.value) })}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Retail / Pc (₱)
              </label>
              <input
                type="number"
                required
                min={0}
                step="0.01"
                value={form.sellingPrice}
                onChange={(e) =>
                  setForm({ ...form, sellingPrice: Number(e.target.value) })
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Expiration Date
              </label>
              <input
                type="date"
                required
                value={form.expirationDate}
                onChange={(e) =>
                  setForm({ ...form, expirationDate: e.target.value })
                }
                className="w-full px-2.5 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>
          </div>

          {/* Live Remaining Stock & Expiration Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div
              className={`rounded-lg border px-3.5 py-2.5 space-y-1 ${
                stockStatus.status === 'out_of_stock'
                  ? 'bg-red-50/70 border-red-200 text-red-950'
                  : stockStatus.status === 'low_stock'
                  ? 'bg-amber-50/70 border-amber-200 text-amber-950'
                  : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5 text-slate-600">
                  <Package className="w-3.5 h-3.5 text-emerald-700" />
                  Remaining Stock
                </span>
                <span
                  className={`text-[11px] font-semibold ${
                    stockStatus.status === 'out_of_stock'
                      ? 'text-red-700'
                      : stockStatus.status === 'low_stock'
                      ? 'text-amber-700'
                      : 'text-emerald-700'
                  }`}
                >
                  {stockStatus.label}
                </span>
              </div>
              <p className="text-sm font-mono font-semibold tabular-nums">
                {form.quantity.toLocaleString()} pcs remaining
              </p>
              <p className="text-[11px] text-slate-600 tabular-nums">
                {breakdown.hasPackaging
                  ? `${breakdown.summaryLabel} (${breakdown.totalBanig} banig)`
                  : 'Single-unit / bottle packaging'}{' '}
                · Min {form.minStockLevel.toLocaleString()} pcs · Retail{' '}
                {formatCurrency(form.quantity * form.sellingPrice)}
              </p>
            </div>

            <div
              className={`rounded-lg border px-3.5 py-2.5 space-y-1 ${
                expiryStatus.status === 'expired' || expiryStatus.status === 'critical'
                  ? 'bg-red-50/70 border-red-200 text-red-950'
                  : expiryStatus.status === 'expiring_soon' || expiryStatus.status === 'warning'
                  ? 'bg-amber-50/70 border-amber-200 text-amber-950'
                  : 'bg-slate-50 border-slate-200 text-slate-900'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5 text-slate-600">
                  {expiryStatus.status === 'expired' || expiryStatus.status === 'critical' ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
                  ) : (
                    <Calendar className="w-3.5 h-3.5 text-emerald-700" />
                  )}
                  Expiration Status
                </span>
                <span
                  className={`text-[11px] font-semibold tabular-nums ${
                    expiryStatus.status === 'expired' || expiryStatus.status === 'critical'
                      ? 'text-red-700'
                      : expiryStatus.status === 'expiring_soon' || expiryStatus.status === 'warning'
                      ? 'text-amber-700'
                      : 'text-emerald-700'
                  }`}
                >
                  {expiryStatus.label}
                </span>
              </div>
              <p className="text-sm font-mono font-semibold tabular-nums">
                Expires {formattedExpiry}
              </p>
              <p className="text-[11px] text-slate-600">
                {expiryStatus.status === 'expired'
                  ? 'Expired batch — blocked from POS checkout'
                  : expiryStatus.status === 'critical'
                  ? 'Critical window (≤ 14 days) — dispense priority'
                  : expiryStatus.status === 'expiring_soon'
                  ? 'Expiring within 30 days — monitor batch rotation'
                  : expiryStatus.status === 'warning'
                  ? 'Expiring within 60 days — plan stock turnover'
                  : 'Good shelf life — cleared for dispensing'}
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2">
            <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={form.requiresPrescription}
                onChange={(e) =>
                  setForm({ ...form, requiresPrescription: e.target.checked })
                }
                className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              Requires Prescription (Rx)
            </label>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 sm:flex-initial min-h-[40px] px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || processingImage}
                className="flex-1 sm:flex-initial min-h-[40px] px-5 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                {saving
                  ? 'Saving...'
                  : editingMedicine
                  ? 'Save Changes'
                  : 'Add Medicine'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
