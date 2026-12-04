import { useMemo, useState } from 'react';
import { AlertTriangle, Bell, Check, CheckCircle2, Clock, PackageX, X } from 'lucide-react';
import { ComputedAlert, UserRole } from '../types/pharmacy';
import { acknowledgeAlert } from '../services/pharmacyService';

interface NotificationDrawerProps {
  open: boolean;
  onClose: () => void;
  alerts: ComputedAlert[];
  userUid: string;
  userName: string;
  userRole: UserRole;
  onJumpToMedicine?: (medicineId: string) => void;
}

type AlertFilter = 'all' | 'expired' | 'expiring_soon' | 'stock';

export function NotificationDrawer({
  open,
  onClose,
  alerts,
  userUid,
  userName,
  userRole,
  onJumpToMedicine,
}: NotificationDrawerProps) {
  const [filter, setFilter] = useState<AlertFilter>('all');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const filtered = useMemo(() => {
    return alerts.filter((a) => {
      if (filter === 'expired') return a.alertType === 'expired';
      if (filter === 'expiring_soon') return a.alertType === 'expiring_soon';
      if (filter === 'stock') return a.alertType === 'low_stock' || a.alertType === 'out_of_stock';
      return true;
    });
  }, [alerts, filter]);

  const unackCount = alerts.filter((a) => !a.acknowledgedBy).length;

  const handleAck = async (alert: ComputedAlert) => {
    setBusyKey(alert.key);
    try {
      await acknowledgeAlert({
        medicineId: alert.medicine.id,
        alertType: alert.alertType,
        uid: userUid,
        name: userName,
        note:
          alert.alertType === 'expired'
            ? 'Batch flagged for quarantine'
            : alert.alertType === 'expiring_soon'
            ? 'Prioritized for FEFO dispensing'
            : 'Reorder flag reviewed',
      });
    } finally {
      setBusyKey(null);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/30"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-white h-full border-l border-slate-200 flex flex-col"
        role="dialog"
        aria-label="Expiration and Stock Alerts"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Bell className="w-4 h-4 text-slate-700 shrink-0" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Staff Alert Center
              </h2>
              <p className="text-xs text-slate-500 tabular-nums">
                {unackCount} unacknowledged · {alerts.length} total active
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer shrink-0"
            aria-label="Close alerts"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 sm:px-6 py-3 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
            {(
              [
                ['all', 'All'],
                ['expired', 'Expired'],
                ['expiring_soon', 'Expiring'],
                ['stock', 'Low Stock'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  filter === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-200">
          {filtered.length === 0 ? (
            <div className="p-10 text-center">
              <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-3" />
              <p className="text-sm font-medium text-slate-900">No active alerts</p>
              <p className="text-xs text-slate-500 mt-1">
                All medication batches in this view are within safe thresholds.
              </p>
            </div>
          ) : (
            filtered.map((alert) => {
              const isCritical = alert.severity === 'critical';
              return (
                <div key={alert.key} className="p-4 sm:p-5 hover:bg-slate-50/70 transition-colors">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      {alert.alertType === 'expired' || alert.alertType === 'out_of_stock' ? (
                        <PackageX className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      ) : alert.alertType === 'expiring_soon' ? (
                        <Clock
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            isCritical ? 'text-red-600' : 'text-amber-600'
                          }`}
                        />
                      ) : (
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <p className="text-sm font-semibold text-slate-900">{alert.title}</p>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          {alert.detail}
                        </p>
                        <p className="text-xs text-slate-500 mt-1.5 tabular-nums">
                          {alert.medicine.sku} · {alert.medicine.category} ·{' '}
                          <span
                            className={
                              isCritical ? 'text-red-700 font-medium' : 'text-amber-700 font-medium'
                            }
                          >
                            {isCritical ? 'Critical Priority' : 'Warning'}
                          </span>
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 pl-7 flex items-center justify-between gap-3">
                    {alert.acknowledgedBy ? (
                      <span className="inline-flex items-center gap-1.5 text-xs text-emerald-700">
                        <Check className="w-3.5 h-3.5" />
                        Reviewed by {alert.acknowledgedBy.acknowledgedByName}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleAck(alert)}
                        disabled={busyKey === alert.key}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-md transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {busyKey === alert.key ? 'Recording...' : 'Acknowledge Alert'}
                      </button>
                    )}

                    {userRole === 'admin' && onJumpToMedicine && (
                      <button
                        type="button"
                        onClick={() => {
                          onJumpToMedicine(alert.medicine.id);
                          onClose();
                        }}
                        className="text-xs font-medium text-emerald-700 hover:text-emerald-800 hover:underline cursor-pointer"
                      >
                        Inspect Batch
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
