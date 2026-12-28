import React, { useState } from 'react';
import { Lock, Mail, X, ShieldAlert, Loader2, Compass } from 'lucide-react';
import { BETA_REQUEST_ACCESS_MAILTO } from '../config/betaConfig';
import { signInWithGoogle, isBetaNotInvitedError } from '../services/firebase';

interface DemoInterceptModalProps {
  isOpen: boolean;
  actionLabel: string;
  onClose: () => void;
  onAuthorizedSignIn?: () => void;
  onOpenBetaRequest?: (prefillEmail?: string | null) => void;
}

export const DemoInterceptModal: React.FC<DemoInterceptModalProps> = ({
  isOpen,
  actionLabel,
  onClose,
  onAuthorizedSignIn,
  onOpenBetaRequest,
}) => {
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [deniedEmail, setDeniedEmail] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleBetaSignIn = async () => {
    setIsSigningIn(true);
    setDeniedEmail(null);
    setErrorMsg(null);
    try {
      await signInWithGoogle();
      onAuthorizedSignIn?.();
    } catch (err: any) {
      if (isBetaNotInvitedError(err)) {
        setDeniedEmail(err.attemptedEmail || 'this account');
      } else if (err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request') {
        // ignore cancellation
      } else {
        setErrorMsg(err?.message || 'Sign-in could not be completed.');
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[5000] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-slate-900 border-2 border-orange-500/50 rounded-2xl shadow-2xl overflow-hidden text-slate-100 animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-slate-950 border-b border-slate-800 px-5 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-orange-500/20 border border-orange-500/40 flex items-center justify-center">
              <Lock className="w-4 h-4 text-orange-400" />
            </div>
            <div>
              <div className="font-mono text-[10px] font-black uppercase tracking-widest text-orange-400">
                Read-Only Demo · Closed Beta
              </div>
              <h2 className="text-sm font-black text-white leading-tight">
                {actionLabel || 'Write Action'} is Locked
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          <p className="text-sm text-slate-300 leading-relaxed">
            You&apos;re exploring the live <span className="font-bold text-white">LEDGEr</span> demo backed by real photo-logged river catches. Public sign-ups and data modifications aren&apos;t open yet while LEDGEr is in <span className="text-orange-400 font-semibold">Invite-Only Closed Beta</span>.
          </p>

          {deniedEmail && (
            <div className="p-3.5 rounded-xl bg-amber-950/75 border border-amber-500/70 text-amber-100 text-xs space-y-1.5">
              <div className="flex items-center gap-2 font-mono font-black uppercase text-amber-300 text-[11px]">
                <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0" />
                <span>Closed Beta — Invite Only</span>
              </div>
              <p className="leading-relaxed text-amber-100/90">
                <span className="font-mono font-bold text-white break-all">{deniedEmail}</span> is not on the invited beta tester list yet. Request an invite below to get access.
              </p>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-950/70 border border-red-500/50 text-red-200 text-xs">
              {errorMsg}
            </div>
          )}

          <div className="space-y-2.5 pt-1">
            {onOpenBetaRequest ? (
              <button
                type="button"
                onClick={() => {
                  const emailToPrefill = deniedEmail;
                  onClose();
                  onOpenBetaRequest(emailToPrefill);
                }}
                className="w-full py-3 px-4 rounded-xl bg-[#F97316] hover:bg-orange-500 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg transition cursor-pointer"
              >
                <Mail className="w-4 h-4" />
                <span>Request Beta Access</span>
              </button>
            ) : (
              <a
                href={BETA_REQUEST_ACCESS_MAILTO}
                className="w-full py-3 px-4 rounded-xl bg-[#F97316] hover:bg-orange-500 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg transition"
              >
                <Mail className="w-4 h-4" />
                <span>Request Beta Access</span>
              </a>
            )}

            <button
              type="button"
              onClick={handleBetaSignIn}
              disabled={isSigningIn}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
            >
              {isSigningIn ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-emerald-400" />
              )}
              <span>{isSigningIn ? 'Verifying Invite...' : 'Invited Beta Tester? Sign In'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="w-full py-2 px-4 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/60 font-mono text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Continue Exploring Demo</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
