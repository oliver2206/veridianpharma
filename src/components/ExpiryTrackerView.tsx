import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Edit3,
  PackageX,
  Search,
} from 'lucide-react';
import {
  formatCurrency,
  getExpiryStatus,
  getProductClassification,
  getStockPackagingBreakdown,
  PRODUCT_CLASSIFICATIONS,
} from '../lib/pharmacyUtils';
import { updateMedicine } from '../services/pharmacyService';
import { Medicine } from '../types/pharmacy';

interface ExpiryTrackerViewProps {
  medicines: Medicine[];
  onEditMedicine: (medicine: Medicine) => void;
}

type ExpiryWindowFilter =
  | 'top_12m'
  | 'expired'
  | '7d'
  | '30d'
  | '90d'
  | '180d'
  | '365d';

function formatMonthsAndDays(daysLeft: number): string {
  if (daysLeft < 0) {
    const overdue = Math.abs(daysLeft);
    return `Expired ${overdue} day${overdue === 1 ? '' : 's'} ago`;
  }
  if (daysLeft === 0) return 'Expires today (0d)';
  if (daysLeft < 30) return `${daysLeft} day${daysLeft === 1 ? '' : 's'} left`;
  const months = Math.floor(daysLeft / 30);
  const remDays = daysLeft % 30;
  return remDays > 0
    ? `${months} mo ${remDays}d left (${daysLeft}d)`
    : `${months} mo left (${daysLeft}d)`;
}

export function ExpiryTrackerView({
  medicines,
  onEditMedicine,
}: ExpiryTrackerViewProps) {
  const [windowFilter, setWindowFilter] = useState<ExpiryWindowFilter>('top_12m');
  const [searchTerm, setSearchTerm] = useState('');
  const [manufacturerFilter, setManufacturerFilter] = useState('All');
  const [classificationFilter, setClassificationFilter] = useState('All');
  const [hideZeroStock, setHideZeroStock] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const manufacturers = useMemo(() => {
    const set = new Set(medicines.map((m) => m.manufacturer.trim()).filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [medicines]);

  const enrichedSorted = useMemo(() => {
    return medicines
      .map((med) => ({
        med,
        exp: getExpiryStatus(med.expirationDate),
        classification: getProductClassification(med),
        packaging: getStockPackagingBreakdown(
          med.quantity,
          med.banigPerBox,
          med.pcsPerBanig
        ),
      }))
      .sort((a, b) => {
        if (a.exp.daysLeft !== b.exp.daysLeft) {
          return a.exp.daysLeft - b.exp.daysLeft;
        }
        return b.med.quantity - a.med.quantity;
      });
  }, [medicines]);

  const counts = useMemo(() => {
    let expired = 0;
    let d7 = 0;
    let d30 = 0;
    let d90 = 0;
    let d180 = 0;
    let d365 = 0;
    let top12m = 0;

    let expiredCost = 0;
    let critical30Units = 0;
    let mid180Count = 0;
    let mid180Units = 0;
    let late365Count = 0;
    let late365Units = 0;

    for (const item of enrichedSorted) {
      if (hideZeroStock && item.med.quantity <= 0) continue;
      const d = item.exp.daysLeft;

      if (d <= 365) top12m += 1;
      if (d < 0) {
        expired += 1;
        expiredCost += item.med.quantity * item.med.costPrice;
      } else {
        if (d <= 7) d7 += 1;
        if (d <= 30) {
          d30 += 1;
          critical30Units += item.med.quantity;
        }
        if (d <= 90) d90 += 1;
        if (d <= 180) d180 += 1;
        if (d <= 365) d365 += 1;

        if (d > 30 && d <= 180) {
          mid180Count += 1;
          mid180Units += item.med.quantity;
        } else if (d > 180 && d <= 365) {
          late365Count += 1;
          late365Units += item.med.quantity;
        }
      }
    }

    return {
      top12m,
      expired,
      d7,
      d30,
      d90,
      d180,
      d365,
      expiredCost,
      critical30Units,
      mid180Count,
      mid180Units,
      late365Count,
      late365Units,
    };
  }, [enrichedSorted, hideZeroStock]);

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();

    return enrichedSorted.filter(({ med, exp, classification }) => {
      if (hideZeroStock && med.quantity <= 0) return false;
      if (manufacturerFilter !== 'All' && med.manufacturer !== manufacturerFilter) {
        return false;
      }
      if (classificationFilter !== 'All' && classification !== classificationFilter) {
        return false;
      }

      const d = exp.daysLeft;
      if (windowFilter === 'top_12m' && d > 365) return false;
      if (windowFilter === 'expired' && d >= 0) return false;
      if (windowFilter === '7d' && !(d >= 0 && d <= 7)) return false;
      if (windowFilter === '30d' && !(d >= 0 && d <= 30)) return false;
      if (windowFilter === '90d' && !(d >= 0 && d <= 90)) return false;
      if (windowFilter === '180d' && !(d >= 0 && d <= 180)) return false;
      if (windowFilter === '365d' && !(d >= 0 && d <= 365)) return false;

      if (!q) return true;
      return (
        med.name.toLowerCase().includes(q) ||
        med.genericName.toLowerCase().includes(q) ||
        med.sku.toLowerCase().includes(q) ||
        med.batchNumber.toLowerCase().includes(q) ||
        med.manufacturer.toLowerCase().includes(q) ||
        classification.toLowerCase().includes(q)
      );
    });
  }, [
    enrichedSorted,
    hideZeroStock,
    manufacturerFilter,
    classificationFilter,
    windowFilter,
    searchTerm,
  ]);

  const handleClearExpiredStock = async (med: Medicine) => {
    setBusyId(med.id);
    try {
      await updateMedicine(med.id, { quantity: 0 });
    } finally {
      setBusyId(null);
    }
  };

  const windowTabs: Array<{
    key: ExpiryWindowFilter;
    label: string;
    count: number;
  }> = [
    { key: 'top_12m', label: 'Top: Expired & ≤12M', count: counts.top12m },
    { key: 'expired', label: 'Already Expired', count: counts.expired },
    { key: '7d', label: '≤ 7 Days', count: counts.d7 },
    { key: '30d', label: '≤ 30 Days', count: counts.d30 },
    { key: '90d', label: '≤ 3 Mos (90d)', count: counts.d90 },
    { key: '180d', label: '≤ 6 Mos (180d)', count: counts.d180 },
    { key: '365d', label: '≤ 12 Mos (365d)', count: counts.d365 },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Expiry Monitor (12 Months &rarr; Days)
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            FEFO priority list ranking already-expired batches and products expiring within 12 months down to exact days remaining at the top.
          </p>
        </div>

        <label className="inline-flex items-center gap-2 px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium text-slate-700 cursor-pointer shrink-0 self-start sm:self-auto">
          <input
            type="checkbox"
            checked={hideZeroStock}
            onChange={(e) => setHideZeroStock(e.target.checked)}
            className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
          />
          Hide 0-stock batches
        </label>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Already Expired</p>
          <p
            className={`text-xl sm:text-2xl font-bold font-mono tabular-nums mt-1.5 ${
              counts.expired > 0 ? 'text-red-700' : 'text-emerald-700'
            }`}
          >
            {counts.expired}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            Cost value: {formatCurrency(counts.expiredCost)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Expiring Within 30 Days</p>
          <p
            className={`text-xl sm:text-2xl font-bold font-mono tabular-nums mt-1.5 ${
              counts.d30 > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {counts.d30}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {counts.critical30Units.toLocaleString()} pcs · {counts.d7} within 7 days
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Expiring 1–6 Months</p>
          <p className="text-xl sm:text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1.5">
            {counts.mid180Count}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {counts.mid180Units.toLocaleString()} pcs (31–180 days)
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Expiring 6–12 Months</p>
          <p className="text-xl sm:text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1.5">
            {counts.late365Count}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {counts.late365Units.toLocaleString()} pcs (181–365 days)
          </p>
        </div>
      </div>

      {/* Filter Card & Sorted List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 space-y-3">
          {/* Expiry Window Tabs */}
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-lg overflow-x-auto">
            {windowTabs.map((tab) => {
              const active = windowFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setWindowFilter(tab.key)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`font-mono text-[11px] px-1.5 py-0.5 rounded ${
                      tab.key === 'expired' && tab.count > 0
                        ? 'bg-red-100 text-red-700'
                        : active
                        ? 'bg-emerald-50 text-emerald-800'
                        : 'bg-slate-200/70 text-slate-600'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search medicine, batch, SKU, or maker..."
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <select
              value={classificationFilter}
              onChange={(e) => setClassificationFilter(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg"
            >
              <option value="All">All Product Classifications</option>
              {PRODUCT_CLASSIFICATIONS.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>

            <select
              value={manufacturerFilter}
              onChange={(e) => setManufacturerFilter(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg"
            >
              <option value="All">All Drug Manufacturers ({manufacturers.length})</option>
              {manufacturers.map((mfr) => (
                <option key={mfr} value={mfr}>
                  {mfr}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <div className="p-12 text-center">
            <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-3" />
            <p className="text-sm font-semibold text-slate-900">
              No batches match this expiration window
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Try selecting &ldquo;Top: Expired &amp; ≤12M&rdquo; or clearing your search filters.
            </p>
          </div>
        ) : (
          <>
            {/* Mobile Cards (< md) */}
            <div className="md:hidden divide-y divide-slate-200">
              {filteredItems.map(({ med, exp, classification, packaging }, index) => {
                const isExpired = exp.daysLeft < 0;
                const isCritical = exp.daysLeft >= 0 && exp.daysLeft <= 14;
                const isSoon = exp.daysLeft > 14 && exp.daysLeft <= 30;
                const isMid = exp.daysLeft > 30 && exp.daysLeft <= 90;

                return (
                  <div
                    key={med.id}
                    className={`p-4 space-y-2.5 ${
                      isExpired ? 'bg-red-50/40' : isCritical ? 'bg-red-50/20' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] font-semibold text-slate-500 tabular-nums">
                            #{index + 1}
                          </span>
                          <p className="font-semibold text-sm text-slate-900 truncate">
                            {med.name}
                          </p>
                        </div>
                        <p className="text-xs text-slate-500 truncate mt-0.5">
                          {med.genericName} · {med.strength} {med.dosageForm}
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        <span
                          className={`inline-block px-2 py-0.5 text-[11px] font-mono font-semibold rounded border tabular-nums ${
                            isExpired || isCritical
                              ? 'bg-red-50 text-red-700 border-red-200'
                              : isSoon || isMid
                              ? 'bg-amber-50 text-amber-800 border-amber-200'
                              : 'bg-slate-50 text-slate-700 border-slate-200'
                          }`}
                        >
                          {formatMonthsAndDays(exp.daysLeft)}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 tabular-nums">
                      <p>
                        <span className="text-slate-400">Exp:</span>{' '}
                        <span className="font-mono font-medium text-slate-800">
                          {med.expirationDate}
                        </span>
                      </p>
                      <p>
                        <span className="text-slate-400">Stock:</span>{' '}
                        <span className="font-mono font-semibold text-slate-900">
                          {med.quantity.toLocaleString()} pcs
                        </span>
                      </p>
                      <p className="truncate">
                        <span className="text-slate-400">Batch:</span>{' '}
                        <span className="font-mono">{med.batchNumber}</span>
                      </p>
                      <p className="truncate">
                        <span className="text-slate-400">Maker:</span> {med.manufacturer}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                      <span className="text-slate-500 truncate">
                        {classification} ·{' '}
                        {packaging.hasPackaging ? packaging.summaryLabel : med.storageLocation}
                      </span>
                      <div className="inline-flex items-center gap-2 shrink-0">
                        {isExpired && med.quantity > 0 && (
                          <button
                            type="button"
                            disabled={busyId === med.id}
                            onClick={() => handleClearExpiredStock(med)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded cursor-pointer disabled:opacity-50"
                          >
                            <PackageX className="w-3.5 h-3.5" />
                            Clear Stock
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onEditMedicine(med)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Edit
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table (md+) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4">Priority</th>
                    <th className="py-2.5 px-3">Product &amp; Maker</th>
                    <th className="py-2.5 px-3">Batch / Shelf</th>
                    <th className="py-2.5 px-3 text-right">Remaining Stock</th>
                    <th className="py-2.5 px-3">Expiration Date</th>
                    <th className="py-2.5 px-3">Time Left (12M &rarr; Days)</th>
                    <th className="py-2.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {filteredItems.map(({ med, exp, classification, packaging }, index) => {
                    const isExpired = exp.daysLeft < 0;
                    const isCritical = exp.daysLeft >= 0 && exp.daysLeft <= 14;
                    const isSoon = exp.daysLeft > 14 && exp.daysLeft <= 30;
                    const isMid = exp.daysLeft > 30 && exp.daysLeft <= 90;

                    return (
                      <tr
                        key={med.id}
                        className={`hover:bg-slate-50/80 transition-colors ${
                          isExpired ? 'bg-red-50/35' : isCritical ? 'bg-red-50/15' : ''
                        }`}
                      >
                        <td className="py-3 px-4 align-top font-mono text-xs font-semibold text-slate-500 tabular-nums">
                          #{index + 1}
                        </td>
                        <td className="py-3 px-3 align-top">
                          <p className="font-semibold text-slate-900">{med.name}</p>
                          <p className="text-xs text-slate-500">
                            {med.genericName} · {med.strength} {med.dosageForm}
                          </p>
                          <p className="text-[11px] text-slate-600 mt-0.5">
                            <span className="font-medium text-emerald-800">{classification}</span>{' '}
                            · {med.manufacturer}
                          </p>
                        </td>
                        <td className="py-3 px-3 align-top text-xs">
                          <p className="font-mono font-medium text-slate-800">{med.batchNumber}</p>
                          <p className="text-slate-500 mt-0.5">
                            {med.sku} · {med.storageLocation}
                          </p>
                        </td>
                        <td className="py-3 px-3 align-top text-right tabular-nums">
                          <p className="font-mono font-semibold text-slate-900">
                            {med.quantity.toLocaleString()} pcs
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {packaging.hasPackaging
                              ? packaging.summaryLabel
                              : 'Single unit'}
                          </p>
                        </td>
                        <td className="py-3 px-3 align-top font-mono text-xs text-slate-800 tabular-nums">
                          {med.expirationDate}
                        </td>
                        <td className="py-3 px-3 align-top">
                          <div className="inline-flex items-center gap-1.5">
                            {isExpired || isCritical ? (
                              <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                            ) : (
                              <CalendarClock
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  isSoon || isMid ? 'text-amber-600' : 'text-slate-500'
                                }`}
                              />
                            )}
                            <span
                              className={`text-xs font-mono font-semibold tabular-nums ${
                                isExpired || isCritical
                                  ? 'text-red-700'
                                  : isSoon || isMid
                                  ? 'text-amber-800'
                                  : 'text-slate-700'
                              }`}
                            >
                              {formatMonthsAndDays(exp.daysLeft)}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 align-top text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {isExpired && med.quantity > 0 && (
                              <button
                                type="button"
                                disabled={busyId === med.id}
                                onClick={() => handleClearExpiredStock(med)}
                                title="Set expired batch stock to 0"
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-md cursor-pointer disabled:opacity-50"
                              >
                                <PackageX className="w-3.5 h-3.5" />
                                Clear
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onEditMedicine(med)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-md cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              Edit
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
