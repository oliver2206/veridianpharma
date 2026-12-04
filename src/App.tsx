import { useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  sendEmailVerification,
  signOut,
  User,
} from 'firebase/auth';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Boxes,
  CalendarClock,
  LogOut,
  Mail,
  Menu,
  PackagePlus,
  Receipt,
  ShieldCheck,
  ShoppingBag,
  Users,
  X,
} from 'lucide-react';
import { AdminDashboard, AdminSection } from './components/AdminDashboard';
import { AuthGate } from './components/AuthGate';
import { ErrorBoundary } from './components/ErrorBoundary';
import { NotificationDrawer } from './components/NotificationDrawer';
import { SellerPOS } from './components/SellerPOS';
import { auth } from './lib/firebase';
import { computeAlerts, getExpiryStatus } from './lib/pharmacyUtils';
import {
  ensureStaffProfile,
  subscribeAlertAcks,
  subscribeMedicines,
  subscribeSales,
  subscribeStaffDirectory,
  subscribeStaffInvites,
} from './services/pharmacyService';
import {
  AlertAcknowledgment,
  Medicine,
  SaleRecord,
  StaffInvite,
  StaffMember,
} from './types/pharmacy';

type WorkspaceView =
  | { panel: 'admin'; section: AdminSection }
  | { panel: 'seller'; tab: 'pos' | 'history' };

function PharmacyWorkspace() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [verificationNotice, setVerificationNotice] = useState<string | null>(null);
  const [checkingVerify, setCheckingVerify] = useState(false);
  const [staffProfile, setStaffProfile] = useState<StaffMember | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [acks, setAcks] = useState<AlertAcknowledgment[]>([]);
  const [staffList, setStaffList] = useState<StaffMember[]>([]);
  const [staffInvites, setStaffInvites] = useState<StaffInvite[]>([]);

  const [view, setView] = useState<WorkspaceView>({
    panel: 'admin',
    section: 'inventory',
  });
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [focusedMedicineId, setFocusedMedicineId] = useState<string | null>(null);
  const [addModalSignal, setAddModalSignal] = useState(0);

  const loadStaffForVerifiedUser = async (user: User) => {
    try {
      const profile = await ensureStaffProfile(user);
      setStaffProfile(profile);
      setProfileError(null);
      setView(
        profile.role === 'admin'
          ? { panel: 'admin', section: 'inventory' }
          : { panel: 'seller', tab: 'pos' }
      );
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : 'Unable to load staff profile.'
      );
    }
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      setProfileError(null);
      setVerificationNotice(null);

      if (!user) {
        setEmailVerified(false);
        setStaffProfile(null);
        setAuthReady(true);
        return;
      }

      setEmailVerified(user.emailVerified);
      if (user.emailVerified) {
        await loadStaffForVerifiedUser(user);
      } else {
        setStaffProfile(null);
      }
      setAuthReady(true);
    });

    return () => unsub();
  }, []);

  useEffect(() => {
    if (!authReady || !firebaseUser || !staffProfile || !staffProfile.active) {
      return;
    }

    const unsubMeds = subscribeMedicines(setMedicines);
    const unsubSales = subscribeSales(staffProfile.role, staffProfile.uid, setSales);
    const unsubAcks = subscribeAlertAcks(setAcks);

    let unsubStaff: (() => void) | undefined;
    let unsubInvites: (() => void) | undefined;

    if (staffProfile.role === 'admin') {
      unsubStaff = subscribeStaffDirectory(setStaffList);
      unsubInvites = subscribeStaffInvites(setStaffInvites);
    }

    return () => {
      unsubMeds();
      unsubSales();
      unsubAcks();
      if (unsubStaff) unsubStaff();
      if (unsubInvites) unsubInvites();
    };
  }, [authReady, firebaseUser, staffProfile]);

  const alerts = useMemo(() => computeAlerts(medicines, acks, 30), [medicines, acks]);
  const unackAlerts = useMemo(
    () => alerts.filter((a) => !a.acknowledgedBy),
    [alerts]
  );
  const criticalUnackCount = useMemo(
    () => unackAlerts.filter((a) => a.severity === 'critical').length,
    [unackAlerts]
  );
  const expiry12MCount = useMemo(
    () =>
      medicines.filter((m) => getExpiryStatus(m.expirationDate).daysLeft <= 365).length,
    [medicines]
  );

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl px-6 py-5 text-sm text-slate-600">
          Connecting to pharmacy workspace...
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return <AuthGate />;
  }

  if (!emailVerified) {
    const handleCheckVerified = async () => {
      setCheckingVerify(true);
      setVerificationNotice(null);
      try {
        await firebaseUser.reload();
        const refreshed = auth.currentUser;
        if (refreshed && refreshed.emailVerified) {
          await refreshed.getIdToken(true);
          setFirebaseUser(refreshed);
          setEmailVerified(true);
          await loadStaffForVerifiedUser(refreshed);
        } else {
          setVerificationNotice(
            'Email is not verified yet. Please click the verification link in your inbox, then try again.'
          );
        }
      } catch (err) {
        setVerificationNotice(
          err instanceof Error ? err.message : 'Unable to verify status.'
        );
      } finally {
        setCheckingVerify(false);
      }
    };

    const handleResend = async () => {
      setVerificationNotice(null);
      try {
        await sendEmailVerification(firebaseUser);
        setVerificationNotice(`Verification email sent to ${firebaseUser.email}.`);
      } catch (err) {
        setVerificationNotice(
          err instanceof Error ? err.message : 'Unable to resend verification email.'
        );
      }
    };

    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 space-y-5">
          <div className="flex items-center gap-3">
            <Mail className="w-5 h-5 text-emerald-700 shrink-0" />
            <h1 className="text-lg font-bold text-slate-900">
              Verify Your Email Address
            </h1>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            A verification link was sent to{' '}
            <span className="font-medium text-slate-900">{firebaseUser.email}</span>.
            Verify your email to access the pharmacy database and POS counter.
          </p>

          {verificationNotice && (
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700">
              {verificationNotice}
            </div>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleCheckVerified}
              disabled={checkingVerify}
              className="w-full py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              {checkingVerify ? 'Checking status...' : "I've Verified My Email"}
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleResend}
                className="flex-1 py-2 px-3 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg cursor-pointer"
              >
                Resend Link
              </button>
              <button
                type="button"
                onClick={() => signOut(auth)}
                className="flex-1 py-2 px-3 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (profileError) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h1 className="text-base font-semibold text-slate-900">
            Authentication Verification Issue
          </h1>
          <p className="text-sm text-slate-600">{profileError}</p>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  if (!staffProfile) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-xl px-6 py-5 text-sm text-slate-600">
          Verifying staff permissions...
        </div>
      </div>
    );
  }

  if (!staffProfile.active) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
          <ShieldCheck className="w-8 h-8 text-red-600 mx-auto" />
          <h1 className="text-lg font-semibold text-slate-900">Account Suspended</h1>
          <p className="text-sm text-slate-600">
            Your staff account ({staffProfile.email}) is currently suspended. Please contact your pharmacy administrator.
          </p>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-lg cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const isAdmin = staffProfile.role === 'admin';
  const effectiveView: WorkspaceView =
    !isAdmin && view.panel === 'admin' ? { panel: 'seller', tab: 'pos' } : view;

  const breadcrumbLabel =
    effectiveView.panel === 'seller'
      ? effectiveView.tab === 'pos'
        ? 'Seller Panel / POS Checkout'
        : 'Seller Panel / My Shift Sales'
      : effectiveView.section === 'inventory'
      ? 'Admin Panel / Inventory & Batches'
      : effectiveView.section === 'expiry_tracker'
      ? 'Admin Panel / Expiry Monitor (12M → Days)'
      : effectiveView.section === 'analytics'
      ? 'Admin Panel / Sales & Profit Analytics'
      : effectiveView.section === 'sales_history'
      ? 'Admin Panel / All Sales History'
      : 'Admin Panel / Staff & Access';

  const navContent = (
    <div className="flex flex-col h-full bg-slate-900 text-slate-100">
      <div className="px-5 py-4 border-b border-slate-800">
        <span className="text-lg font-bold tracking-tight text-white font-display whitespace-nowrap">
          Veridian Rx
        </span>
        <p className="text-xs text-slate-400 mt-0.5">
          {isAdmin ? 'Admin & Counter Access' : 'Seller POS Counter'}
        </p>
      </div>

      <nav className="flex-1 p-3 space-y-6 overflow-y-auto">
        {isAdmin && (
          <div className="space-y-1">
            <p className="px-3 py-1 text-xs font-medium text-slate-400">
              Admin Console
            </p>
            <button
              type="button"
              onClick={() => {
                setView({ panel: 'admin', section: 'inventory' });
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                effectiveView.panel === 'admin' && effectiveView.section === 'inventory'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Boxes className="w-4 h-4 shrink-0" />
              <span className="truncate">Inventory &amp; Stock</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setView({ panel: 'admin', section: 'expiry_tracker' });
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                effectiveView.panel === 'admin' && effectiveView.section === 'expiry_tracker'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <CalendarClock className="w-4 h-4 shrink-0" />
                <span className="truncate">Expiry Monitor</span>
              </span>
              {expiry12MCount > 0 && (
                <span
                  className={`font-mono text-[11px] px-1.5 py-0.5 rounded tabular-nums shrink-0 ${
                    effectiveView.panel === 'admin' &&
                    effectiveView.section === 'expiry_tracker'
                      ? 'bg-emerald-800 text-emerald-100'
                      : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {expiry12MCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setView({ panel: 'admin', section: 'analytics' });
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                effectiveView.panel === 'admin' && effectiveView.section === 'analytics'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <BarChart3 className="w-4 h-4 shrink-0" />
              <span className="truncate">Profit &amp; Trends</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setView({ panel: 'admin', section: 'sales_history' });
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                effectiveView.panel === 'admin' && effectiveView.section === 'sales_history'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Receipt className="w-4 h-4 shrink-0" />
              <span className="truncate">All Sales History</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setView({ panel: 'admin', section: 'staff' });
                setMobileNavOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
                effectiveView.panel === 'admin' && effectiveView.section === 'staff'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span className="truncate">Staff &amp; Access</span>
            </button>
          </div>
        )}

        <div className="space-y-1">
          <p className="px-3 py-1 text-xs font-medium text-slate-400">
            Seller Panel
          </p>
          <button
            type="button"
            onClick={() => {
              setView({ panel: 'seller', tab: 'pos' });
              setMobileNavOpen(false);
            }}
            className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
              effectiveView.panel === 'seller' && effectiveView.tab === 'pos'
                ? 'bg-emerald-700 text-white'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <ShoppingBag className="w-4 h-4 shrink-0" />
            <span className="truncate">POS Checkout</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setView({ panel: 'seller', tab: 'history' });
              setMobileNavOpen(false);
            }}
            className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
              effectiveView.panel === 'seller' && effectiveView.tab === 'history'
                ? 'bg-emerald-700 text-white'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Receipt className="w-4 h-4 shrink-0" />
            <span className="truncate">My Shift Sales</span>
          </button>
        </div>
      </nav>

      <div className="p-4 border-t border-slate-800 space-y-3">
        <div>
          <p className="text-xs font-semibold text-white truncate">
            {staffProfile.displayName}
          </p>
          <p className="text-xs text-slate-400 truncate">
            {staffProfile.email} · {staffProfile.role === 'admin' ? 'Admin' : 'Seller'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => signOut(auth)}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 bg-slate-900 border-r border-slate-800 shrink-0 sticky top-0 h-screen">
        {navContent}
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-slate-900/50"
          onClick={() => setMobileNavOpen(false)}
        >
          <div
            className="w-72 max-w-[85vw] bg-slate-900 h-full border-r border-slate-800 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="absolute right-3 top-3 p-2 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              aria-label="Close navigation"
            >
              <X className="w-5 h-5" />
            </button>
            {navContent}
          </div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-4 sm:px-6 py-2.5 sm:py-3 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg cursor-pointer shrink-0"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-xs sm:text-sm font-medium text-slate-700 truncate">
              {breadcrumbLabel}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className={`inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-2 min-h-[40px] text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                criticalUnackCount > 0
                  ? 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'
                  : unackAlerts.length > 0
                  ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Bell className="w-3.5 h-3.5 shrink-0" />
              <span className="sm:hidden">Alerts ({unackAlerts.length})</span>
              <span className="hidden sm:inline">
                Expiry &amp; Stock Alerts ({unackAlerts.length})
              </span>
            </button>

            {isAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setView({ panel: 'admin', section: 'inventory' });
                    setAddModalSignal((n) => n + 1);
                  }}
                  className="sm:hidden inline-flex items-center justify-center min-w-[40px] min-h-[40px] px-2.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors shrink-0 cursor-pointer"
                  aria-label="Add Product"
                  title="Add Product"
                >
                  <PackagePlus className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setView({ panel: 'admin', section: 'inventory' });
                    setAddModalSignal((n) => n + 1);
                  }}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <PackagePlus className="w-3.5 h-3.5" />
                  Add Product
                </button>
              </>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1360px] w-full mx-auto space-y-5 sm:space-y-6">
          {unackAlerts.length > 0 && (
            <div
              className={`px-4 py-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 ${
                criticalUnackCount > 0
                  ? 'bg-red-50 border-red-200 text-red-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              <div className="flex items-start sm:items-center gap-2.5 text-xs sm:text-sm">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 sm:mt-0" />
                <span className="tabular-nums">
                  <strong>{unackAlerts.length} unacknowledged inventory alert(s):</strong>{' '}
                  {unackAlerts[0].title}
                  {unackAlerts.length > 1
                    ? ` and ${unackAlerts.length - 1} more batch warning(s).`
                    : '.'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                className="text-xs font-semibold underline hover:no-underline whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
              >
                Review Alerts
              </button>
            </div>
          )}

          {effectiveView.panel === 'admin' ? (
            <AdminDashboard
              section={effectiveView.section}
              medicines={medicines}
              sales={sales}
              staffList={staffList}
              staffInvites={staffInvites}
              currentUser={staffProfile}
              focusedMedicineId={focusedMedicineId}
              onClearFocusedMedicine={() => setFocusedMedicineId(null)}
              openAddModalSignal={addModalSignal}
            />
          ) : (
            <SellerPOS
              medicines={medicines}
              sales={sales}
              staff={staffProfile}
              activeTab={effectiveView.tab}
              onTabChange={(tab) => setView({ panel: 'seller', tab })}
            />
          )}
        </main>
      </div>

      <NotificationDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        alerts={alerts}
        userUid={staffProfile.uid}
        userName={staffProfile.displayName}
        userRole={staffProfile.role}
        onJumpToMedicine={
          isAdmin
            ? (medicineId) => {
                setView({ panel: 'admin', section: 'inventory' });
                setFocusedMedicineId(medicineId);
              }
            : undefined
        }
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PharmacyWorkspace />
    </ErrorBoundary>
  );
}
