import React, { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  Building2,
  Database,
  Edit3,
  PackagePlus,
  Plus,
  Receipt,
  Search,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  formatCurrency,
  getExpiryStatus,
  getProductClassification,
  getStockPackagingBreakdown,
  getStockStatus,
  PRODUCT_CLASSIFICATIONS,
} from '../lib/pharmacyUtils';
import {
  addMedicine,
  deleteMedicine,
  deleteStaffInvite,
  inviteStaffMember,
  seedSampleData,
  updateMedicine,
  updateStaffMember,
  voidSale,
} from '../services/pharmacyService';
import {
  Medicine,
  MedicineFormValues,
  SaleRecord,
  StaffInvite,
  StaffMember,
  UserRole,
} from '../types/pharmacy';
import { ExpiryTrackerView } from './ExpiryTrackerView';
import { DrugImage } from './DrugImage';
import { MedicineModal } from './MedicineModal';
import { SalesAnalyticsView } from './SalesAnalyticsView';

export type AdminSection =
  | 'inventory'
  | 'expiry_tracker'
  | 'analytics'
  | 'sales_history'
  | 'staff';

interface AdminDashboardProps {
  section: AdminSection;
  medicines: Medicine[];
  sales: SaleRecord[];
  staffList: StaffMember[];
  staffInvites: StaffInvite[];
  currentUser: StaffMember;
  focusedMedicineId: string | null;
  onClearFocusedMedicine: () => void;
  openAddModalSignal: number;
}

type InventoryFilter =
  | 'all'
  | 'expired'
  | 'expiring_soon'
  | 'expiring_12m'
  | 'low_stock'
  | 'healthy';

export function AdminDashboard({
  section,
  medicines,
  sales,
  staffList,
  staffInvites,
  currentUser,
  focusedMedicineId,
  onClearFocusedMedicine,
  openAddModalSignal,
}: AdminDashboardProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<InventoryFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [classificationFilter, setClassificationFilter] = useState('All');
  const [manufacturerFilter, setManufacturerFilter] = useState('All');
  const [inventoryViewMode, setInventoryViewMode] = useState<'batches' | 'by_manufacturer'>('batches');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingMed, setEditingMed] = useState<Medicine | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [restockBusyId, setRestockBusyId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const [salesSearch, setSalesSearch] = useState('');
  const [salesDateFilter, setSalesDateFilter] = useState('');
  const [expandedSaleId, setExpandedSaleId] = useState<string | null>(null);
  const [confirmVoidId, setConfirmVoidId] = useState<string | null>(null);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<UserRole>('seller');
  const [inviting, setInviting] = useState(false);
  const [inviteMessage, setInviteMessage] = useState<string | null>(null);

  useEffect(() => {
    if (openAddModalSignal > 0) {
      setEditingMed(null);
      setModalOpen(true);
    }
  }, [openAddModalSignal]);

  useEffect(() => {
    if (focusedMedicineId) {
      const med = medicines.find((m) => m.id === focusedMedicineId);
      if (med) {
        setSearchTerm(med.sku);
        setStatusFilter('all');
        setCategoryFilter('All');
        setClassificationFilter('All');
        setManufacturerFilter('All');
      }
      onClearFocusedMedicine();
    }
  }, [focusedMedicineId, medicines, onClearFocusedMedicine]);

  const categories = useMemo(() => {
    const set = new Set(medicines.map((m) => m.category));
    return ['All', ...Array.from(set).sort()];
  }, [medicines]);

  const manufacturers = useMemo(() => {
    const set = new Set(medicines.map((m) => m.manufacturer.trim()).filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [medicines]);

  const inventoryStats = useMemo(() => {
    let totalUnits = 0;
    let expiredCount = 0;
    let expiringSoonCount = 0;
    let lowStockCount = 0;
    let inventoryCostValue = 0;

    for (const m of medicines) {
      totalUnits += m.quantity;
      inventoryCostValue += m.quantity * m.costPrice;
      const exp = getExpiryStatus(m.expirationDate);
      if (exp.daysLeft < 0 && m.quantity > 0) expiredCount += 1;
      else if (exp.daysLeft >= 0 && exp.daysLeft <= 30 && m.quantity > 0) expiringSoonCount += 1;
      if (m.quantity <= m.minStockLevel) lowStockCount += 1;
    }

    return {
      totalSkus: medicines.length,
      totalUnits,
      expiredCount,
      expiringSoonCount,
      lowStockCount,
      inventoryCostValue,
    };
  }, [medicines]);

  const filteredMedicines = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const matched = medicines.filter((m) => {
      if (categoryFilter !== 'All' && m.category !== categoryFilter) return false;
      const classification = getProductClassification(m);
      if (classificationFilter !== 'All' && classification !== classificationFilter) return false;
      if (manufacturerFilter !== 'All' && m.manufacturer !== manufacturerFilter) return false;

      const exp = getExpiryStatus(m.expirationDate);
      if (statusFilter === 'expired' && !(exp.daysLeft < 0 && m.quantity > 0)) return false;
      if (
        statusFilter === 'expiring_soon' &&
        !(exp.daysLeft >= 0 && exp.daysLeft <= 30 && m.quantity > 0)
      ) {
        return false;
      }
      if (
        statusFilter === 'expiring_12m' &&
        !(exp.daysLeft <= 365)
      ) {
        return false;
      }
      if (statusFilter === 'low_stock' && m.quantity > m.minStockLevel) return false;
      if (
        statusFilter === 'healthy' &&
        (exp.daysLeft <= 30 || m.quantity <= m.minStockLevel)
      ) {
        return false;
      }

      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.genericName.toLowerCase().includes(q) ||
        m.sku.toLowerCase().includes(q) ||
        (m.brand ?? '').toLowerCase().includes(q) ||
        m.batchNumber.toLowerCase().includes(q) ||
        m.manufacturer.toLowerCase().includes(q) ||
        classification.toLowerCase().includes(q)
      );
    });

    if (
      statusFilter === 'expired' ||
      statusFilter === 'expiring_soon' ||
      statusFilter === 'expiring_12m'
    ) {
      return [...matched].sort(
        (a, b) =>
          getExpiryStatus(a.expirationDate).daysLeft -
          getExpiryStatus(b.expirationDate).daysLeft
      );
    }

    return matched;
  }, [medicines, searchTerm, statusFilter, categoryFilter, classificationFilter, manufacturerFilter]);

  const manufacturerGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        manufacturer: string;
        items: Medicine[];
        totalPcs: number;
        totalCostValue: number;
        totalRetailValue: number;
      }
    >();

    for (const med of filteredMedicines) {
      const mfr = med.manufacturer.trim() || 'Unspecified Manufacturer';
      const existing = map.get(mfr);
      if (existing) {
        existing.items.push(med);
        existing.totalPcs += med.quantity;
        existing.totalCostValue += med.quantity * med.costPrice;
        existing.totalRetailValue += med.quantity * med.sellingPrice;
      } else {
        map.set(mfr, {
          manufacturer: mfr,
          items: [med],
          totalPcs: med.quantity,
          totalCostValue: med.quantity * med.costPrice,
          totalRetailValue: med.quantity * med.sellingPrice,
        });
      }
    }

    return Array.from(map.values()).sort((a, b) =>
      a.manufacturer.localeCompare(b.manufacturer)
    );
  }, [filteredMedicines]);

  const filteredSales = useMemo(() => {
    const q = salesSearch.trim().toLowerCase();
    return sales.filter((s) => {
      if (salesDateFilter && s.saleDate !== salesDateFilter) return false;
      if (!q) return true;
      return (
        s.receiptNumber.toLowerCase().includes(q) ||
        s.sellerName.toLowerCase().includes(q) ||
        s.customerLabel.toLowerCase().includes(q) ||
        s.items.some((i) => i.medicineName.toLowerCase().includes(q))
      );
    });
  }, [sales, salesSearch, salesDateFilter]);

  const handleSaveMedicine = async (values: MedicineFormValues) => {
    if (editingMed) {
      await updateMedicine(editingMed.id, values);
    } else {
      await addMedicine(values, currentUser.uid);
    }
  };

  const handleQuickRestock = async (med: Medicine, delta: number) => {
    setRestockBusyId(med.id);
    try {
      await updateMedicine(med.id, { quantity: med.quantity + delta });
    } finally {
      setRestockBusyId(null);
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await seedSampleData(currentUser.uid, currentUser.displayName);
    } finally {
      setSeeding(false);
    }
  };

  const handleInviteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setInviting(true);
    setInviteMessage(null);
    try {
      await inviteStaffMember({
        email: inviteEmail,
        displayName: inviteName || inviteEmail.split('@')[0],
        role: inviteRole,
        adminUid: currentUser.uid,
      });
      setInviteEmail('');
      setInviteName('');
      setInviteMessage('Staff pre-authorization saved.');
    } finally {
      setInviting(false);
    }
  };

  if (section === 'expiry_tracker') {
    return (
      <>
        <ExpiryTrackerView
          medicines={medicines}
          onEditMedicine={(med) => {
            setEditingMed(med);
            setModalOpen(true);
          }}
        />
        <MedicineModal
          key={editingMed ? editingMed.id : modalOpen ? 'new_med_open' : 'new_med_closed'}
          open={modalOpen}
          editingMedicine={editingMed}
          existingManufacturers={manufacturers}
          onClose={() => {
            setModalOpen(false);
            setEditingMed(null);
          }}
          onSubmit={handleSaveMedicine}
        />
      </>
    );
  }

  if (section === 'analytics') {
    return <SalesAnalyticsView sales={sales} medicines={medicines} />;
  }

  if (section === 'sales_history') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">All Sales History</h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Immutable pharmacy checkout ledger across all seller counters with line-item profit attribution.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="date"
              value={salesDateFilter}
              onChange={(e) => setSalesDateFilter(e.target.value)}
              className="w-full sm:w-auto px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
            {salesDateFilter && (
              <button
                type="button"
                onClick={() => setSalesDateFilter('')}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Clear Date
              </button>
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
            <div className="relative flex-1 sm:max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={salesSearch}
                onChange={(e) => setSalesSearch(e.target.value)}
                placeholder="Search receipt #, medication, seller, or customer..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>
            <span className="text-xs text-slate-500 tabular-nums shrink-0">
              {filteredSales.length} receipt(s)
            </span>
          </div>

          {filteredSales.length === 0 ? (
            <div className="p-12 text-center">
              <Receipt className="w-8 h-8 text-slate-300 mx-auto mb-3" />
              <p className="text-sm font-medium text-slate-900">No sales records found</p>
              <p className="text-xs text-slate-500 mt-1">
                Completed checkouts from Seller POS will appear here in real time.
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Sales Cards (< md) */}
              <div className="md:hidden divide-y divide-slate-200">
                {filteredSales.map((sale) => {
                  const expanded = expandedSaleId === sale.id;
                  const confirmingVoid = confirmVoidId === sale.id;

                  return (
                    <div key={sale.id} className="p-4 space-y-2.5">
                      <div
                        onClick={() => setExpandedSaleId(expanded ? null : sale.id)}
                        className="flex items-start justify-between gap-3 cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="font-mono text-sm font-semibold text-slate-900 truncate">
                            {sale.receiptNumber}
                          </p>
                          <p className="text-xs font-mono text-slate-500 tabular-nums mt-0.5">
                            {sale.saleDate} · {String(sale.saleHour).padStart(2, '0')}:00
                          </p>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <p className="font-mono text-sm font-semibold text-slate-900">
                            {formatCurrency(sale.totalRevenue)}
                          </p>
                          <p className="font-mono text-xs font-semibold text-emerald-700">
                            +{formatCurrency(sale.totalProfit)} profit
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                        <span className="truncate">
                          {sale.sellerName} · {sale.customerLabel} ({sale.paymentMethod})
                        </span>
                        <span className="font-mono tabular-nums">{sale.itemCount} unit(s)</span>
                      </div>

                      {expanded && (
                        <div className="pt-2 border-t border-slate-200 space-y-1 text-xs text-slate-600">
                          {sale.items.map((item, idx) => (
                            <p key={`${sale.id}_mi_${idx}`} className="tabular-nums">
                              {item.medicineName} ({item.batchNumber}) × {item.quantity} — Rev{' '}
                              {formatCurrency(item.lineRevenue)} · Profit{' '}
                              {formatCurrency(item.lineProfit)}
                            </p>
                          ))}
                          {sale.amountTendered !== undefined && (
                            <p className="pt-1 text-slate-500 tabular-nums">
                              Buyer Paid {formatCurrency(sale.amountTendered)} · Change{' '}
                              {formatCurrency(sale.changeDue ?? 0)}
                            </p>
                          )}
                        </div>
                      )}

                      <div className="pt-1 flex items-center justify-between gap-3 text-xs">
                        <button
                          type="button"
                          onClick={() => setExpandedSaleId(expanded ? null : sale.id)}
                          className="text-slate-600 font-medium underline cursor-pointer"
                        >
                          {expanded ? 'Hide line items' : `View ${sale.items.length} item(s)`}
                        </button>

                        {sale.status === 'voided' ? (
                          <span className="font-medium text-red-700">Voided</span>
                        ) : confirmingVoid ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                await voidSale(sale.id);
                                setConfirmVoidId(null);
                              }}
                              className="px-2.5 py-1 bg-red-600 text-white rounded font-medium cursor-pointer"
                            >
                              Confirm Void
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmVoidId(null)}
                              className="text-slate-600 hover:text-slate-900 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-3">
                            <span className="font-medium text-emerald-700">Completed</span>
                            <button
                              type="button"
                              onClick={() => setConfirmVoidId(sale.id)}
                              className="inline-flex items-center gap-1 text-slate-500 hover:text-red-600 cursor-pointer"
                            >
                              <Ban className="w-3.5 h-3.5" />
                              Void
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop & Tablet Table (md+) */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                      <th className="py-2.5 px-4">Receipt</th>
                      <th className="py-2.5 px-3">Date &amp; Hour</th>
                      <th className="py-2.5 px-3">Seller</th>
                      <th className="py-2.5 px-3">Payment / Ref</th>
                      <th className="py-2.5 px-3 text-right">Units</th>
                      <th className="py-2.5 px-3 text-right">Revenue</th>
                      <th className="py-2.5 px-3 text-right">Profit</th>
                      <th className="py-2.5 px-4 text-right">Status / Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {filteredSales.map((sale) => {
                      const expanded = expandedSaleId === sale.id;
                      const confirmingVoid = confirmVoidId === sale.id;

                      return (
                        <tr
                          key={sale.id}
                          className="hover:bg-slate-50/80 transition-colors"
                        >
                          <td
                            onClick={() => setExpandedSaleId(expanded ? null : sale.id)}
                            className="py-3 px-4 align-top cursor-pointer"
                          >
                            <p className="font-mono font-medium text-slate-900">
                              {sale.receiptNumber}
                            </p>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {expanded ? 'Hide line items' : `${sale.items.length} line item(s)`}
                            </p>
                            {expanded && (
                              <div className="mt-2 pt-2 border-t border-slate-200 space-y-1 text-xs text-slate-600">
                                {sale.items.map((item, idx) => (
                                  <p key={`${sale.id}_i_${idx}`} className="tabular-nums">
                                    {item.medicineName} ({item.batchNumber}) × {item.quantity} — Rev{' '}
                                    {formatCurrency(item.lineRevenue)} · Profit{' '}
                                    {formatCurrency(item.lineProfit)}
                                  </p>
                                ))}
                                {sale.amountTendered !== undefined && (
                                  <p className="pt-1 text-slate-500 tabular-nums">
                                    Buyer Paid {formatCurrency(sale.amountTendered)} · Change{' '}
                                    {formatCurrency(sale.changeDue ?? 0)}
                                  </p>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 align-top text-xs font-mono text-slate-700 tabular-nums">
                            {sale.saleDate} · {String(sale.saleHour).padStart(2, '0')}:00
                          </td>
                          <td className="py-3 px-3 align-top text-xs text-slate-700">
                            {sale.sellerName}
                          </td>
                          <td className="py-3 px-3 align-top text-xs text-slate-600">
                            <p className="text-slate-800">{sale.customerLabel}</p>
                            <p className="text-slate-500">{sale.paymentMethod}</p>
                          </td>
                          <td className="py-3 px-3 align-top text-right font-mono tabular-nums text-slate-700">
                            {sale.itemCount}
                          </td>
                          <td className="py-3 px-3 align-top text-right font-mono tabular-nums text-slate-900">
                            {formatCurrency(sale.totalRevenue)}
                          </td>
                          <td className="py-3 px-3 align-top text-right font-mono font-semibold tabular-nums text-emerald-700">
                            {formatCurrency(sale.totalProfit)}
                          </td>
                          <td className="py-3 px-4 align-top text-right text-xs">
                            {sale.status === 'voided' ? (
                              <span className="font-medium text-red-700">Voided</span>
                            ) : confirmingVoid ? (
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await voidSale(sale.id);
                                    setConfirmVoidId(null);
                                  }}
                                  className="px-2 py-1 bg-red-600 text-white rounded font-medium cursor-pointer"
                                >
                                  Confirm Void
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmVoidId(null)}
                                  className="text-slate-600 hover:text-slate-900 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-3">
                                <span className="font-medium text-emerald-700">Completed</span>
                                <button
                                  type="button"
                                  onClick={() => setConfirmVoidId(sale.id)}
                                  title="Void transaction"
                                  className="text-slate-400 hover:text-red-600 transition-colors cursor-pointer"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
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

  if (section === 'staff') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Staff &amp; Role Access</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Assign Admin or Seller roles. Sellers can search inventory and run POS checkout only; Admins manage stock, pricing, and profit analytics.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-slate-700" />
                <h2 className="text-sm font-semibold text-slate-900">
                  Registered Pharmacy Staff ({staffList.length})
                </h2>
              </div>
            </div>

            {/* Mobile Staff Cards (< md) */}
            <div className="md:hidden divide-y divide-slate-200">
              {staffList.map((member) => {
                const isSelf = member.uid === currentUser.uid;
                return (
                  <div key={member.uid} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-medium text-sm text-slate-900 truncate">
                          {member.displayName} {isSelf ? '(You)' : ''}
                        </p>
                        <p className="text-xs text-slate-500 truncate">{member.email}</p>
                      </div>
                      <span
                        className={`text-xs font-medium shrink-0 ${
                          member.active ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {member.active ? 'Active' : 'Suspended'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <select
                        value={member.role}
                        disabled={isSelf}
                        onChange={(e) =>
                          updateStaffMember(member.uid, {
                            role: e.target.value as UserRole,
                          })
                        }
                        className="flex-1 min-h-[38px] px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-md bg-white disabled:opacity-60"
                      >
                        <option value="admin">Admin</option>
                        <option value="seller">Seller (POS Only)</option>
                      </select>
                      <button
                        type="button"
                        disabled={isSelf}
                        onClick={() =>
                          updateStaffMember(member.uid, { active: !member.active })
                        }
                        className="min-h-[38px] px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-md hover:bg-slate-100 disabled:opacity-40 cursor-pointer shrink-0"
                      >
                        {member.active ? 'Suspend' : 'Reactivate'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop & Tablet Staff Table (md+) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4">Staff Member</th>
                    <th className="py-2.5 px-3">Role</th>
                    <th className="py-2.5 px-3">Access Status</th>
                    <th className="py-2.5 px-4 text-right">Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {staffList.map((member) => {
                    const isSelf = member.uid === currentUser.uid;
                    return (
                      <tr key={member.uid} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4">
                          <p className="font-medium text-slate-900">
                            {member.displayName} {isSelf ? '(You)' : ''}
                          </p>
                          <p className="text-xs text-slate-500">{member.email}</p>
                        </td>
                        <td className="py-3 px-3">
                          <select
                            value={member.role}
                            disabled={isSelf}
                            onChange={(e) =>
                              updateStaffMember(member.uid, {
                                role: e.target.value as UserRole,
                              })
                            }
                            className="px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-md bg-white disabled:opacity-60"
                          >
                            <option value="admin">Admin</option>
                            <option value="seller">Seller (POS Only)</option>
                          </select>
                        </td>
                        <td className="py-3 px-3 text-xs font-medium">
                          <span
                            className={
                              member.active ? 'text-emerald-700' : 'text-red-700'
                            }
                          >
                            {member.active ? 'Active' : 'Suspended'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            disabled={isSelf}
                            onClick={() =>
                              updateStaffMember(member.uid, { active: !member.active })
                            }
                            className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-md hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                          >
                            {member.active ? 'Suspend' : 'Reactivate'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="lg:col-span-4 space-y-6">
            <form
              onSubmit={handleInviteSubmit}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-emerald-700" />
                <h2 className="text-sm font-semibold text-slate-900">
                  Pre-Authorize Staff Email
                </h2>
              </div>

              {inviteMessage && (
                <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800">
                  {inviteMessage}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Google Account Email
                </label>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="pharmacist@clinic.org"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Staff Display Name
                </label>
                <input
                  type="text"
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="Dr. Elena Vance"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Assigned Role
                </label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="seller">Seller (POS Counter Only)</option>
                  <option value="admin">Admin (Full Console)</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={inviting}
                className="w-full py-2 px-4 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                {inviting ? 'Saving...' : 'Authorize Email'}
              </button>
            </form>

            {staffInvites.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-3 border-b border-slate-200">
                  <h3 className="text-xs font-semibold text-slate-900">
                    Pending Pre-Authorizations ({staffInvites.length})
                  </h3>
                </div>
                <div className="divide-y divide-slate-200">
                  {staffInvites.map((inv) => (
                    <div
                      key={inv.id}
                      className="px-5 py-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900 truncate">
                          {inv.displayName}
                        </p>
                        <p className="text-slate-500 truncate">
                          {inv.email} · {inv.role}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteStaffInvite(inv.id)}
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                        aria-label="Remove invite"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Default: Inventory & Batches Section (Admin-only product management)
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Inventory &amp; Batch Expiration Control
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Add products, monitor live stock deductions from Seller POS, and manage expiring batches.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          {medicines.length === 0 && (
            <button
              type="button"
              onClick={handleSeed}
              disabled={seeding}
              className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Database className="w-3.5 h-3.5" />
              {seeding ? 'Loading Sample Data...' : 'Load Sample Pharmacy Data'}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setEditingMed(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <PackagePlus className="w-4 h-4" />
            Add Medicine
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Catalog SKUs</p>
          <p className="text-xl sm:text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1.5">
            {inventoryStats.totalSkus}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {inventoryStats.totalUnits} total units on shelf
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Inventory Cost Value</p>
          <p className="text-xl sm:text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1.5">
            {formatCurrency(inventoryStats.inventoryCostValue)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Live stock valuation at cost
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Expiry Alerts (&le;30d)</p>
          <p
            className={`text-xl sm:text-2xl font-bold font-mono tabular-nums mt-1.5 ${
              inventoryStats.expiredCount > 0
                ? 'text-red-700'
                : inventoryStats.expiringSoonCount > 0
                ? 'text-amber-700'
                : 'text-emerald-700'
            }`}
          >
            {inventoryStats.expiredCount + inventoryStats.expiringSoonCount}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {inventoryStats.expiredCount} expired · {inventoryStats.expiringSoonCount} expiring soon
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Low / Out of Stock</p>
          <p
            className={`text-xl sm:text-2xl font-bold font-mono tabular-nums mt-1.5 ${
              inventoryStats.lowStockCount > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {inventoryStats.lowStockCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Batches at or below min threshold
          </p>
        </div>
      </div>

      {/* Inventory Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 lg:max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search medicine, generic, SKU, batch, classification, or manufacturer..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setInventoryViewMode('batches')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    inventoryViewMode === 'batches'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All Batches
                </button>
                <button
                  type="button"
                  onClick={() => setInventoryViewMode('by_manufacturer')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    inventoryViewMode === 'by_manufacturer'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5" />
                  By Manufacturer ({manufacturerGroups.length})
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1">
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === 'All' ? 'All Categories' : cat}
                  </option>
                ))}
              </select>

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

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
              {(
                [
                  ['all', 'All'],
                  ['expired', 'Expired'],
                  ['expiring_soon', 'Expiring ≤30d'],
                  ['expiring_12m', 'Expiring ≤12M'],
                  ['low_stock', 'Low Stock'],
                  ['healthy', 'Healthy'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    statusFilter === key
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {medicines.length === 0 ? (
          <div className="p-12 text-center">
            <PackagePlus className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <p className="text-sm font-semibold text-slate-900">
              No medications in inventory yet
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              Add your first medication batch manually or load the sample pharmacy catalog with 7 days of sales history to explore expiration alerts and profit reports.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setEditingMed(null);
                  setModalOpen(true);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer"
              >
                <PackagePlus className="w-4 h-4" />
                Add First Medicine
              </button>
              <button
                type="button"
                onClick={handleSeed}
                disabled={seeding}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer disabled:opacity-50"
              >
                <Database className="w-4 h-4" />
                {seeding ? 'Seeding Database...' : 'Load Sample Pharmacy Data'}
              </button>
            </div>
          </div>
        ) : filteredMedicines.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-medium text-slate-900">No batches match this filter</p>
            <p className="text-xs text-slate-500 mt-1">
              Clear your search or switch to All to view full inventory.
            </p>
          </div>
        ) : inventoryViewMode === 'by_manufacturer' ? (
          <div className="divide-y divide-slate-200">
            {manufacturerGroups.map((group) => (
              <div key={group.manufacturer} className="p-4 sm:p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                      <Building2 className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-slate-900 truncate">
                        {group.manufacturer}
                      </h3>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {group.items.length} drug batch{group.items.length === 1 ? '' : 'es'} ·{' '}
                        {group.totalPcs.toLocaleString()} total pcs on shelf
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4 text-xs tabular-nums sm:text-right">
                    <div>
                      <span className="text-slate-400">Cost Val: </span>
                      <span className="font-mono font-semibold text-slate-800">
                        {formatCurrency(group.totalCostValue)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400">Retail Val: </span>
                      <span className="font-mono font-semibold text-emerald-700">
                        {formatCurrency(group.totalRetailValue)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {group.items.map((med) => {
                    const expiry = getExpiryStatus(med.expirationDate);
                    const stock = getStockStatus(med.quantity, med.minStockLevel);
                    const classification = getProductClassification(med);
                    const packaging = getStockPackagingBreakdown(
                      med.quantity,
                      med.banigPerBox,
                      med.pcsPerBanig
                    );
                    const restockDelta = packaging.hasPackaging ? packaging.pcsPerBox : 25;

                    return (
                      <div
                        key={med.id}
                        className={`p-3.5 rounded-lg border border-slate-200 flex items-start justify-between gap-3 ${
                          expiry.status === 'expired' ? 'bg-red-50/40' : 'bg-slate-50/50'
                        }`}
                      >
                        <div className="min-w-0 space-y-1">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {med.name}
                          </p>
                          <p className="text-xs text-slate-600 truncate">
                            {med.genericName} · {med.strength} {med.dosageForm}
                          </p>
                          <p className="text-xs text-slate-500 tabular-nums">
                            <span className="font-medium text-emerald-800">{classification}</span>{' '}
                            · {med.category} · <span className="font-mono">{med.sku}</span>
                          </p>
                          <p className="text-xs tabular-nums">
                            <span
                              className={`font-mono font-semibold ${
                                stock.status === 'out_of_stock'
                                  ? 'text-red-700'
                                  : stock.status === 'low_stock'
                                  ? 'text-amber-700'
                                  : 'text-slate-900'
                              }`}
                            >
                              {med.quantity} pcs
                            </span>
                            {packaging.hasPackaging && (
                              <span className="text-slate-500"> · {packaging.summaryLabel}</span>
                            )}
                            <span className="text-slate-400"> · Exp {med.expirationDate}</span>
                          </p>
                        </div>

                        <div className="flex flex-col items-end gap-2 shrink-0">
                          <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                            {formatCurrency(med.sellingPrice)}
                          </span>
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleQuickRestock(med, restockDelta)}
                              disabled={restockBusyId === med.id}
                              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md cursor-pointer disabled:opacity-50"
                            >
                              <Plus className="w-3 h-3" />
                              {packaging.hasPackaging ? '1 Box' : '25'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMed(med);
                                setModalOpen(true);
                              }}
                              aria-label="Edit batch"
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-white border border-slate-200 rounded-md cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <>
            {/* Mobile Inventory Cards (< md) */}
            <div className="md:hidden divide-y divide-slate-200">
              {filteredMedicines.map((med) => {
                const expiry = getExpiryStatus(med.expirationDate);
                const stock = getStockStatus(med.quantity, med.minStockLevel);
                const packaging = getStockPackagingBreakdown(
                  med.quantity,
                  med.banigPerBox,
                  med.pcsPerBanig
                );
                const restockDelta = packaging.hasPackaging ? packaging.pcsPerBox : 25;
                const marginPct =
                  med.sellingPrice > 0
                    ? ((med.sellingPrice - med.costPrice) / med.sellingPrice) * 100
                    : 0;
                const classification = getProductClassification(med);
                const confirmingDelete = confirmDeleteId === med.id;

                return (
                  <div
                    key={med.id}
                    className={`p-4 space-y-3 ${
                      expiry.status === 'expired' ? 'bg-red-50/40' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-start gap-3">
                          <DrugImage
                            sku={med.sku}
                            imageUrl={med.imageUrl}
                            alt={`${med.name} product`}
                            className="h-12 w-12 shrink-0 rounded-lg border border-slate-200 bg-white object-contain p-1"
                          />
                          <div className="min-w-0">
                            <p className="font-semibold text-sm text-slate-900">{med.name}</p>
                            {med.brand && <p className="text-xs text-emerald-800 mt-0.5">Brand: {med.brand}</p>}
                            <p className="text-xs text-slate-500 mt-0.5">
                              {med.genericName} · {med.strength} {med.dosageForm} · {med.category}
                            </p>
                            <p className="text-xs text-slate-600 mt-0.5">
                              <span className="font-medium text-emerald-800">{classification}</span> ·{' '}
                              {med.manufacturer}
                            </p>
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <p className="font-mono text-sm font-semibold text-slate-900">
                          {formatCurrency(med.sellingPrice)}
                        </p>
                        <p className="text-xs font-mono text-emerald-700">
                          {marginPct.toFixed(0)}% margin
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                      <div>
                        <p className="text-slate-400">SKU / Batch</p>
                        <p className="font-mono text-slate-900 truncate">{med.sku}</p>
                        <p className="text-slate-500 truncate">{med.batchNumber}</p>
                      </div>
                      <div>
                        <p className="text-slate-400">Stock / Min</p>
                        <p
                          className={`font-mono font-semibold ${
                            stock.status === 'out_of_stock'
                              ? 'text-red-700'
                              : stock.status === 'low_stock'
                              ? 'text-amber-700'
                              : 'text-slate-900'
                          }`}
                        >
                          {med.quantity} / {med.minStockLevel} pcs
                        </p>
                        <p className="text-slate-500">
                          {packaging.hasPackaging ? packaging.summaryLabel : stock.label}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-slate-400">Expiration</p>
                        <p className="font-mono text-slate-900">{med.expirationDate}</p>
                        <p
                          className={`font-medium ${
                            expiry.status === 'expired' || expiry.status === 'critical'
                              ? 'text-red-700'
                              : expiry.status === 'expiring_soon' || expiry.status === 'warning'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                          }`}
                        >
                          {expiry.label}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-xs text-slate-500 truncate">
                        {med.storageLocation} · Cost {formatCurrency(med.costPrice)}
                      </span>

                      {confirmingDelete ? (
                        <div className="inline-flex items-center gap-2 text-xs shrink-0">
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteMedicine(med.id);
                              setConfirmDeleteId(null);
                            }}
                            className="min-h-[36px] px-3 py-1 bg-red-600 text-white rounded-md font-medium cursor-pointer"
                          >
                            Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[36px] px-2 text-slate-600 hover:text-slate-900 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleQuickRestock(med, restockDelta)}
                            disabled={restockBusyId === med.id}
                            title={
                              packaging.hasPackaging
                                ? `Quick restock +1 box (+${restockDelta} pcs)`
                                : 'Quick restock +25 units'
                            }
                            className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md transition-colors cursor-pointer disabled:opacity-50"
                          >
                            <Plus className="w-3 h-3" />
                            {packaging.hasPackaging ? '1 Box' : '25'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMed(med);
                              setModalOpen(true);
                            }}
                            aria-label="Edit batch"
                            className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 rounded-md transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(med.id)}
                            aria-label="Delete batch"
                            className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center text-red-700 hover:text-red-800 hover:bg-red-100 border border-slate-200 rounded-md transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop & Tablet Inventory Table (md+) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-2.5 px-4">Medication &amp; Classification</th>
                    <th className="py-2.5 px-3">Manufacturer / Batch / Shelf</th>
                    <th className="py-2.5 px-3 text-right">Stock / Min</th>
                    <th className="py-2.5 px-3 text-right">Cost / Retail</th>
                    <th className="py-2.5 px-3">Expiration</th>
                    <th className="py-2.5 px-4 text-right">Admin Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {filteredMedicines.map((med) => {
                    const expiry = getExpiryStatus(med.expirationDate);
                    const stock = getStockStatus(med.quantity, med.minStockLevel);
                    const classification = getProductClassification(med);
                    const packaging = getStockPackagingBreakdown(
                      med.quantity,
                      med.banigPerBox,
                      med.pcsPerBanig
                    );
                    const restockDelta = packaging.hasPackaging ? packaging.pcsPerBox : 25;
                    const marginPct =
                      med.sellingPrice > 0
                        ? ((med.sellingPrice - med.costPrice) / med.sellingPrice) * 100
                        : 0;
                    const confirmingDelete = confirmDeleteId === med.id;

                    return (
                      <tr
                        key={med.id}
                        className={`hover:bg-slate-50/80 transition-colors ${
                          expiry.status === 'expired' ? 'bg-red-50/40' : ''
                        }`}
                      >
                        <td className="py-3 px-4 align-top">
                          <div className="flex items-start gap-3">
                            <DrugImage
                              sku={med.sku}
                              imageUrl={med.imageUrl}
                              alt={`${med.name} product`}
                              className="h-12 w-12 shrink-0 rounded-lg border border-slate-200 bg-white object-contain p-1"
                            />
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900">{med.name}</p>
                              {med.brand && <p className="text-xs text-emerald-800 mt-0.5">Brand: {med.brand}</p>}
                              <p className="text-xs text-slate-500 mt-0.5">
                                {med.genericName} · {med.strength} {med.dosageForm} · {med.category}
                              </p>
                              <p className="text-xs font-medium text-emerald-800 mt-0.5">
                                {classification}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 align-top text-xs tabular-nums">
                          <p className="font-medium text-slate-900">{med.manufacturer}</p>
                          <p className="font-mono text-slate-600 mt-0.5">
                            {med.sku} · {med.batchNumber}
                          </p>
                          <p className="text-slate-500 mt-0.5">{med.storageLocation}</p>
                        </td>
                        <td className="py-3 px-3 align-top text-right tabular-nums">
                          <p
                            className={`font-mono font-semibold ${
                              stock.status === 'out_of_stock'
                                ? 'text-red-700'
                                : stock.status === 'low_stock'
                                ? 'text-amber-700'
                                : 'text-slate-900'
                            }`}
                          >
                            {med.quantity} / {med.minStockLevel} pcs
                          </p>
                          <p className="text-xs text-slate-500">
                            {packaging.hasPackaging ? packaging.summaryLabel : stock.label}
                          </p>
                        </td>
                        <td className="py-3 px-3 align-top text-right tabular-nums">
                          <p className="font-mono text-slate-900">
                            {formatCurrency(med.costPrice)} /{' '}
                            <span className="font-semibold">
                              {formatCurrency(med.sellingPrice)}
                            </span>
                          </p>
                          <p className="text-xs text-emerald-700 font-mono">
                            {marginPct.toFixed(0)}% margin
                          </p>
                        </td>
                        <td className="py-3 px-3 align-top text-xs tabular-nums">
                          <p className="font-mono text-slate-900">{med.expirationDate}</p>
                          <p
                            className={`font-medium mt-0.5 ${
                              expiry.status === 'expired' || expiry.status === 'critical'
                                ? 'text-red-700'
                                : expiry.status === 'expiring_soon' || expiry.status === 'warning'
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                            }`}
                          >
                            {expiry.label}
                          </p>
                        </td>
                        <td className="py-3 px-4 align-top text-right">
                          {confirmingDelete ? (
                            <div className="inline-flex items-center gap-2 text-xs">
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteMedicine(med.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2.5 py-1 bg-red-600 text-white rounded font-medium cursor-pointer"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="text-slate-600 hover:text-slate-900 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleQuickRestock(med, restockDelta)}
                                disabled={restockBusyId === med.id}
                                title={
                                  packaging.hasPackaging
                                    ? `Quick restock +1 box (+${restockDelta} pcs)`
                                    : 'Quick restock +25 units'
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md transition-colors cursor-pointer disabled:opacity-50"
                              >
                                <Plus className="w-3 h-3" />
                                {packaging.hasPackaging ? '1 Box' : '25'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingMed(med);
                                  setModalOpen(true);
                                }}
                                title="Edit batch"
                                className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(med.id)}
                                title="Delete batch"
                                className="p-1.5 text-red-700 hover:text-red-800 hover:bg-red-100 rounded-md transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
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

      <MedicineModal
        key={editingMed ? editingMed.id : modalOpen ? 'new_med_open' : 'new_med_closed'}
        open={modalOpen}
        editingMedicine={editingMed}
        existingManufacturers={manufacturers}
        onClose={() => {
          setModalOpen(false);
          setEditingMed(null);
        }}
        onSubmit={handleSaveMedicine}
      />
    </div>
  );
}
