import React, { useState } from 'react';
import {
  Lock,
  Compass,
  Mail,
  ShieldAlert,
  MapPin,
  LineChart,
  Award,
  Loader2,
  AlertTriangle,
} from 'lucide-react';
import { LogoGraphic } from './LogoGraphic';
import { BetaRequestModal } from './BetaRequestModal';
import { signInWithGoogle, isBetaNotInvitedError } from '../services/firebase';

interface ClosedBetaGateProps {
  onEnterDemo: () => void;
  onAuthorizedSignIn?: () => void;
  deniedEmail?: string | null;
  onClearDeniedEmail?: () => void;
}

export const ClosedBetaGate: React.FC<ClosedBetaGateProps> = ({
  onEnterDemo,
  onAuthorizedSignIn,
  deniedEmail,
  onClearDeniedEmail,
}) => {
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [localDeniedEmail, setLocalDeniedEmail] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isRequestModalOpen, setIsRequestModalOpen] = useState(false);

  const activeDeniedEmail = localDeniedEmail ?? deniedEmail ?? null;

  const handleGoogleSignIn = async () => {
    setIsSigningIn(true);
    setErrorMessage(null);
    setLocalDeniedEmail(null);
    onClearDeniedEmail?.();

    try {
      await signInWithGoogle();
      onAuthorizedSignIn?.();
    } catch (err: any) {
      if (isBetaNotInvitedError(err)) {
        setLocalDeniedEmail(err.attemptedEmail || 'this account');
      } else if (err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request') {
        // User closed popup — stay quiet
      } else {
        setErrorMessage(err?.message || 'Sign-in could not be completed. Please try again.');
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  return (
    <div className="min-h-[100dvh] w-full bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-4 sm:p-6 relative overflow-y-auto antialiased selection:bg-orange-500 selection:text-white">
      {/* Subtle Tactical Radar Grid Background */}
      <div
        className="pointer-events-none fixed inset-0 opacity-20"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 25%, rgba(249,115,22,0.18), transparent 55%), linear-gradient(rgba(148,163,184,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.08) 1px, transparent 1px)',
          backgroundSize: '100% 100%, 36px 36px, 36px 36px',
        }}
      />

      <div className="relative z-10 w-full max-w-md bg-slate-900/95 border border-slate-700/80 rounded-2xl shadow-[0_24px_60px_rgba(0,0,0,0.75)] overflow-hidden">
        {/* Top Closed Beta Accent Bar */}
        <div className="bg-slate-950/90 border-b border-slate-800 px-5 py-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-orange-400" />
            <span className="font-mono text-[10px] font-black tracking-widest uppercase text-orange-400">
              Closed Beta · Invite Only
            </span>
          </div>
          <span className="font-mono text-[10px] text-slate-400 uppercase tracking-wider">
            River Telemetry
          </span>
        </div>

        <div className="p-6 sm:p-7 space-y-6">
          {/* Brand Emblem */}
          <div className="flex flex-col items-center text-center space-y-3">
            <div className="p-1.5 rounded-full bg-[#F97316] shadow-[0_0_25px_rgba(249,115,22,0.35)]">
              <LogoGraphic size="lg" />
            </div>
            <div>
              <h1 className="text-3xl font-black tracking-tight text-white flex items-baseline justify-center">
                <span>LEDGE</span>
                <span className="text-[#F97316]">r</span>
              </h1>
              <p className="font-mono text-xs text-slate-400 mt-0.5">
                by <span className="text-[#F97316] font-bold">BIGGUY_littleboat</span>
              </p>
            </div>
            <p className="text-sm text-slate-300 leading-relaxed max-w-sm">
              Offline-first river catch intelligence, tactical GPS heatmaps, live USGS &amp; solunar telemetry, and collectible trophy cards.
            </p>
          </div>

          {/* Non-Invited User Alert */}
          {activeDeniedEmail && (
            <div
              id="closed-beta-denied-alert"
              className="p-4 rounded-xl bg-amber-950/70 border border-amber-500/70 text-amber-100 space-y-2.5 animate-in fade-in"
            >
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h2 className="font-mono text-xs font-black uppercase tracking-wider text-amber-300">
                    Closed Beta — Invite Only
                  </h2>
                  <p className="text-xs text-amber-100/90 leading-relaxed">
                    <span className="font-mono font-bold text-white break-all">
                      {activeDeniedEmail}
                    </span>{' '}
                    is not currently on the invite list. Public sign-ups aren&apos;t open yet, but you can explore the full live demo or request an invite below.
                  </p>
                </div>
              </div>
              <button
                type="button"
                id="btn-request-beta-from-denied"
                onClick={() => setIsRequestModalOpen(true)}
                className="w-full py-2 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2 transition cursor-pointer"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Request Beta Access</span>
              </button>
            </div>
          )}

          {/* General Auth Error */}
          {errorMessage && (
            <div className="p-3 rounded-xl bg-red-950/70 border border-red-500/60 text-red-200 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Primary Actions */}
          <div className="space-y-3">
            {/* Public Read-Only Live Demo CTA */}
            <button
              type="button"
              id="btn-explore-live-demo"
              onClick={onEnterDemo}
              className="w-full py-3.5 px-4 rounded-xl bg-[#F97316] hover:bg-orange-500 active:scale-[0.99] text-white font-black text-sm flex items-center justify-center gap-2.5 shadow-lg shadow-orange-950/50 border border-orange-400/50 transition cursor-pointer"
            >
              <Compass className="w-4 h-4 stroke-[2.5]" />
              <span>Explore Live Demo</span>
            </button>

            <p className="text-[11px] text-center text-slate-400 font-mono">
              No sign-in required · Browse real photo-logged river catches, maps &amp; patterns
            </p>

            <div className="relative py-1">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-800" />
              </div>
              <div className="relative flex justify-center">
                <span className="bg-slate-900 px-3 font-mono text-[10px] uppercase tracking-widest text-slate-500">
                  Invited Beta Testers
                </span>
              </div>
            </div>

            {/* Invited Google Sign-In */}
            <button
              type="button"
              id="btn-beta-google-signin"
              onClick={handleGoogleSignIn}
              disabled={isSigningIn}
              className="w-full py-3 px-4 rounded-xl bg-white hover:bg-slate-100 disabled:opacity-60 text-slate-900 font-extrabold text-sm flex items-center justify-center gap-2.5 shadow-md transition cursor-pointer active:scale-[0.99]"
            >
              {isSigningIn ? (
                <Loader2 className="w-4 h-4 animate-spin text-slate-700" />
              ) : (
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                  />
                </svg>
              )}
              <span>{isSigningIn ? 'Verifying Beta Access...' : 'Sign In with Google'}</span>
            </button>
          </div>

          {/* Feature Highlights Strip */}
          <div className="grid grid-cols-3 gap-2 pt-1 border-t border-slate-800/80">
            <div className="flex flex-col items-center text-center p-2 rounded-lg bg-slate-950/60 border border-slate-800/70">
              <MapPin className="w-4 h-4 text-sky-400 mb-1" />
              <span className="font-mono text-[10px] font-bold text-slate-300">Tactical Map</span>
            </div>
            <div className="flex flex-col items-center text-center p-2 rounded-lg bg-slate-950/60 border border-slate-800/70">
              <LineChart className="w-4 h-4 text-purple-400 mb-1" />
              <span className="font-mono text-[10px] font-bold text-slate-300">Pattern Engine</span>
            </div>
            <div className="flex flex-col items-center text-center p-2 rounded-lg bg-slate-950/60 border border-slate-800/70">
              <Award className="w-4 h-4 text-amber-400 mb-1" />
              <span className="font-mono text-[10px] font-bold text-slate-300">Trophy Cards</span>
            </div>
          </div>

          {/* Request Access Footer */}
          <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-xs">
            <span className="text-slate-400">Want early access?</span>
            <button
              type="button"
              id="btn-request-beta-footer"
              onClick={() => setIsRequestModalOpen(true)}
              className="inline-flex items-center gap-1.5 font-mono font-bold text-orange-400 hover:text-orange-300 transition cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Request Beta Invite</span>
            </button>
          </div>
        </div>
      </div>

      <BetaRequestModal
        isOpen={isRequestModalOpen}
        onClose={() => setIsRequestModalOpen(false)}
        initialEmail={activeDeniedEmail}
        onExploreDemo={onEnterDemo}
      />
    </div>
  );
};
