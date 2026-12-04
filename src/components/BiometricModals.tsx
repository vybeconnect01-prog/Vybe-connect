import React, { useEffect, useState } from 'react';
import {
  Check,
  Fingerprint,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import {
  BiometricPurpose,
  BiometricSecurityStatus,
  enrollDeviceBiometrics,
  isPlatformBiometricAvailable,
  updateBiometricPreferences,
  verifyWithBackupPin,
  verifyWithDevicePasskey,
} from '../lib/biometricAuth';

interface BiometricChallengeModalProps {
  open: boolean;
  purpose: BiometricPurpose;
  title: string;
  description: string;
  status: BiometricSecurityStatus;
  getIdToken: () => Promise<string | null>;
  blocking?: boolean;
  onVerified: (proofToken: string) => void;
  onCancel?: () => void;
  onSignOutFallback?: () => void;
}

export function BiometricChallengeModal({
  open,
  purpose,
  title,
  description,
  status,
  getIdToken,
  blocking = false,
  onVerified,
  onCancel,
  onSignOutFallback,
}: BiometricChallengeModalProps) {
  const [busy, setBusy] = useState(false);
  const [pin, setPin] = useState('');
  const [showPinEntry, setShowPinEntry] = useState(() => !status.hasPasskey && status.hasPin);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setPin('');
      setErrorMsg(null);
      setShowPinEntry(!status.hasPasskey && status.hasPin);
    }
  }, [open, status.hasPasskey, status.hasPin]);

  if (!open) return null;

  const handlePasskeyVerify = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const idToken = await getIdToken();
      if (!idToken) throw new Error('Please sign in again to verify biometrics.');
      const proof = await verifyWithDevicePasskey(idToken, purpose);
      onVerified(proof);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Biometric verification failed.';
      setErrorMsg(msg);
      if (status.hasPin) {
        setShowPinEntry(true);
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePinVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(pin.trim())) {
      setErrorMsg('Enter your 6-digit Security PIN.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const idToken = await getIdToken();
      if (!idToken) throw new Error('Please sign in again to verify your Security PIN.');
      const proof = await verifyWithBackupPin(idToken, purpose, pin.trim());
      onVerified(proof);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Incorrect Security PIN.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[85] bg-black/88 backdrop-blur-md flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-w-sm bg-[#090B12] border border-vybeCyan/35 rounded-3xl p-6 shadow-2xl space-y-5 animate-slide-up">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-vybeCyan/15 border border-vybeCyan/40 flex items-center justify-center text-vybeCyan shrink-0 shadow-[0_0_24px_rgba(124,58,237,0.25)]">
              <Fingerprint className="w-6 h-6" />
            </div>
            <div>
              <div className="text-[10px] font-extrabold uppercase tracking-wider text-vybeCyan">
                Biometric Security Gate
              </div>
              <h2 className="font-display font-extrabold text-base text-white">{title}</h2>
            </div>
          </div>
          {!blocking && onCancel && (
            <button
              type="button"
              disabled={busy}
              onClick={onCancel}
              aria-label="Cancel biometric verification"
              className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <p className="text-xs text-zinc-300 leading-relaxed">{description}</p>

        {status.hasPasskey && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handlePasskeyVerify()}
            className="w-full py-3.5 min-h-[48px] rounded-2xl vybe-gradient-bg text-white font-display font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer hover:brightness-110 transition disabled:opacity-60"
          >
            <Fingerprint className="w-5 h-5" />
            <span>
              {busy
                ? 'Checking Biometrics...'
                : `Verify with ${status.credentialLabel || 'Fingerprint / Face ID'}`}
            </span>
          </button>
        )}

        {status.hasPin && (showPinEntry || !status.hasPasskey) && (
          <form onSubmit={(e) => void handlePinVerify(e)} className="space-y-2.5">
            <label className="block text-[11px] font-bold text-zinc-400">
              {status.hasPasskey ? 'Or enter your 6-digit Security PIN' : 'Enter 6-digit Security PIN'}
            </label>
            <div className="flex gap-2">
              <input
                type="password"
                inputMode="numeric"
                pattern="[0-9]{6}"
                maxLength={6}
                autoFocus={!status.hasPasskey}
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="••••••"
                className="flex-1 min-h-[44px] bg-surface border border-white/15 rounded-xl px-3.5 py-2 text-center text-base tracking-[0.45em] font-mono font-bold text-white focus:outline-none focus:border-vybeCyan"
              />
              <button
                type="submit"
                disabled={busy || pin.length !== 6}
                className="px-4 min-h-[44px] rounded-xl bg-white/10 hover:bg-white/20 text-xs font-extrabold text-white cursor-pointer disabled:opacity-40"
              >
                Unlock
              </button>
            </div>
          </form>
        )}

        {status.hasPasskey && status.hasPin && !showPinEntry && (
          <button
            type="button"
            onClick={() => setShowPinEntry(true)}
            className="w-full text-center text-[11px] font-semibold text-zinc-400 hover:text-vybeCyan cursor-pointer"
          >
            Use 6-digit Security PIN instead
          </button>
        )}

        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/35 text-xs text-red-200 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-red-300" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="flex items-center justify-between pt-1 text-[11px] text-zinc-500">
          <span className="inline-flex items-center gap-1">
            <Lock className="w-3 h-3 text-emerald-400" />
            <span>Server-verified security lock</span>
          </span>
          {blocking && onSignOutFallback ? (
            <button
              type="button"
              onClick={onSignOutFallback}
              className="text-zinc-400 hover:text-white font-semibold cursor-pointer"
            >
              Sign out
            </button>
          ) : (
            onCancel && (
              <button
                type="button"
                onClick={onCancel}
                className="text-zinc-400 hover:text-white font-semibold cursor-pointer"
              >
                Cancel
              </button>
            )
          )}
        </div>
      </div>
    </div>
  );
}

interface BiometricSetupModalProps {
  open: boolean;
  uid: string;
  email: string;
  displayName: string;
  status: BiometricSecurityStatus;
  getIdToken: () => Promise<string | null>;
  onStatusChange: (nextStatus: BiometricSecurityStatus) => void;
  onRequestManageProof: (reason: string) => Promise<string | null>;
  onClose: () => void;
  onShowToast?: (msg: string, icon?: string) => void;
}

export function BiometricSetupModal({
  open,
  uid,
  email,
  displayName,
  status,
  getIdToken,
  onStatusChange,
  onRequestManageProof,
  onClose,
  onShowToast,
}: BiometricSetupModalProps) {
  const [platformSupported, setPlatformSupported] = useState(false);
  const [protectLogin, setProtectLogin] = useState(true);
  const [protectDeposit, setProtectDeposit] = useState(true);
  const [protectWithdrawal, setProtectWithdrawal] = useState(true);
  const [pinInput, setPinInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setPinInput('');
    setProtectLogin(status.enabled ? status.protectLogin : true);
    setProtectDeposit(status.enabled ? status.protectDeposit : true);
    setProtectWithdrawal(status.enabled ? status.protectWithdrawal : true);
    void isPlatformBiometricAvailable().then(setPlatformSupported);
  }, [open, status]);

  if (!open) return null;

  const handleEnroll = async (preferPasskey: boolean) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      if (pinInput.trim() && !/^\d{6}$/.test(pinInput.trim())) {
        throw new Error('Security PIN must be exactly 6 digits.');
      }
      if (!preferPasskey && !/^\d{6}$/.test(pinInput.trim())) {
        throw new Error('Enter a 6-digit Security PIN to enable PIN protection.');
      }
      const idToken = await getIdToken();
      if (!idToken) throw new Error('Sign in first to configure biometric security.');

      let manageProof: string | undefined;
      if (status.enabled) {
        const verifiedProof = await onRequestManageProof(
          'Verify your current biometric lock before updating security credentials.'
        );
        if (!verifiedProof) {
          setBusy(false);
          return;
        }
        manageProof = verifiedProof;
      }

      const result = await enrollDeviceBiometrics({
        idToken,
        uid,
        email,
        displayName,
        pin: pinInput.trim() || undefined,
        protectLogin,
        protectDeposit,
        protectWithdrawal,
        manageProof,
        preferPasskey,
      });
      onStatusChange(result.status);
      onShowToast?.(
        result.status.hasPasskey
          ? 'Device biometric lock enabled for Login, Deposit & Withdrawal'
          : '6-digit Security PIN enabled for Login, Deposit & Withdrawal',
        '🛡️'
      );
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to configure biometric security.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveToggles = async () => {
    if (!status.enabled) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const idToken = await getIdToken();
      if (!idToken) throw new Error('Please sign in first.');
      const proof = await onRequestManageProof(
        'Verify your biometric lock before updating security preferences.'
      );
      if (!proof) {
        setBusy(false);
        return;
      }
      const next = await updateBiometricPreferences(
        idToken,
        { protectLogin, protectDeposit, protectWithdrawal },
        proof
      );
      onStatusChange(next);
      onShowToast?.('Biometric lock rules updated', '✓');
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update security preferences.');
    } finally {
      setBusy(false);
    }
  };

  const handleDisableAll = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const idToken = await getIdToken();
      if (!idToken) throw new Error('Please sign in first.');
      const proof = await onRequestManageProof(
        'Confirm with your current biometrics or PIN to disable security locks.'
      );
      if (!proof) {
        setBusy(false);
        return;
      }
      const next = await updateBiometricPreferences(idToken, { enabled: false }, proof);
      onStatusChange(next);
      onShowToast?.('Biometric security lock disabled', '🔓');
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to disable biometric lock.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Biometric Security Center"
    >
      <div className="w-full max-w-md bg-[#090B12] border border-white/15 rounded-3xl p-6 shadow-2xl space-y-5 my-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-vybeCyan/15 border border-vybeCyan/35 flex items-center justify-center text-vybeCyan shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h2 className="font-display font-extrabold text-lg text-white">
                Biometric Security Lock
              </h2>
              <p className="text-xs text-zinc-400">
                Protect sign-in sessions, coin deposits &amp; creator withdrawals
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close security settings"
            className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Current Status Pill-less Card */}
        <div className="p-3.5 rounded-2xl bg-surface border border-white/10 flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-xs font-bold text-white">
              {status.enabled
                ? status.credentialLabel || 'Security Lock Active'
                : 'Biometric Lock Not Active'}
            </div>
            <div className="text-[11px] text-zinc-400">
              {status.enabled
                ? [
                    status.hasPasskey ? 'Device Passkey active' : null,
                    status.hasPin ? '6-digit PIN active' : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')
                : platformSupported
                ? 'Fingerprint / Face ID / Screen Lock ready on this device'
                : 'Use Device Biometrics (standalone browser) or 6-digit Security PIN'}
            </div>
          </div>
          <span
            className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold ${
              status.enabled
                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                : 'bg-white/8 text-zinc-400'
            }`}
          >
            {status.enabled ? 'PROTECTED' : 'OFF'}
          </span>
        </div>

        {/* Protection Gates */}
        <div className="space-y-2">
          <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
            Require Biometrics For
          </div>
          {(
            [
              {
                label: 'Security Login Lock',
                sub: 'Verify Fingerprint / Face ID when opening or signing into your account',
                val: protectLogin,
                set: setProtectLogin,
              },
              {
                label: 'Wallet Deposits (Paystack & PayPal)',
                sub: 'Confirm coin package and custom USD top-ups before checkout',
                val: protectDeposit,
                set: setProtectDeposit,
              },
              {
                label: 'Creator Withdrawals (PayPal & Bank)',
                sub: 'Authorize every USD payout before submission',
                val: protectWithdrawal,
                set: setProtectWithdrawal,
              },
            ] as const
          ).map((gate) => (
            <button
              key={gate.label}
              type="button"
              onClick={() => gate.set(!gate.val)}
              className="w-full p-3 rounded-2xl bg-surface border border-white/10 hover:border-white/20 flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <div>
                <div className="text-xs font-bold text-white">{gate.label}</div>
                <div className="text-[11px] text-zinc-400 mt-0.5">{gate.sub}</div>
              </div>
              <span
                className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                  gate.val
                    ? 'bg-vybePurple border-vybePurple text-white'
                    : 'border-white/25 bg-obsidian'
                }`}
              >
                {gate.val && <Check className="w-3.5 h-3.5 stroke-[3]" />}
              </span>
            </button>
          ))}
        </div>

        {/* Optional / Backup 6-Digit Security PIN */}
        <div className="space-y-1.5">
          <label className="text-xs font-bold text-white flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5 text-vybeCyan" />
            <span>
              {status.hasPin ? 'Update 6-Digit Backup PIN (Optional)' : '6-Digit Backup PIN (Recommended)'}
            </span>
          </label>
          <input
            type="password"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="Enter 6 digits (e.g. 482910)"
            className="w-full min-h-[42px] bg-surface border border-white/15 rounded-xl px-3.5 py-2 text-sm font-mono tracking-[0.35em] text-white placeholder:tracking-normal placeholder:font-sans placeholder:text-zinc-500 focus:outline-none focus:border-vybeCyan"
          />
          <p className="text-[11px] text-zinc-500">
            Stored securely with cryptographic salted hashing on the server so payouts stay protected even on devices without hardware biometrics.
          </p>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/35 text-xs text-red-200">
            {errorMsg}
          </div>
        )}

        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleEnroll(true)}
            className="w-full py-3.5 min-h-[46px] rounded-2xl vybe-gradient-bg text-white font-display font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer hover:brightness-110 transition"
          >
            <Fingerprint className="w-5 h-5" />
            <span>
              {busy
                ? 'Configuring...'
                : status.hasPasskey
                ? 'Re-register Fingerprint / Face ID'
                : 'Enable Fingerprint / Face ID'}
            </span>
          </button>

          {pinInput.trim().length === 6 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleEnroll(false)}
              className="w-full py-2.5 min-h-[40px] rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5 text-vybeCyan" />
              <span>Save 6-Digit Security PIN Only</span>
            </button>
          )}

          {status.enabled && (
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleSaveToggles()}
                className="flex-1 py-2.5 rounded-xl bg-white/8 hover:bg-white/15 text-xs font-bold text-white cursor-pointer"
              >
                Save Rules
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDisableAll()}
                className="px-4 py-2.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-xs font-bold text-red-300 cursor-pointer"
              >
                Disable Lock
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
