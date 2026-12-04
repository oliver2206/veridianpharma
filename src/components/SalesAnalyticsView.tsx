import { useMemo, useState } from 'react';
import { Calendar, Download, TrendingUp } from 'lucide-react';
import {
  buildDailyMetrics,
  buildHourlyMetrics,
  buildMedicationTrends,
  exportSalesCsv,
  formatCurrency,
  getDaysUntilExpiry,
  getLocalDateString,
} from '../lib/pharmacyUtils';
import { Medicine, SaleRecord } from '../types/pharmacy';

interface SalesAnalyticsViewProps {
  sales: SaleRecord[];
  medicines: Medicine[];
}

export function SalesAnalyticsView({ sales, medicines }: SalesAnalyticsViewProps) {
  const [rangeDays, setRangeDays] = useState<7 | 14 | 30>(7);
  const [selectedDate, setSelectedDate] = useState<string>(() => getLocalDateString());
  const [hoveredHour, setHoveredHour] = useState<number | null>(null);
  const [hoveredDay, setHoveredDay] = useState<string | null>(null);

  const dailyMetrics = useMemo(() => buildDailyMetrics(sales, rangeDays), [sales, rangeDays]);
  const hourlyMetrics = useMemo(
    () => buildHourlyMetrics(sales, selectedDate),
    [sales, selectedDate]
  );

  const rangeSales = useMemo(() => {
    const validDates = new Set(dailyMetrics.map((d) => d.date));
    return sales.filter((s) => s.status === 'completed' && validDates.has(s.saleDate));
  }, [sales, dailyMetrics]);

  const medicationTrends = useMemo(
    () => buildMedicationTrends(rangeSales, medicines),
    [rangeSales, medicines]
  );

  const totals = useMemo(() => {
    let revenue = 0;
    let cost = 0;
    let profit = 0;
    let units = 0;
    let txCount = 0;
    for (const d of dailyMetrics) {
      revenue += d.revenue;
      cost += d.cost;
      profit += d.profit;
      units += d.unitsSold;
      txCount += d.transactions;
    }
    const marginPct = revenue > 0 ? (profit / revenue) * 100 : 0;
    return { revenue, cost, profit, units, txCount, marginPct };
  }, [dailyMetrics]);

  const selectedDayTotals = useMemo(() => {
    let revenue = 0;
    let profit = 0;
    let units = 0;
    let txCount = 0;
    let peakHour = -1;
    let peakRev = -1;
    for (const h of hourlyMetrics) {
      revenue += h.revenue;
      profit += h.profit;
      units += h.unitsSold;
      txCount += h.transactions;
      if (h.revenue > peakRev && h.transactions > 0) {
        peakRev = h.revenue;
        peakHour = h.hour;
      }
    }
    return {
      revenue,
      profit,
      units,
      txCount,
      peakHourLabel:
        peakHour >= 0 ? `${String(peakHour).padStart(2, '0')}:00` : 'No sales',
    };
  }, [hourlyMetrics]);

  const expiringAtRiskValue = useMemo(() => {
    return medicines
      .filter((m) => getDaysUntilExpiry(m.expirationDate) <= 30 && m.quantity > 0)
      .reduce((acc, m) => acc + m.costPrice * m.quantity, 0);
  }, [medicines]);

  const maxDailyRev = Math.max(10, ...dailyMetrics.map((d) => d.revenue));
  const maxHourlyRev = Math.max(10, ...hourlyMetrics.map((h) => h.revenue));

  const activeHourlyRows = hourlyMetrics.filter((h) => h.transactions > 0);
  const hoveredHourData = hoveredHour !== null ? hourlyMetrics[hoveredHour] : null;
  const hoveredDayData =
    hoveredDay !== null ? dailyMetrics.find((d) => d.date === hoveredDay) ?? null : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Sales &amp; Profit Analytics
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Analyze day-by-day profit margins, hour-by-hour counter velocity, and top-dispensed medications.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
            {([7, 14, 30] as const).map((days) => (
              <button
                key={days}
                type="button"
                onClick={() => setRangeDays(days)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  rangeDays === days
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Last {days} Days
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              exportSalesCsv(
                rangeSales,
                `veridian_rx_sales_${rangeDays}d_${getLocalDateString()}.csv`
              )
            }
            disabled={rangeSales.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">
            Gross Revenue ({rangeDays}d)
          </p>
          <p className="text-xl sm:text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1.5">
            {formatCurrency(totals.revenue)}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {totals.txCount} transactions · {totals.units} units sold
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">
            Net Profit ({rangeDays}d)
          </p>
          <p className="text-xl sm:text-2xl font-bold text-emerald-700 font-mono tabular-nums mt-1.5">
            {formatCurrency(totals.profit)}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            Margin {totals.marginPct.toFixed(1)}% · COGS {formatCurrency(totals.cost)}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">
            Selected Day ({selectedDate})
          </p>
          <p className="text-xl sm:text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1.5">
            {formatCurrency(selectedDayTotals.profit)}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            Profit · Peak Hour {selectedDayTotals.peakHourLabel}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">
            Expiring Stock at Risk (&le;30d)
          </p>
          <p
            className={`text-xl sm:text-2xl font-bold font-mono tabular-nums mt-1.5 ${
              expiringAtRiskValue > 0 ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {formatCurrency(expiringAtRiskValue)}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Cost basis requiring FEFO priority
          </p>
        </div>
      </div>

      {/* Hour-by-Hour Breakdown for Selected Day */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Hour-by-Hour Sales &amp; Profit Breakdown
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              Showing all 24 hours on {selectedDate} · {selectedDayTotals.txCount} receipts ·{' '}
              {formatCurrency(selectedDayTotals.revenue)} revenue ·{' '}
              {formatCurrency(selectedDayTotals.profit)} profit
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full sm:w-auto px-3 py-1.5 text-xs font-mono border border-slate-200 rounded-lg bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600"
            />
          </div>
        </div>

        <div className="p-4 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500 mb-3">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-slate-300 inline-block" />
                Gross Revenue
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
                Net Profit
              </span>
            </div>
            <div className="min-h-[16px] font-mono tabular-nums text-slate-700">
              {hoveredHourData
                ? `${hoveredHourData.label} · ${hoveredHourData.transactions} sales · Rev ${formatCurrency(
                    hoveredHourData.revenue
                  )} · Profit ${formatCurrency(hoveredHourData.profit)}`
                : 'Tap or hover any hour bar to inspect metrics'}
            </div>
          </div>

          <div className="w-full overflow-x-auto">
            <div className="min-w-[600px] h-48 flex items-end gap-1.5 pt-4 pb-6 border-b border-slate-200 relative">
              {hourlyMetrics.map((h) => {
                const revHeightPct = Math.max(
                  h.revenue > 0 ? 6 : 2,
                  (h.revenue / maxHourlyRev) * 100
                );
                const profitHeightPct = Math.max(
                  h.profit > 0 ? 4 : 0,
                  (Math.max(0, h.profit) / maxHourlyRev) * 100
                );
                const isHovered = hoveredHour === h.hour;

                return (
                  <button
                    key={h.hour}
                    type="button"
                    onClick={() => setHoveredHour(isHovered ? null : h.hour)}
                    onMouseEnter={() => setHoveredHour(h.hour)}
                    onMouseLeave={() => setHoveredHour(null)}
                    aria-label={`${h.label} sales metrics`}
                    className={`flex-1 h-full flex flex-col justify-end items-center relative group cursor-pointer rounded-t ${
                      isHovered ? 'bg-slate-100/70' : ''
                    }`}
                  >
                    <div className="w-full flex items-end justify-center gap-0.5 h-full px-0.5">
                      <div
                        style={{ height: `${revHeightPct}%` }}
                        className={`w-1/2 rounded-t transition-opacity ${
                          h.revenue > 0 ? 'bg-slate-300' : 'bg-slate-100'
                        }`}
                      />
                      <div
                        style={{ height: `${profitHeightPct}%` }}
                        className={`w-1/2 rounded-t transition-opacity ${
                          h.profit > 0 ? 'bg-emerald-600' : 'bg-transparent'
                        }`}
                      />
                    </div>
                    <span className="absolute -bottom-5 text-[10px] font-mono text-slate-500 tabular-nums">
                      {h.hour % 3 === 0 ? String(h.hour).padStart(2, '0') : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {activeHourlyRows.length === 0 ? (
            <p className="text-xs text-slate-500 mt-4">
              No completed counter sales recorded for {selectedDate}. Select another date in the Day-by-Day table below or process a sale in Seller POS.
            </p>
          ) : (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-2 pr-4">Hour Window</th>
                    <th className="py-2 px-3 text-right">Transactions</th>
                    <th className="py-2 px-3 text-right">Units Sold</th>
                    <th className="py-2 px-3 text-right">Revenue</th>
                    <th className="py-2 px-3 text-right">Cost (COGS)</th>
                    <th className="py-2 pl-3 text-right">Net Profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs tabular-nums">
                  {activeHourlyRows.map((h) => (
                    <tr key={h.hour} className="hover:bg-slate-50">
                      <td className="py-2 pr-4 font-mono font-medium text-slate-900">
                        {h.label} – {String(h.hour).padStart(2, '0')}:59
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-slate-700">
                        {h.transactions}
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-slate-700">
                        {h.unitsSold}
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-slate-900">
                        {formatCurrency(h.revenue)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono text-slate-500">
                        {formatCurrency(h.cost)}
                      </td>
                      <td className="py-2 pl-3 text-right font-mono font-semibold text-emerald-700">
                        {formatCurrency(h.profit)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Day-by-Day Profit Trend & Medication Trends */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Day-by-Day Revenue &amp; Profit
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tap or click any date row to load its 24-hour breakdown above.
              </p>
            </div>
            <span className="text-xs font-mono text-slate-600 tabular-nums">
              {hoveredDayData
                ? `${hoveredDayData.date}: ${formatCurrency(hoveredDayData.profit)} profit`
                : `${rangeDays}-Day Window`}
            </span>
          </div>

          <div className="p-4 sm:p-6">
            <div className="w-full overflow-x-auto">
              <div
                className={`${
                  rangeDays >= 30 ? 'min-w-[480px]' : rangeDays >= 14 ? 'min-w-[340px]' : ''
                } h-40 flex items-end gap-1.5 pb-6 border-b border-slate-200 relative`}
              >
                {dailyMetrics.map((d) => {
                  const revH = Math.max(d.revenue > 0 ? 6 : 2, (d.revenue / maxDailyRev) * 100);
                  const profH = Math.max(
                    d.profit > 0 ? 4 : 0,
                    (Math.max(0, d.profit) / maxDailyRev) * 100
                  );
                  const isSelected = d.date === selectedDate;

                  return (
                    <button
                      key={d.date}
                      type="button"
                      onClick={() => setSelectedDate(d.date)}
                      onMouseEnter={() => setHoveredDay(d.date)}
                      onMouseLeave={() => setHoveredDay(null)}
                      className={`flex-1 h-full flex flex-col justify-end items-center relative cursor-pointer rounded-t ${
                        isSelected ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="w-full flex items-end justify-center gap-0.5 h-full px-0.5">
                        <div
                          style={{ height: `${revH}%` }}
                          className={`w-1/2 rounded-t ${
                            d.revenue > 0 ? 'bg-slate-300' : 'bg-slate-100'
                          }`}
                        />
                        <div
                          style={{ height: `${profH}%` }}
                          className={`w-1/2 rounded-t ${
                            isSelected
                              ? 'bg-emerald-700'
                              : d.profit > 0
                              ? 'bg-emerald-600'
                              : 'bg-transparent'
                          }`}
                        />
                      </div>
                      <span className="absolute -bottom-5 text-[10px] font-mono text-slate-500 tabular-nums whitespace-nowrap">
                        {rangeDays <= 7 || dailyMetrics.indexOf(d) % 3 === 0 ? d.label : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-5 max-h-72 overflow-y-auto overflow-x-auto">
              <table className="w-full min-w-[440px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-medium text-slate-500">
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 px-2 text-right">Sales</th>
                    <th className="py-2 px-2 text-right">Units</th>
                    <th className="py-2 px-2 text-right">Revenue</th>
                    <th className="py-2 px-2 text-right">Profit</th>
                    <th className="py-2 pl-2 text-right">Margin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs tabular-nums">
                  {[...dailyMetrics].reverse().map((d) => {
                    const active = d.date === selectedDate;
                    return (
                      <tr
                        key={d.date}
                        onClick={() => setSelectedDate(d.date)}
                        className={`cursor-pointer transition-colors ${
                          active ? 'bg-emerald-50/70 font-medium' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-2 pr-3 font-mono text-slate-900">{d.date}</td>
                        <td className="py-2 px-2 text-right font-mono text-slate-700">
                          {d.transactions}
                        </td>
                        <td className="py-2 px-2 text-right font-mono text-slate-700">
                          {d.unitsSold}
                        </td>
                        <td className="py-2 px-2 text-right font-mono text-slate-900">
                          {formatCurrency(d.revenue)}
                        </td>
                        <td className="py-2 px-2 text-right font-mono font-semibold text-emerald-700">
                          {formatCurrency(d.profit)}
                        </td>
                        <td className="py-2 pl-2 text-right font-mono text-slate-600">
                          {d.marginPct.toFixed(1)}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Medication Dispensing Trends */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Medication Trends
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Ranked by units dispensed over the last {rangeDays} days.
              </p>
            </div>
            <TrendingUp className="w-4 h-4 text-emerald-700 shrink-0" />
          </div>

          {medicationTrends.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-slate-900">No medication trends yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Dispensing velocity will populate as sales are completed.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 max-h-[430px] overflow-y-auto">
              {medicationTrends.slice(0, 10).map((item, idx) => {
                const maxUnits = medicationTrends[0].unitsSold || 1;
                const barWidth = Math.max(8, (item.unitsSold / maxUnits) * 100);

                return (
                  <div key={item.medicineId} className="px-4 sm:px-6 py-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {idx + 1}. {item.medicineName}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          {item.sku} · {item.currentStock} left in stock · Exp {item.expirationDate}
                        </p>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <p className="text-sm font-mono font-semibold text-slate-900">
                          {item.unitsSold} units
                        </p>
                        <p className="text-xs font-mono text-emerald-700">
                          +{formatCurrency(item.profit)} profit
                        </p>
                      </div>
                    </div>
                    <div className="mt-2 h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        style={{ width: `${barWidth}%` }}
                        className="h-full bg-emerald-600 rounded-full"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
