import { useState, type FormEvent } from 'react';
import { KeyRound, LockKeyhole, Mail, ShieldCheck, UserRound } from 'lucide-react';
import { changePassword, requestPasswordReset } from '../services/pharmacyService';
import type { StaffMember } from '../types/pharmacy';

interface AccountSettingsProps {
  account: StaffMember;
}

export function AccountSettings({ account }: AccountSettingsProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [requestingReset, setRequestingReset] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handlePasswordChange = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setNotice(null);

    if (newPassword !== confirmPassword) {
      setError('The new passwords do not match.');
      return;
    }

    setSavingPassword(true);
    try {
      const result = await changePassword({ currentPassword, newPassword });
      setNotice(result.message);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to change your password.');
    } finally {
      setSavingPassword(false);
    }
  };

  const handlePasswordResetRequest = async () => {
    setError(null);
    setNotice(null);
    setRequestingReset(true);
    try {
      const result = await requestPasswordReset(account.email);
      setNotice(`${result.message} Check your inbox and follow the reset link.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to request a password reset.');
    } finally {
      setRequestingReset(false);
    }
  };

  return (
    <div className="max-w-4xl space-y-6">
      <header>
        <h1 className="text-xl font-semibold text-slate-900">Account &amp; security</h1>
        <p className="mt-1 text-sm text-slate-600">
          Review your staff account and manage your sign-in password.
        </p>
      </header>

      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-800">
            <UserRound className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">Account information</h2>
            <p className="text-sm text-slate-600">Your verified pharmacy staff profile.</p>
          </div>
        </div>

        <dl className="mt-5 grid gap-4 border-t border-slate-200 pt-5 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Display name</dt>
            <dd className="mt-1 text-sm font-medium text-slate-900">{account.displayName}</dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Email address</dt>
            <dd className="mt-1 flex items-center gap-2 text-sm font-medium text-slate-900">
              <Mail className="h-4 w-4 text-slate-500" aria-hidden="true" />
              <span className="break-all">{account.email}</span>
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Access role</dt>
            <dd className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-sm font-medium capitalize text-slate-800">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              {account.role}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">Account status</dt>
            <dd className="mt-1 text-sm font-medium text-emerald-800">
              {account.active ? 'Active' : 'Suspended'}
            </dd>
          </div>
        </dl>
        <p className="mt-5 text-xs text-slate-500">
          Ask your pharmacy administrator to update your staff role or profile details.
        </p>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-800">
            <LockKeyhole className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">Password</h2>
            <p className="text-sm text-slate-600">Use at least 10 characters for your new password.</p>
          </div>
        </div>

        {error && (
          <p role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-900">
            {notice}
          </p>
        )}

        <form onSubmit={handlePasswordChange} className="mt-5 max-w-xl space-y-4">
          <div>
            <label htmlFor="current-password" className="mb-1.5 block text-sm font-medium text-slate-800">
              Current password
            </label>
            <input
              id="current-password"
              type="password"
              autoComplete="current-password"
              required
              minLength={1}
              maxLength={128}
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
            />
          </div>
          <div>
            <label htmlFor="new-password" className="mb-1.5 block text-sm font-medium text-slate-800">
              New password
            </label>
            <input
              id="new-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={10}
              maxLength={128}
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
            />
          </div>
          <div>
            <label htmlFor="confirm-password" className="mb-1.5 block text-sm font-medium text-slate-800">
              Confirm new password
            </label>
            <input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={10}
              maxLength={128}
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/20"
            />
          </div>

          <div className="flex flex-col items-start gap-3 pt-1 sm:flex-row sm:items-center">
            <button
              type="submit"
              disabled={savingPassword || requestingReset}
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <KeyRound className="h-4 w-4" aria-hidden="true" />
              {savingPassword ? 'Updating password…' : 'Change password'}
            </button>
            <button
              type="button"
              onClick={handlePasswordResetRequest}
              disabled={savingPassword || requestingReset || !account.email}
              className="text-sm font-medium text-emerald-800 underline-offset-2 hover:underline disabled:cursor-not-allowed disabled:opacity-60"
            >
              {requestingReset ? 'Sending reset link…' : 'Forgot your current password?'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
