import React, { useState } from 'react';
import {
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
} from 'lucide-react';
import type { AuthenticatedUser } from '../types/auth';

type AuthMode = 'login' | 'signup' | 'reset';

interface AuthGateProps {
  onAuthenticated: (user: AuthenticatedUser) => void | Promise<void>;
}

async function authRequest<T>(path: string, payload: Record<string, string>): Promise<T> {
  const response = await fetch(`/api/auth${path}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const result = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(result.error || 'Unable to complete authentication.');
  return result;
}

function PharmacyCounterIllustration() {
  return (
    <svg
      viewBox="0 0 640 580"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="w-full h-full object-cover select-none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="bgSky" x1="0" y1="0" x2="640" y2="580" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EFF5FF" />
          <stop offset="65%" stopColor="#DDEAFF" />
          <stop offset="100%" stopColor="#C4DAFF" />
        </linearGradient>
        <linearGradient id="counterBlue" x1="320" y1="310" x2="540" y2="575" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E6F0FF" />
          <stop offset="60%" stopColor="#B8D2FF" />
          <stop offset="100%" stopColor="#4F79F6" />
        </linearGradient>
        <linearGradient id="waveShadow" x1="0" y1="0" x2="210" y2="580" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#9DBAF8" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#4A74F5" stopOpacity="0.35" />
        </linearGradient>
      </defs>

      {/* Soft Pharmacy Interior Background */}
      <rect width="640" height="580" fill="url(#bgSky)" />

      {/* Backlit Pharmacy Shelving */}
      <g opacity="0.9">
        <rect x="135" y="38" width="495" height="6" rx="3" fill="#CBDDFC" />
        <rect x="135" y="122" width="495" height="6" rx="3" fill="#CBDDFC" />
        <rect x="135" y="206" width="495" height="6" rx="3" fill="#CBDDFC" />
        <rect x="135" y="290" width="495" height="6" rx="3" fill="#CBDDFC" />

        {/* Top Shelf Items */}
        <rect x="220" y="6" width="24" height="32" rx="3" fill="#C7DBFE" />
        <rect x="252" y="14" width="38" height="24" rx="3" fill="#E9F2FF" stroke="#B7CFF9" strokeWidth="1.5" />
        <rect x="304" y="4" width="22" height="34" rx="4" fill="#9BBDFC" />
        <rect x="332" y="10" width="22" height="28" rx="4" fill="#B6CEFD" />
        <rect x="385" y="8" width="48" height="30" rx="3" fill="#FFFFFF" stroke="#C7DBFE" strokeWidth="1.5" />
        <rect x="448" y="2" width="28" height="36" rx="4" fill="#A4C4FD" />
        <rect x="510" y="12" width="54" height="26" rx="3" fill="#EBF3FF" stroke="#BDCEF8" strokeWidth="1.5" />

        {/* Second Shelf Items */}
        <rect x="195" y="72" width="34" height="50" rx="4" fill="#E6F0FF" stroke="#B8D0FA" strokeWidth="1.5" />
        <rect x="202" y="84" width="20" height="24" rx="2" fill="#FFFFFF" />
        <rect x="240" y="72" width="34" height="50" rx="4" fill="#E6F0FF" stroke="#B8D0FA" strokeWidth="1.5" />
        <rect x="247" y="84" width="20" height="24" rx="2" fill="#FFFFFF" />
        <rect x="292" y="88" width="52" height="34" rx="4" fill="#C9DDFE" />
        <rect x="366" y="78" width="44" height="44" rx="5" fill="#99BBFC" />
        <rect x="424" y="92" width="60" height="30" rx="4" fill="#FFFFFF" stroke="#BDD3FC" strokeWidth="1.5" />
        <rect x="525" y="76" width="26" height="46" rx="4" fill="#D2E4FE" />
        <rect x="558" y="84" width="26" height="38" rx="4" fill="#AFCBFC" />

        {/* Third Shelf Items */}
        <rect x="210" y="160" width="46" height="46" rx="4" fill="#D5E5FF" />
        <rect x="272" y="172" width="58" height="34" rx="4" fill="#FFFFFF" stroke="#B6CFFA" strokeWidth="1.5" />
        <rect x="348" y="166" width="24" height="40" rx="4" fill="#6F94F8" />
        <rect x="380" y="178" width="44" height="28" rx="3" fill="#E9F2FF" />
        <rect x="530" y="162" width="52" height="44" rx="4" fill="#FFFFFF" stroke="#C2D8FE" strokeWidth="1.5" />
        <rect x="592" y="168" width="24" height="38" rx="4" fill="#B4CEFD" />

        {/* Fourth Shelf Items */}
        <rect x="218" y="252" width="44" height="38" rx="4" fill="#B5CEFC" />
        <rect x="278" y="246" width="26" height="44" rx="4" fill="#E7F1FF" />
        <rect x="546" y="250" width="44" height="40" rx="4" fill="#DCE9FF" />
      </g>

      {/* Pharmacist Character (Right behind counter) */}
      <g>
        {/* Back Hair */}
        <path
          d="M446 112 C422 114, 412 140, 416 164 C404 176, 404 204, 418 214 C422 228, 438 236, 456 232 L512 232 C528 232, 544 218, 540 198 C550 184, 546 162, 530 154 C534 130, 518 106, 492 104 C476 102, 460 105, 446 112 Z"
          fill="#15286B"
        />
        {/* Blue Coat & White Coat Collar */}
        <path
          d="M424 234 C424 202, 450 190, 480 190 C512 190, 536 204, 542 236 L552 326 L414 326 Z"
          fill="#3E6EF5"
        />
        <path
          d="M454 192 L506 192 L500 326 L458 326 Z"
          fill="#FFFFFF"
        />
        {/* Neck & Face */}
        <rect x="470" y="164" width="18" height="32" rx="8" fill="#FAD2BE" />
        <circle cx="479" cy="146" r="24" fill="#FAD2BE" />
        {/* Hair Bangs */}
        <path
          d="M454 142 C456 122, 474 116, 492 122 C504 126, 506 138, 503 146 C495 134, 472 132, 454 142 Z"
          fill="#15286B"
        />
        {/* Glasses & Smile */}
        <circle cx="469" cy="148" r="6" stroke="#4A5A8C" strokeWidth="1.5" fill="none" />
        <circle cx="485" cy="148" r="6" stroke="#4A5A8C" strokeWidth="1.5" fill="none" />
        <line x1="475" y1="148" x2="479" y2="148" stroke="#4A5A8C" strokeWidth="1.5" />
        <path d="M474 159 Q478 163 483 159" stroke="#C57D68" strokeWidth="1.5" strokeLinecap="round" fill="none" />

        {/* Left Arm holding Clipboard */}
        <path
          d="M428 214 L402 268 L428 282 L448 242"
          fill="#3461E6"
        />
        <rect x="394" y="218" width="46" height="62" rx="4" transform="rotate(-10 394 218)" fill="#162658" />
        <rect x="410" y="214" width="14" height="6" rx="2" transform="rotate(-10 410 214)" fill="#7A9BF9" />
        {/* Right Arm pointing toward clipboard */}
        <path
          d="M532 222 L546 276 L478 274 L474 256 L516 258 L512 228 Z"
          fill="#3E6EF5"
        />
        <circle cx="468" cy="264" r="9" fill="#FAD2BE" />
      </g>

      {/* Pharmacy Counter */}
      <g>
        {/* Counter Top */}
        <rect x="336" y="314" width="286" height="22" rx="6" fill="#FFFFFF" />
        <rect x="336" y="330" width="286" height="6" fill="#D7E5FD" />
        {/* Counter Front Body */}
        <path
          d="M352 336 H610 V540 C610 555, 595 570, 575 570 H352 Z"
          fill="url(#counterBlue)"
        />
        {/* Medical Plus Cross on Counter */}
        <rect x="473" y="424" width="12" height="38" rx="3" fill="#FFFFFF" />
        <rect x="460" y="437" width="38" height="12" rx="3" fill="#FFFFFF" />
      </g>

      {/* Patient / Customer Character (Center-Left) */}
      <g>
        {/* Pants / Trousers */}
        <path
          d="M238 386 L342 386 L354 532 L252 532 Z"
          fill="#D4D2D5"
        />
        <line x1="296" y1="428" x2="300" y2="532" stroke="#B6B4B9" strokeWidth="2" />
        {/* Striped Shirt */}
        <path
          d="M242 238 C252 214, 280 206, 312 214 C342 222, 356 244, 362 282 L344 388 L236 388 C222 336, 224 278, 242 238 Z"
          fill="#3D70F5"
        />
        {/* Shirt Stripes */}
        <path d="M238 256 Q296 244 352 258" stroke="#608DF9" strokeWidth="5" fill="none" />
        <path d="M234 282 Q296 270 356 284" stroke="#608DF9" strokeWidth="5" fill="none" />
        <path d="M232 308 Q294 298 354 312" stroke="#608DF9" strokeWidth="5" fill="none" />
        <path d="M234 334 Q292 326 350 338" stroke="#608DF9" strokeWidth="5" fill="none" />
        <path d="M238 360 Q292 354 346 364" stroke="#608DF9" strokeWidth="5" fill="none" />
        {/* Shirt Collar & Sleeve */}
        <path d="M276 212 Q302 226 322 216" stroke="#16296C" strokeWidth="7" strokeLinecap="round" fill="none" />
        <path d="M230 278 L272 292" stroke="#16296C" strokeWidth="8" strokeLinecap="round" />

        {/* Raised Hand talking to Pharmacist */}
        <path d="M342 260 L376 286 L390 250 L374 244 L366 266 L346 244 Z" fill="#FAD4C0" />
        <circle cx="386" cy="242" r="10" fill="#FAD4C0" />

        {/* Head & Hair */}
        <rect x="284" y="182" width="22" height="32" rx="10" fill="#FAD4C0" />
        <circle cx="298" cy="166" r="24" fill="#FAD4C0" />
        <path
          d="M274 166 C268 144, 280 124, 304 126 C318 128, 326 140, 320 152 C310 144, 294 144, 286 154 C282 160, 282 168, 274 166 Z"
          fill="#15286B"
        />
        <circle cx="312" cy="165" r="2" fill="#15286B" />
      </g>

      {/* Curved S-Wave Divider (White Left Edge with Soft Blue Shadow Lip) */}
      <path
        d="M0 0 H212 C180 70, 94 118, 92 206 C90 302, 232 346, 284 446 C318 510, 358 564, 466 580 H0 Z"
        fill="url(#waveShadow)"
        transform="translate(14, 0)"
      />
      <path
        d="M0 0 H202 C170 70, 84 118, 82 206 C80 302, 222 346, 274 446 C308 510, 348 564, 456 580 H0 Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

function MobilePharmacyWaveBanner() {
  return (
    <div className="lg:hidden relative bg-gradient-to-br from-[#EAF1FF] via-[#DCE8FD] to-[#C8DCFF] h-44 sm:h-52 overflow-hidden select-none">
      <svg
        viewBox="0 0 640 240"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full object-cover"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="mobWaveShadow" x1="0" y1="150" x2="640" y2="240" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#9DBAF8" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#4A74F5" stopOpacity="0.35" />
          </linearGradient>
        </defs>

        {/* Pharmacy Shelves */}
        <g opacity="0.85">
          <rect x="40" y="34" width="560" height="5" rx="2.5" fill="#CBDDFC" />
          <rect x="40" y="92" width="560" height="5" rx="2.5" fill="#CBDDFC" />
          <rect x="70" y="10" width="22" height="24" rx="3" fill="#B6CEFD" />
          <rect x="104" y="14" width="38" height="20" rx="3" fill="#FFFFFF" stroke="#B7CFF9" strokeWidth="1.5" />
          <rect x="160" y="8" width="24" height="26" rx="3" fill="#99BBFC" />
          <rect x="480" y="12" width="44" height="22" rx="3" fill="#FFFFFF" stroke="#BDD3FC" strokeWidth="1.5" />
          <rect x="536" y="6" width="24" height="28" rx="3" fill="#AFCBFC" />
          <rect x="78" y="58" width="30" height="34" rx="4" fill="#E6F0FF" stroke="#B8D0FA" strokeWidth="1.5" />
          <rect x="118" y="66" width="46" height="26" rx="4" fill="#C9DDFE" />
          <rect x="498" y="56" width="34" height="36" rx="4" fill="#E6F0FF" stroke="#B8D0FA" strokeWidth="1.5" />
          <rect x="544" y="64" width="24" height="28" rx="4" fill="#6F94F8" />
        </g>

        {/* Pharmacist behind counter */}
        <g transform="translate(20, -48)">
          <path
            d="M396 112 C372 114, 362 140, 366 164 C354 176, 354 204, 368 214 C372 228, 388 236, 406 232 L462 232 C478 232, 494 218, 490 198 C500 184, 496 162, 480 154 C484 130, 468 106, 442 104 C426 102, 410 105, 396 112 Z"
            fill="#15286B"
          />
          <path
            d="M374 234 C374 202, 400 190, 430 190 C462 190, 486 204, 492 236 L500 296 L364 296 Z"
            fill="#3E6EF5"
          />
          <path d="M404 192 L456 192 L450 296 L408 296 Z" fill="#FFFFFF" />
          <rect x="420" y="164" width="18" height="32" rx="8" fill="#FAD2BE" />
          <circle cx="429" cy="146" r="22" fill="#FAD2BE" />
          <path
            d="M406 142 C408 122, 424 116, 442 122 C454 126, 456 138, 453 146 C445 134, 422 132, 406 142 Z"
            fill="#15286B"
          />
          <circle cx="420" cy="148" r="5.5" stroke="#4A5A8C" strokeWidth="1.5" fill="none" />
          <circle cx="435" cy="148" r="5.5" stroke="#4A5A8C" strokeWidth="1.5" fill="none" />
          <line x1="425.5" y1="148" x2="429.5" y2="148" stroke="#4A5A8C" strokeWidth="1.5" />
          <rect x="348" y="216" width="42" height="54" rx="4" transform="rotate(-10 348 216)" fill="#162658" />
        </g>

        {/* Patient */}
        <g transform="translate(-20, -40)">
          <path
            d="M212 222 C222 198, 250 190, 282 198 C312 206, 326 228, 332 266 L316 320 L206 320 Z"
            fill="#3D70F5"
          />
          <path d="M208 240 Q266 228 322 242" stroke="#608DF9" strokeWidth="4.5" fill="none" />
          <path d="M204 264 Q266 254 326 266" stroke="#608DF9" strokeWidth="4.5" fill="none" />
          <rect x="254" y="168" width="20" height="30" rx="9" fill="#FAD4C0" />
          <circle cx="268" cy="152" r="22" fill="#FAD4C0" />
          <path
            d="M244 152 C238 130, 250 112, 274 114 C288 116, 296 128, 290 140 C280 132, 264 132, 256 142 Z"
            fill="#15286B"
          />
        </g>

        {/* Counter Top & Plus Emblem */}
        <rect x="315" y="168" width="250" height="14" rx="5" fill="#FFFFFF" />
        <rect x="330" y="182" width="220" height="58" fill="#5D87F7" />
        <rect x="434" y="191" width="9" height="26" rx="2" fill="#FFFFFF" />
        <rect x="425.5" y="199.5" width="26" height="9" rx="2" fill="#FFFFFF" />

        {/* Horizontal S-Wave Divider */}
        <path
          d="M0 196 C120 156, 230 226, 370 198 C485 174, 565 186, 640 202 V240 H0 Z"
          fill="url(#mobWaveShadow)"
          transform="translate(0, -8)"
        />
        <path
          d="M0 204 C120 164, 230 232, 370 204 C485 180, 565 192, 640 208 V240 H0 Z"
          fill="#FFFFFF"
        />
      </svg>
    </div>
  );
}

export function AuthGate({ onAuthenticated }: AuthGateProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState('');

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (mode === 'signup' || mode === 'reset') {
      if (mode === 'signup' && !fullName.trim()) {
        setError('Please enter your staff display name.');
        return;
      }
      if (password.length < 10) {
        setError('Password must be at least 10 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    } else if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        const result = await authRequest<{ user: AuthenticatedUser }>('/login', {
          email: email.trim(),
          password,
        });
        await onAuthenticated(result.user);
      } else if (mode === 'signup') {
        const result = await authRequest<{ message: string }>('/register', {
          email: email.trim(),
          password,
          displayName: fullName.trim().slice(0, 100),
        });
        setNotice(result.message);
        setPendingVerificationEmail(email.trim());
        setPassword('');
        setConfirmPassword('');
        setMode('login');
      } else {
        const result = await authRequest<{ message: string }>('/password-reset/confirm', {
          token: resetToken,
          password,
        });
        setNotice(result.message);
        setPassword('');
        setConfirmPassword('');
        setResetToken('');
        setMode('login');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to complete authentication.';
      setError(message);
      if (message.includes('Verify your email address before signing in.')) {
        setPendingVerificationEmail(email.trim());
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordReset = async () => {
    setError(null);
    setNotice(null);
    if (!email.trim()) {
      setError('Enter your email address above first to receive a password reset link.');
      return;
    }
    setSubmitting(true);
    try {
      const result = await authRequest<{ message: string }>('/password-reset/request', {
        email: email.trim(),
      });
      setNotice(result.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to request a password reset.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      const result = await authRequest<{ message: string }>('/resend-verification', {
        email: pendingVerificationEmail,
      });
      setNotice(result.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to resend the verification link.');
    } finally {
      setSubmitting(false);
    }
  };

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
    setNotice(null);
    setResetToken('');
  };

  React.useEffect(() => {
    const action = window.location.hash.slice(1);
    const separator = action.indexOf('=');
    if (separator < 0) return;
    const actionName = action.slice(0, separator);
    const token = action.slice(separator + 1);
    if (!token || (actionName !== 'verify' && actionName !== 'reset')) return;

    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    if (actionName === 'reset') {
      setResetToken(token);
      setMode('reset');
      setNotice('Choose a new password for your account.');
      return;
    }

    void authRequest<{ message: string }>('/verify-email', { token })
      .then((result) => setNotice(result.message))
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Unable to verify your email.');
      });
  }, []);

  const modeTitle = mode === 'login' ? 'Login' : mode === 'signup' ? 'Sign Up' : 'Reset Password';

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#EAF1FF] via-[#DCE8FD] to-[#CEDFFD] flex items-center justify-center p-3 sm:p-6 lg:p-8">
      <div className="w-full max-w-md sm:max-w-lg lg:max-w-5xl bg-white rounded-2xl shadow-xl shadow-blue-950/10 border border-white/80 overflow-hidden grid grid-cols-1 lg:grid-cols-12 lg:min-h-[580px]">
        {/* Mobile & Tablet Top Curved Wave Banner */}
        <MobilePharmacyWaveBanner />

        {/* Left White Authentication Column */}
        <div className="lg:col-span-5 bg-white px-5 pb-6 pt-3 sm:px-9 sm:pb-9 sm:pt-4 lg:px-11 lg:py-11 flex flex-col justify-between relative z-10">
          <div className="space-y-5 sm:space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#111D4A] font-display">
                {modeTitle}
              </h1>

              {mode !== 'reset' && (
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap min-h-[34px] ${
                    mode === 'login'
                      ? 'bg-white text-[#111D4A] shadow-xs'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap min-h-[34px] ${
                    mode === 'signup'
                      ? 'bg-white text-[#111D4A] shadow-xs'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  Sign Up
                </button>
                </div>
              )}
            </div>

            <div>
              <p className="text-sm font-semibold text-slate-700">
                Welcome to Veridian Rx Pharmacy Platform
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {mode === 'login'
                  ? 'Sign in to access Admin Inventory & Analytics or Seller Counter POS.'
                  : mode === 'signup'
                  ? 'Create a staff account to access the pharmacy dispensary platform.'
                  : 'Enter a new password to restore access to your account.'}
              </p>
            </div>

            {error && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 leading-relaxed">
                {error}
                {pendingVerificationEmail && error.includes('Verify your email address') && (
                  <button
                    type="button"
                    onClick={handleResendVerification}
                    disabled={submitting}
                    className="ml-1 font-semibold underline disabled:opacity-60"
                  >
                    Resend verification
                  </button>
                )}
              </div>
            )}

            {notice && (
              <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-800 leading-relaxed">
                {notice}
                {pendingVerificationEmail &&
                  mode === 'login' &&
                  notice.toLowerCase().includes('verification') && (
                  <button
                    type="button"
                    onClick={handleResendVerification}
                    disabled={submitting}
                    className="ml-1 font-semibold underline disabled:opacity-60"
                  >
                    Resend verification
                  </button>
                )}
              </div>
            )}

            <form onSubmit={handleEmailSubmit} className="space-y-3.5">
              {mode === 'signup' && (
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Full name (e.g. Maria Santos, RPh)"
                    aria-label="Full Name"
                    className="w-full min-h-[44px] pl-10 pr-3 py-2.5 text-sm text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#3B66F5]/20 focus:border-[#3B66F5]"
                  />
                </div>
              )}

              {mode !== 'reset' && (
                <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Username or email"
                  aria-label="Email Address"
                  className="w-full min-h-[44px] pl-10 pr-3 py-2.5 text-sm text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#3B66F5]/20 focus:border-[#3B66F5]"
                />
                </div>
              )}

              {mode !== 'reset' && (
                <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={mode === 'login' ? 1 : 10}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="password"
                  aria-label="Password"
                  className="w-full min-h-[44px] pl-10 pr-11 py-2.5 text-sm text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#3B66F5]/20 focus:border-[#3B66F5]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
                </div>
              )}

              {(mode === 'signup' || mode === 'reset') && (
                <>
                  {mode === 'reset' && (
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={10}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="New password"
                        aria-label="New Password"
                        className="w-full min-h-[44px] pl-10 pr-11 py-2.5 text-sm text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#3B66F5]/20 focus:border-[#3B66F5]"
                      />
                    </div>
                  )}
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={10}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Confirm password"
                      aria-label="Confirm Password"
                      className="w-full min-h-[44px] pl-10 pr-3 py-2.5 text-sm text-slate-900 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#3B66F5]/20 focus:border-[#3B66F5]"
                    />
                  </div>
                </>
              )}

              {mode === 'login' && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handlePasswordReset}
                    className="py-1 text-xs font-medium text-[#3B66F5] hover:underline cursor-pointer"
                  >
                    Forgot?
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[44px] py-2.5 px-4 bg-[#3B66F5] hover:bg-[#2E55DC] text-white text-sm font-semibold rounded-md shadow-sm shadow-blue-600/20 transition-colors cursor-pointer disabled:opacity-60"
              >
                {submitting
                  ? mode === 'login'
                    ? 'Logging in...'
                    : mode === 'signup'
                    ? 'Creating Account...'
                    : 'Updating Password...'
                  : mode === 'login'
                  ? 'Login'
                  : mode === 'signup'
                  ? 'Sign Up'
                  : 'Update Password'}
              </button>
            </form>

          </div>

          <p className="text-xs text-slate-400 pt-5 sm:pt-6">
            {mode === 'reset' ? (
              <>
                Remember your password?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="text-[#3B66F5] font-medium hover:underline cursor-pointer"
                >
                  Back to Login
                </button>
              </>
            ) : mode === 'login' ? (
              <>
                Need a staff account?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className="text-[#3B66F5] font-medium hover:underline cursor-pointer"
                >
                  Sign Up
                </button>
              </>
            ) : (
              <>
                Already registered?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="text-[#3B66F5] font-medium hover:underline cursor-pointer"
                >
                  Login
                </button>
              </>
            )}
          </p>
        </div>

        {/* Right Curved Wave & Pharmacist Illustration Panel (Desktop) */}
        <div className="hidden lg:block lg:col-span-7 relative bg-[#EAF1FF] -ml-10">
          <PharmacyCounterIllustration />
        </div>
      </div>
    </div>
  );
}

