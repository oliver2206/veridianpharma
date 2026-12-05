import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Minus,
  Plus,
  Receipt,
  Search,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import {
  formatCurrency,
  getExpiryStatus,
  getProductClassification,
  getStockPackagingBreakdown,
  getStockStatus,
  PRODUCT_CLASSIFICATIONS,
} from '../lib/pharmacyUtils';
import { processSaleCheckout } from '../services/pharmacyService';
import {
  Medicine,
  PaymentMethod,
  SaleRecord,
  StaffMember,
} from '../types/pharmacy';
import { DrugImage } from './DrugImage';

interface SellerPOSProps {
  medicines: Medicine[];
  sales: SaleRecord[];
  staff: StaffMember;
  activeTab: 'pos' | 'history';
  onTabChange: (tab: 'pos' | 'history') => void;
}

interface CartEntry {
  medicine: Medicine;
  quantity: number;
}

export function SellerPOS({
  medicines,
  sales,
  staff,
  activeTab,
  onTabChange,
}: SellerPOSProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedClassification, setSelectedClassification] = useState('All');
  const [selectedManufacturer, setSelectedManufacturer] = useState('All');
  const [onlyAvailable, setOnlyAvailable] = useState(false);

  const [cart, setCart] = useState<Record<string, CartEntry>>({});
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [amountTenderedStr, setAmountTenderedStr] = useState('');
  const [customerLabel, setCustomerLabel] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [lastReceipt, setLastReceipt] = useState<SaleRecord | null>(null);
  const [expandedSaleId, setExpandedSaleId] = useState<string | null>(null);

  const categories = useMemo(() => {
    const set = new Set(medicines.map((m) => m.category));
    return ['All', ...Array.from(set).sort()];
  }, [medicines]);

  const manufacturers = useMemo(() => {
    const set = new Set(medicines.map((m) => m.manufacturer.trim()).filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [medicines]);

  const filteredMedicines = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return medicines.filter((m) => {
      if (selectedCategory !== 'All' && m.category !== selectedCategory) return false;
      const classification = getProductClassification(m);
      if (selectedClassification !== 'All' && classification !== selectedClassification) {
        return false;
      }
      if (selectedManufacturer !== 'All' && m.manufacturer !== selectedManufacturer) return false;
      const expiry = getExpiryStatus(m.expirationDate);
      if (onlyAvailable && (m.quantity <= 0 || expiry.daysLeft < 0)) return false;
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
  }, [
    medicines,
    searchTerm,
    selectedCategory,
    selectedClassification,
    selectedManufacturer,
    onlyAvailable,
  ]);

  // Keep cart synced with live stock levels from the server
  const cartList = useMemo(() => {
    const medMap = new Map(medicines.map((m) => [m.id, m]));
    return Object.values(cart)
      .map((entry) => {
        const liveMed = medMap.get(entry.medicine.id) ?? entry.medicine;
        return {
          medicine: liveMed,
          quantity: Math.min(entry.quantity, Math.max(0, liveMed.quantity)),
        };
      })
      .filter((entry) => entry.quantity > 0);
  }, [cart, medicines]);

  const cartTotals = useMemo(() => {
    let units = 0;
    let total = 0;
    for (const entry of cartList) {
      units += entry.quantity;
      total += entry.medicine.sellingPrice * entry.quantity;
    }
    return {
      units,
      total: Number(total.toFixed(2)),
    };
  }, [cartList]);

  const parsedTendered = useMemo(() => {
    if (amountTenderedStr.trim() === '') {
      return paymentMethod === 'Cash' ? 0 : cartTotals.total;
    }
    const val = Number(amountTenderedStr);
    return Number.isFinite(val) && val >= 0 ? Number(val.toFixed(2)) : 0;
  }, [amountTenderedStr, paymentMethod, cartTotals.total]);

  const paymentShortfall = Math.max(
    0,
    Number((cartTotals.total - parsedTendered).toFixed(2))
  );
  const changeDue = Math.max(
    0,
    Number((parsedTendered - cartTotals.total).toFixed(2))
  );
  const hasInsufficientTender =
    cartList.length > 0 && parsedTendered < cartTotals.total;

  const sellerSales = useMemo(() => {
    return sales.filter((s) => s.sellerUid === staff.uid);
  }, [sales, staff.uid]);

  const addToCart = (med: Medicine) => {
    setCheckoutError(null);
    setLastReceipt(null);
    const expiry = getExpiryStatus(med.expirationDate);
    if (expiry.daysLeft < 0 || med.quantity <= 0) return;

    setCart((prev) => {
      const currentQty = prev[med.id]?.quantity ?? 0;
      if (currentQty >= med.quantity) return prev;
      return {
        ...prev,
        [med.id]: {
          medicine: med,
          quantity: currentQty + 1,
        },
      };
    });
  };

  const updateCartQty = (medId: string, delta: number) => {
    setCheckoutError(null);
    setCart((prev) => {
      const entry = prev[medId];
      if (!entry) return prev;
      const liveMed = medicines.find((m) => m.id === medId) ?? entry.medicine;
      const nextQty = entry.quantity + delta;
      if (nextQty <= 0) {
        const copy = { ...prev };
        delete copy[medId];
        return copy;
      }
      if (nextQty > liveMed.quantity) return prev;
      return {
        ...prev,
        [medId]: {
          medicine: liveMed,
          quantity: nextQty,
        },
      };
    });
  };

  const clearCart = () => {
    setCart({});
    setAmountTenderedStr('');
    setCheckoutError(null);
  };

  const handleCheckout = async () => {
    if (cartList.length === 0 || hasInsufficientTender) return;
    setSubmitting(true);
    setCheckoutError(null);
    try {
      const receipt = await processSaleCheckout({
        cartItems: cartList.map((c) => ({
          medicineId: c.medicine.id,
          quantity: c.quantity,
        })),
        paymentMethod,
        amountTendered: parsedTendered,
        customerLabel: customerLabel.trim() || 'Walk-in Customer',
        sellerUid: staff.uid,
        sellerName: staff.displayName,
      });
      setLastReceipt(receipt);
      setCart({});
      setAmountTenderedStr('');
      setCustomerLabel('');
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : 'Unable to complete checkout.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {activeTab === 'pos' ? 'Seller Counter & Checkout' : 'Shift Sales History'}
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            {activeTab === 'pos'
              ? 'Search verified pharmacy inventory, check expiration status, and record counter sales in real time.'
              : 'Real-time log of completed prescriptions and OTC sales recorded by your account.'}
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg w-full sm:w-auto">
          <button
            type="button"
            onClick={() => onTabChange('pos')}
            className={`flex-1 sm:flex-initial px-3.5 py-2 sm:py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'pos'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Dispense &amp; Checkout
          </button>
          <button
            type="button"
            onClick={() => onTabChange('history')}
            className={`flex-1 sm:flex-initial px-3.5 py-2 sm:py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
              activeTab === 'history'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            My Sales History ({sellerSales.length})
          </button>
        </div>
      </div>

      {activeTab === 'pos' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Medicine Search & Live Stock Table */}
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 space-y-3">
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search medicine, generic, manufacturer, classification, or batch..."
                    className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                  />
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer whitespace-nowrap shrink-0">
                  <input
                    type="checkbox"
                    checked={onlyAvailable}
                    onChange={(e) => setOnlyAvailable(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                  />
                  Sellable Only
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={selectedClassification}
                  onChange={(e) => setSelectedClassification(e.target.value)}
                  className="px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg"
                >
                  <option value="All">All Classifications</option>
                  {PRODUCT_CLASSIFICATIONS.map((cls) => (
                    <option key={cls} value={cls}>
                      {cls}
                    </option>
                  ))}
                </select>
                <select
                  value={selectedManufacturer}
                  onChange={(e) => setSelectedManufacturer(e.target.value)}
                  className="px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg"
                >
                  <option value="All">All Drug Manufacturers</option>
                  {manufacturers.map((mfr) => (
                    <option key={mfr} value={mfr}>
                      {mfr}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      selectedCategory === cat
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {filteredMedicines.length === 0 ? (
              <div className="p-12 text-center">
                <Search className="w-7 h-7 text-slate-300 mx-auto mb-3" />
                <p className="text-sm font-medium text-slate-900">No matching medicines found</p>
                <p className="text-xs text-slate-500 mt-1">
                  Try clearing your search query or adjusting the category filter.
                </p>
              </div>
            ) : (
              <>
                {/* Mobile Card List (< md) */}
                <div className="md:hidden divide-y divide-slate-200">
                  {filteredMedicines.map((med) => {
                    const expiry = getExpiryStatus(med.expirationDate);
                    const stock = getStockStatus(med.quantity, med.minStockLevel);
                    const packaging = getStockPackagingBreakdown(
                      med.quantity,
                      med.banigPerBox,
                      med.pcsPerBanig
                    );
                    const classification = getProductClassification(med);
                    const isExpired = expiry.daysLeft < 0;
                    const isOut = med.quantity <= 0;
                    const inCartQty = cart[med.id]?.quantity ?? 0;
                    const atStockCap = inCartQty >= med.quantity;

                    return (
                      <div
                        key={med.id}
                        className={`p-4 space-y-3 ${isExpired ? 'bg-red-50/40' : ''}`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-start gap-3">
                            <DrugImage
                              sku={med.sku}
                              imageUrl={med.imageUrl}
                              alt={`${med.name} product`}
                              className="h-12 w-12 shrink-0 rounded-lg border border-slate-200 bg-white object-contain p-1"
                            />
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 text-sm">{med.name}</p>
                              {med.brand && <p className="text-xs text-emerald-800 mt-0.5">Brand: {med.brand}</p>}
                              <p className="text-xs text-slate-500 mt-0.5">
                                {med.genericName} · {med.strength} {med.dosageForm}
                              </p>
                              <p className="text-xs text-slate-600 mt-0.5">
                                <span className="font-medium text-emerald-800">{classification}</span> ·{' '}
                                {med.manufacturer}
                              </p>
                            </div>
                          </div>
                          <p className="font-mono font-semibold text-sm text-slate-900 tabular-nums shrink-0">
                            {formatCurrency(med.sellingPrice)}
                          </p>
                        </div>

                        <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                          <div>
                            <p className="text-slate-400">Batch / Shelf</p>
                            <p className="font-mono text-slate-800 truncate">{med.batchNumber}</p>
                            <p className="text-slate-500 truncate">{med.storageLocation}</p>
                          </div>
                          <div>
                            <p className="text-slate-400">Expiration</p>
                            <p className="font-mono text-slate-800">{med.expirationDate}</p>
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
                          <div className="text-right">
                            <p className="text-slate-400">Stock</p>
                            <p
                              className={`font-mono font-semibold ${
                                stock.status === 'out_of_stock'
                                  ? 'text-red-700'
                                  : stock.status === 'low_stock'
                                  ? 'text-amber-700'
                                  : 'text-slate-900'
                              }`}
                            >
                              {med.quantity} pcs
                            </p>
                            <p className="text-slate-500">
                              {packaging.hasPackaging ? packaging.summaryLabel : stock.label}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => addToCart(med)}
                          disabled={isExpired || isOut || atStockCap}
                          className={`w-full min-h-[42px] px-3 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                            isExpired
                              ? 'bg-red-100 text-red-700 cursor-not-allowed'
                              : isOut
                              ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                              : atStockCap
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-not-allowed'
                              : 'bg-emerald-700 text-white hover:bg-emerald-800'
                          }`}
                        >
                          {isExpired
                            ? 'Blocked (Expired)'
                            : isOut
                            ? 'Out of Stock'
                            : atStockCap
                            ? `In Cart (${inCartQty})`
                            : inCartQty > 0
                            ? `Add (+1 · ${inCartQty} in ticket)`
                            : 'Add to Ticket'}
                        </button>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop & Tablet Table (md+) */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                        <th className="py-2.5 px-4">Medication</th>
                        <th className="py-2.5 px-3">Batch / Shelf</th>
                        <th className="py-2.5 px-3">Expiration</th>
                        <th className="py-2.5 px-3 text-right">Stock</th>
                        <th className="py-2.5 px-3 text-right">Price</th>
                        <th className="py-2.5 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 text-sm">
                      {filteredMedicines.map((med) => {
                        const expiry = getExpiryStatus(med.expirationDate);
                        const stock = getStockStatus(med.quantity, med.minStockLevel);
                        const packaging = getStockPackagingBreakdown(
                          med.quantity,
                          med.banigPerBox,
                          med.pcsPerBanig
                        );
                        const classification = getProductClassification(med);
                        const isExpired = expiry.daysLeft < 0;
                        const isOut = med.quantity <= 0;
                        const inCartQty = cart[med.id]?.quantity ?? 0;
                        const atStockCap = inCartQty >= med.quantity;

                        return (
                          <tr
                            key={med.id}
                            className={`hover:bg-slate-50/80 transition-colors ${
                              isExpired ? 'bg-red-50/40' : ''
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
                                    {med.genericName} · {med.strength} {med.dosageForm}
                                  </p>
                                  <p className="text-xs text-slate-600 mt-0.5">
                                    <span className="font-medium text-emerald-800">{classification}</span>{' '}
                                    · {med.manufacturer}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-3 align-top text-xs text-slate-600 tabular-nums">
                              <p className="font-mono text-slate-800">{med.batchNumber}</p>
                              <p className="text-slate-500 mt-0.5">{med.storageLocation}</p>
                            </td>
                            <td className="py-3 px-3 align-top text-xs tabular-nums">
                              <p className="font-mono text-slate-800">{med.expirationDate}</p>
                              <p
                                className={`mt-0.5 font-medium ${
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
                            <td className="py-3 px-3 align-top text-right tabular-nums">
                              <p
                                className={`font-mono font-medium ${
                                  stock.status === 'out_of_stock'
                                    ? 'text-red-700'
                                    : stock.status === 'low_stock'
                                    ? 'text-amber-700'
                                    : 'text-slate-900'
                                }`}
                              >
                                {med.quantity} pcs
                              </p>
                              <p className="text-xs text-slate-500">
                                {packaging.hasPackaging ? packaging.summaryLabel : stock.label}
                              </p>
                            </td>
                            <td className="py-3 px-3 align-top text-right font-mono font-medium text-slate-900 tabular-nums">
                              {formatCurrency(med.sellingPrice)}
                            </td>
                            <td className="py-3 px-4 align-top text-right">
                              <button
                                type="button"
                                onClick={() => addToCart(med)}
                                disabled={isExpired || isOut || atStockCap}
                                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                  isExpired
                                    ? 'bg-red-100 text-red-700 cursor-not-allowed'
                                    : isOut
                                    ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                    : atStockCap
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 cursor-not-allowed'
                                    : 'bg-emerald-700 text-white hover:bg-emerald-800'
                                }`}
                              >
                                {isExpired
                                  ? 'Blocked'
                                  : isOut
                                  ? 'Out of Stock'
                                  : atStockCap
                                  ? `In Cart (${inCartQty})`
                                  : inCartQty > 0
                                  ? `Add (+1 · ${inCartQty})`
                                  : 'Add to Ticket'}
                              </button>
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

          {/* Right: POS Checkout Ticket */}
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden lg:sticky lg:top-20">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-emerald-700" />
                <h2 className="text-sm font-semibold text-slate-900">Checkout Ticket</h2>
              </div>
              {cartList.length > 0 && (
                <button
                  type="button"
                  onClick={clearCart}
                  className="text-xs text-slate-500 hover:text-red-700 transition-colors cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            {lastReceipt && (
              <div className="p-4 bg-emerald-50 border-b border-emerald-200">
                <div className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-emerald-900">
                      Sale Recorded · {lastReceipt.receiptNumber}
                    </p>
                    <p className="text-xs text-emerald-800 mt-0.5 tabular-nums">
                      {lastReceipt.itemCount} unit(s) · Total {formatCurrency(lastReceipt.totalRevenue)} ·{' '}
                      Paid {formatCurrency(lastReceipt.amountTendered ?? lastReceipt.totalRevenue)} ·{' '}
                      Change {formatCurrency(lastReceipt.changeDue ?? 0)} ({lastReceipt.paymentMethod})
                    </p>
                  </div>
                </div>
              </div>
            )}

            {checkoutError && (
              <div className="p-4 bg-red-50 border-b border-red-200 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                <p className="text-xs text-red-800">{checkoutError}</p>
              </div>
            )}

            {cartList.length === 0 ? (
              <div className="p-8 text-center">
                <Receipt className="w-7 h-7 text-slate-300 mx-auto mb-2.5" />
                <p className="text-sm font-medium text-slate-900">Ticket is empty</p>
                <p className="text-xs text-slate-500 mt-1">
                  Select medicines from the live inventory list to begin a checkout.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                  {cartList.map(({ medicine, quantity }) => {
                    const expiry = getExpiryStatus(medicine.expirationDate);
                    const packaging = getStockPackagingBreakdown(
                      medicine.quantity,
                      medicine.banigPerBox,
                      medicine.pcsPerBanig
                    );
                    const canAddBanig =
                      packaging.pcsPerBanig > 1 &&
                      quantity + packaging.pcsPerBanig <= medicine.quantity;
                    const canAddBox =
                      packaging.pcsPerBox > packaging.pcsPerBanig &&
                      quantity + packaging.pcsPerBox <= medicine.quantity;

                    return (
                      <div key={medicine.id} className="p-4 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-slate-900 truncate">
                            {medicine.name}
                          </p>
                          <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                            {formatCurrency(medicine.sellingPrice)} / pc · {medicine.batchNumber}
                          </p>
                          {(canAddBanig || canAddBox) && (
                            <div className="flex flex-wrap items-center gap-1.5 mt-2">
                              {canAddBanig && (
                                <button
                                  type="button"
                                  onClick={() => updateCartQty(medicine.id, packaging.pcsPerBanig)}
                                  className="px-2 py-0.5 text-[11px] font-mono font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-md cursor-pointer"
                                >
                                  +1 Banig ({packaging.pcsPerBanig})
                                </button>
                              )}
                              {canAddBox && (
                                <button
                                  type="button"
                                  onClick={() => updateCartQty(medicine.id, packaging.pcsPerBox)}
                                  className="px-2 py-0.5 text-[11px] font-mono font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md cursor-pointer"
                                >
                                  +1 Box ({packaging.pcsPerBox})
                                </button>
                              )}
                            </div>
                          )}
                          {expiry.daysLeft <= 30 && (
                            <p className="text-xs text-amber-700 font-medium mt-0.5">
                              {expiry.label}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-col items-end gap-1.5 shrink-0">
                          <div className="flex items-center gap-1 border border-slate-200 rounded-md bg-slate-50">
                            <button
                              type="button"
                              onClick={() => updateCartQty(medicine.id, -1)}
                              className="p-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
                              aria-label="Decrease quantity"
                            >
                              {quantity === 1 ? (
                                <Trash2 className="w-3.5 h-3.5 text-red-600" />
                              ) : (
                                <Minus className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <span className="px-2 text-xs font-mono font-semibold text-slate-900 tabular-nums">
                              {quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateCartQty(medicine.id, 1)}
                              disabled={quantity >= medicine.quantity}
                              className="p-1.5 text-slate-600 hover:text-slate-900 disabled:opacity-40 cursor-pointer"
                              aria-label="Increase quantity"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <span className="text-xs font-mono font-semibold text-slate-900 tabular-nums">
                            {formatCurrency(medicine.sellingPrice * quantity)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="p-4 space-y-4 bg-slate-50/70">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Patient / Receipt Label
                    </label>
                    <input
                      type="text"
                      value={customerLabel}
                      onChange={(e) => setCustomerLabel(e.target.value)}
                      maxLength={80}
                      placeholder="Walk-in Customer or Rx #"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1.5">
                      Payment Method
                    </label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['Cash', 'Card', 'Insurance'] as const).map((method) => (
                        <button
                          key={method}
                          type="button"
                          onClick={() => {
                            setPaymentMethod(method);
                            if (method !== 'Cash' && amountTenderedStr === '') {
                              setAmountTenderedStr(String(cartTotals.total));
                            }
                          }}
                          className={`py-2 px-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                            paymentMethod === method
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          {method}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-medium text-slate-700">
                        Buyer Amount Paid (₱)
                      </label>
                      <button
                        type="button"
                        onClick={() => setAmountTenderedStr(cartTotals.total.toFixed(2))}
                        className="text-xs font-medium text-emerald-700 hover:underline cursor-pointer"
                      >
                        Exact ({formatCurrency(cartTotals.total)})
                      </button>
                    </div>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={amountTenderedStr}
                      onChange={(e) => setAmountTenderedStr(e.target.value)}
                      placeholder={
                        paymentMethod === 'Cash'
                          ? 'Enter cash given by buyer'
                          : cartTotals.total.toFixed(2)
                      }
                      className={`w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border rounded-lg focus:outline-none focus:ring-2 ${
                        hasInsufficientTender
                          ? 'border-red-300 focus:ring-red-500/20 focus:border-red-500'
                          : 'border-slate-200 focus:ring-emerald-600/20 focus:border-emerald-600'
                      }`}
                    />
                    <div className="grid grid-cols-4 gap-1.5 mt-2">
                      {[100, 200, 500, 1000].map((bill) => (
                        <button
                          key={bill}
                          type="button"
                          onClick={() => setAmountTenderedStr(String(bill))}
                          className="min-h-[38px] py-1.5 px-2 text-xs font-mono font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md transition-colors cursor-pointer tabular-nums"
                        >
                          ₱{bill}
                        </button>
                      ))}
                    </div>
                    {hasInsufficientTender && (
                      <p className="text-xs text-red-700 font-medium mt-1.5 tabular-nums">
                        Insufficient buyer payment — short by {formatCurrency(paymentShortfall)}.
                      </p>
                    )}
                  </div>

                  <div className="pt-2 border-t border-slate-200 space-y-1.5 text-sm">
                    <div className="flex justify-between text-slate-600 tabular-nums">
                      <span>Total Units</span>
                      <span className="font-mono">{cartTotals.units}</span>
                    </div>
                    <div className="flex justify-between text-base font-bold text-slate-900 tabular-nums">
                      <span>Total Due</span>
                      <span className="font-mono">{formatCurrency(cartTotals.total)}</span>
                    </div>
                    <div className="flex justify-between text-sm font-semibold tabular-nums">
                      <span className="text-slate-600">Change Due</span>
                      <span
                        className={`font-mono ${
                          hasInsufficientTender ? 'text-red-700' : 'text-emerald-700'
                        }`}
                      >
                        {formatCurrency(changeDue)}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleCheckout}
                    disabled={submitting || cartList.length === 0 || hasInsufficientTender}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <CreditCard className="w-4 h-4" />
                    {submitting ? 'Recording Sale...' : 'Complete Checkout'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {sellerSales.length === 0 ? (
            <div className="p-12 text-center">
              <Receipt className="w-8 h-8 text-slate-300 mx-auto mb-3" />
              <p className="text-sm font-medium text-slate-900">No sales recorded yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Completed checkouts from your counter will appear here immediately.
              </p>
            </div>
          ) : (
            <>
              {/* Mobile Sales Cards (< md) */}
              <div className="md:hidden divide-y divide-slate-200">
                {sellerSales.map((sale) => {
                  const expanded = expandedSaleId === sale.id;
                  return (
                    <div
                      key={sale.id}
                      onClick={() => setExpandedSaleId(expanded ? null : sale.id)}
                      className="p-4 space-y-2 hover:bg-slate-50/70 cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-mono text-sm font-semibold text-slate-900 truncate">
                            {sale.receiptNumber}
                          </p>
                          <p className="text-xs font-mono text-slate-500 tabular-nums mt-0.5">
                            {sale.saleDate} · {String(sale.saleHour).padStart(2, '0')}:00
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                            {formatCurrency(sale.totalRevenue)}
                          </p>
                          <p
                            className={`text-xs font-medium ${
                              sale.status === 'voided' ? 'text-red-700' : 'text-emerald-700'
                            }`}
                          >
                            {sale.status === 'voided' ? 'Voided' : 'Completed'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums">
                        <span className="truncate">
                          {sale.customerLabel} · {sale.paymentMethod}
                        </span>
                        <span className="shrink-0 font-mono">
                          {sale.itemCount} unit(s) · {expanded ? 'Hide' : 'Details'}
                        </span>
                      </div>

                      {expanded && (
                        <div className="mt-2 pt-2 border-t border-slate-200 space-y-1 text-xs text-slate-600">
                          {sale.items.map((item, idx) => (
                            <p key={`${sale.id}_m_${idx}`} className="tabular-nums">
                              {item.medicineName} ({item.batchNumber}) × {item.quantity} —{' '}
                              {formatCurrency(item.lineRevenue)}
                            </p>
                          ))}
                          {sale.amountTendered !== undefined && (
                            <p className="pt-1 text-slate-500 tabular-nums">
                              Paid {formatCurrency(sale.amountTendered)} · Change{' '}
                              {formatCurrency(sale.changeDue ?? 0)}
                            </p>
                          )}
                        </div>
                      )}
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
                      <th className="py-2.5 px-3">Customer / Ref</th>
                      <th className="py-2.5 px-3">Payment</th>
                      <th className="py-2.5 px-3 text-right">Units</th>
                      <th className="py-2.5 px-3 text-right">Total</th>
                      <th className="py-2.5 px-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {sellerSales.map((sale) => {
                      const expanded = expandedSaleId === sale.id;
                      return (
                        <tr
                          key={sale.id}
                          onClick={() => setExpandedSaleId(expanded ? null : sale.id)}
                          className="hover:bg-slate-50 cursor-pointer transition-colors"
                        >
                          <td className="py-3 px-4 align-top">
                            <p className="font-mono font-medium text-slate-900">
                              {sale.receiptNumber}
                            </p>
                            {expanded && (
                              <div className="mt-2 pt-2 border-t border-slate-200 space-y-1 text-xs text-slate-600">
                                {sale.items.map((item, idx) => (
                                  <p key={`${sale.id}_${idx}`} className="tabular-nums">
                                    {item.medicineName} ({item.batchNumber}) × {item.quantity} —{' '}
                                    {formatCurrency(item.lineRevenue)}
                                  </p>
                                ))}
                                {sale.amountTendered !== undefined && (
                                  <p className="pt-1 text-slate-500 tabular-nums">
                                    Paid {formatCurrency(sale.amountTendered)} · Change{' '}
                                    {formatCurrency(sale.changeDue ?? 0)}
                                  </p>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 align-top text-xs font-mono text-slate-700 tabular-nums">
                            {sale.saleDate} · {String(sale.saleHour).padStart(2, '0')}:00
                          </td>
                          <td className="py-3 px-3 align-top text-slate-700">
                            {sale.customerLabel}
                          </td>
                          <td className="py-3 px-3 align-top text-xs text-slate-600">
                            {sale.paymentMethod}
                          </td>
                          <td className="py-3 px-3 align-top text-right font-mono tabular-nums text-slate-700">
                            {sale.itemCount}
                          </td>
                          <td className="py-3 px-3 align-top text-right font-mono font-semibold tabular-nums text-slate-900">
                            {formatCurrency(sale.totalRevenue)}
                          </td>
                          <td className="py-3 px-4 align-top text-right text-xs font-medium">
                            <span
                              className={
                                sale.status === 'voided' ? 'text-red-700' : 'text-emerald-700'
                              }
                            >
                              {sale.status === 'voided' ? 'Voided' : 'Completed'}
                            </span>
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
      )}
    </div>
  );
}
