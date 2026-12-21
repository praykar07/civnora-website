import { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import { AlertCircle, CheckCircle2, Mail, ShieldCheck, X } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { TranslationDict } from '../i18n/translations';

interface Props {
  open: boolean;
  initialStaffMode?: boolean;
  t: TranslationDict;
  onClose: () => void;
  onSuccess: (message: string, intent: 'citizen' | 'staff') => void;
}

export function AuthModal({ open, initialStaffMode = false, t, onClose, onSuccess }: Props) {
  const [mode, setMode] = useState<'google' | 'login' | 'register' | 'reset'>('google');
  const [staffMode, setStaffMode] = useState(initialStaffMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  useEffect(() => {
    if (open) {
      setStaffMode(initialStaffMode);
      setMode('google');
      setError('');
      setInfo('');
    }
  }, [open, initialStaffMode]);

  if (!open) return null;

  const intent: 'citizen' | 'staff' = staffMode ? 'staff' : 'citizen';

  const handleGoogle = async () => {
    setBusy(true);
    setError('');
    setInfo('');
    try {
      await signInWithPopup(auth, googleProvider);
      onSuccess(
        staffMode ? 'Verifying authorized staff credentials...' : 'Signed in with Google successfully.',
        intent,
      );
      onClose();
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setError('Sign-in popup was closed before completing.');
      } else {
        setError(err instanceof Error ? err.message : 'Unable to sign in with Google.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setInfo('');
    try {
      if (mode === 'reset') {
        await sendPasswordResetEmail(auth, email.trim());
        setInfo(t.auth.resetSent);
      } else if (mode === 'register' && !staffMode) {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (name.trim()) {
          await updateProfile(cred.user, { displayName: name.trim() });
        }
        await sendEmailVerification(cred.user).catch(() => null);
        onSuccess('Account created. Please check your inbox to verify your email address.', 'citizen');
        onClose();
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        onSuccess(
          staffMode ? 'Verifying authorized staff credentials...' : 'Signed in successfully.',
          intent,
        );
        onClose();
      }
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setError('Email/Password sign-in is not yet enabled in Firebase Console → Authentication → Sign-in method. Please use Google Sign-In below.');
      } else if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
        setError('Invalid email or password.');
      } else if (code === 'auth/email-already-in-use') {
        setError('An account with this email already exists.');
      } else {
        setError(err instanceof Error ? err.message : 'Authentication failed.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0E2038]/60 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
        <div
          className={`flex items-center justify-between px-6 py-4 border-b border-slate-200 ${
            staffMode ? 'bg-[#142B4A] text-white' : ''
          }`}
        >
          <div className="flex items-center gap-2">
            {staffMode ? (
              <>
                <ShieldCheck className="w-5 h-5 text-blue-300" />
                <h2 className="font-display text-lg font-bold text-white">
                  Staff & Admin Sign-In
                </h2>
              </>
            ) : (
              <img
                src="/assets/aistudio/8f3ae32c-294c-4568-97ab-e9e5ed9d0409_cde4fab0.png"
                alt={t.brandName}
                className="h-12 w-auto object-contain mix-blend-multiply"
              />
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-1.5 rounded-lg ${
              staffMode
                ? 'text-slate-300 hover:text-white hover:bg-white/10'
                : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
            }`}
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <p className="text-sm text-slate-600">
            {staffMode
              ? 'Sign in with a verified municipal officer or Super Admin account. After verification, your authorized dashboard will open automatically.'
              : t.auth.signInPrompt}
          </p>

          <button
            type="button"
            disabled={busy}
            onClick={handleGoogle}
            className={`w-full flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-lg text-white text-sm font-semibold transition-colors disabled:opacity-60 ${
              staffMode ? 'bg-[#142B4A] hover:bg-[#0E2038]' : 'bg-[#2563EB] hover:bg-[#1D4ED8]'
            }`}
          >
            <svg className="w-4 h-4 bg-white rounded-full p-0.5" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
            </svg>
            {busy && mode === 'google' ? 'Connecting...' : staffMode ? 'Continue with Staff Google Account' : t.auth.continueWithGoogle}
          </button>

          <div className="flex items-center gap-3 text-xs text-slate-400">
            <span className="h-px flex-1 bg-slate-200" />
            <span>or use email</span>
            <span className="h-px flex-1 bg-slate-200" />
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(staffMode ? (['login', 'reset'] as const) : (['login', 'register', 'reset'] as const)).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setMode(tab);
                  setError('');
                  setInfo('');
                }}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === tab
                    ? 'bg-white text-[#142B4A] shadow-sm'
                    : 'text-slate-600 hover:text-[#142B4A]'
                }`}
              >
                {tab === 'login' ? t.auth.emailSignIn : tab === 'register' ? t.auth.createAccount : t.auth.forgotPassword}
              </button>
            ))}
          </div>

          {mode !== 'google' && (
            <form onSubmit={handleEmailSubmit} className="space-y-3">
              {mode === 'register' && !staffMode && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">{t.auth.fullName}</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">{t.auth.email}</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>
              {mode !== 'reset' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">{t.auth.password}</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                </div>
              )}
              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#142B4A] hover:bg-[#0E2038] text-white text-sm font-medium transition-colors disabled:opacity-60"
              >
                <Mail className="w-4 h-4" />
                {mode === 'register' && !staffMode ? t.auth.createAccount : mode === 'reset' ? 'Send Reset Link' : t.auth.signIn}
              </button>
              <p className="text-[11px] text-slate-500 leading-relaxed">{t.auth.emailNote}</p>
            </form>
          )}

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-red-50 text-red-700 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          {info && (
            <div className="flex items-start gap-2 p-3 rounded-lg bg-emerald-50 text-emerald-700 text-xs">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{info}</span>
            </div>
          )}

          <div className="pt-2 border-t border-slate-100 flex items-center justify-center">
            <button
              type="button"
              onClick={() => {
                setStaffMode((s) => !s);
                setMode('google');
                setError('');
                setInfo('');
              }}
              className="text-xs text-slate-500 hover:text-[#142B4A] underline-offset-2 hover:underline transition-colors"
            >
              {staffMode ? 'Back to Citizen Sign-In' : 'Authorized Staff / Admin Access'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
