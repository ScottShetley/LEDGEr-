import React, { useState, useEffect } from 'react';
import {
  X,
  Fish,
  Mail,
  Send,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Smartphone,
  Anchor,
  Compass,
  Globe,
  UserCheck,
} from 'lucide-react';
import {
  BetaFishingFrequency,
  BetaFishingStyle,
  BetaPhoneType,
  BetaRequestInput,
  buildBetaRequestSummaryMailto,
  isValidEmailAddress,
  normalizeEmail,
} from '../config/betaConfig';
import { submitBetaAccessRequest } from '../services/firebase';

interface BetaRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialEmail?: string | null;
  onExploreDemo?: () => void;
}

const FISHING_STYLES: { value: BetaFishingStyle; label: string }[] = [
  { value: 'boat', label: 'Boat' },
  { value: 'bank', label: 'Bank' },
  { value: 'kayak', label: 'Kayak' },
  { value: 'mix', label: 'Mix' },
];

const PHONE_TYPES: { value: BetaPhoneType; label: string }[] = [
  { value: 'iphone', label: 'iPhone (Safari)' },
  { value: 'android', label: 'Android (Chrome)' },
];

const FREQUENCY_OPTIONS: { value: BetaFishingFrequency; label: string }[] = [
  { value: 'occasional', label: 'Occasional' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'frequent', label: 'Multiple / Wk' },
  { value: 'guide_tournament', label: 'Guide / Tourney' },
];

const CATFISH_SPECIES = ['Blue Catfish', 'Flathead', 'Channel Catfish'];

export const BetaRequestModal: React.FC<BetaRequestModalProps> = ({
  isOpen,
  onClose,
  initialEmail,
  onExploreDemo,
}) => {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [homeWaters, setHomeWaters] = useState('');
  const [fishingStyle, setFishingStyle] = useState<BetaFishingStyle>('boat');
  const [phoneType, setPhoneType] = useState<BetaPhoneType>('iphone');
  const [fishingFrequency, setFishingFrequency] = useState<BetaFishingFrequency | ''>('weekly');
  const [fishingSocial, setFishingSocial] = useState('');
  const [noFishingSocial, setNoFishingSocial] = useState(false);
  const [referralSource, setReferralSource] = useState('');
  const [targetSpecies, setTargetSpecies] = useState<string[]>(['Blue Catfish', 'Flathead']);
  const [futureSpecies, setFutureSpecies] = useState('');
  const [notes, setNotes] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedResult, setSubmittedResult] = useState<{
    emailSent: boolean;
    input: BetaRequestInput;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (initialEmail && initialEmail !== 'this account') {
      setEmail(normalizeEmail(initialEmail));
    }
    // Auto-detect phone platform hint on mobile
    if (typeof navigator !== 'undefined') {
      const ua = navigator.userAgent || '';
      if (/android/i.test(ua)) {
        setPhoneType('android');
      } else if (/iphone|ipad|ipod/i.test(ua)) {
        setPhoneType('iphone');
      }
    }
  }, [isOpen, initialEmail]);

  if (!isOpen) return null;

  const toggleSpecies = (sp: string) => {
    setTargetSpecies((prev) =>
      prev.includes(sp) ? prev.filter((item) => item !== sp) : [...prev, sp]
    );
  };

  const handleClose = () => {
    setErrorMsg(null);
    if (submittedResult) {
      setSubmittedResult(null);
    }
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanEmail = normalizeEmail(email);
    if (!isValidEmailAddress(cleanEmail)) {
      setErrorMsg('Please enter a valid Google email address.');
      return;
    }
    if (!name.trim()) {
      setErrorMsg('Please enter your name or angler handle.');
      return;
    }
    if (homeWaters.trim().length < 2) {
      setErrorMsg('Please enter your home waters (river, lake, or region).');
      return;
    }
    if (!noFishingSocial && fishingSocial.trim().length < 2) {
      setErrorMsg(
        'Please share your fishing social media link or @handle, or check "I don\'t have a fishing social page".'
      );
      return;
    }
    if (noFishingSocial && referralSource.trim().length < 2) {
      setErrorMsg('Please let us know how you heard about LEDGEr or who referred you.');
      return;
    }

    const input: BetaRequestInput = {
      email: cleanEmail,
      name: name.trim(),
      homeWaters: homeWaters.trim(),
      fishingStyle,
      phoneType,
      fishingFrequency: fishingFrequency || undefined,
      noFishingSocial,
      fishingSocial: noFishingSocial ? '' : fishingSocial.trim(),
      referralSource: noFishingSocial ? referralSource.trim() : '',
      targetSpecies,
      futureSpecies: futureSpecies.trim(),
      notes: notes.trim(),
    };

    setIsSubmitting(true);
    try {
      const res = await submitBetaAccessRequest(input);
      setSubmittedResult({ emailSent: res.emailSent, input });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not submit your request. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[5500] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      onClick={handleClose}
    >
      <div
        id="beta-request-modal"
        className="w-full max-w-lg max-h-[92dvh] flex flex-col bg-slate-900 border-2 border-orange-500/60 rounded-2xl shadow-[0_24px_70px_rgba(0,0,0,0.85)] overflow-hidden text-slate-100 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-slate-950 border-b border-slate-800 px-5 py-3.5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-orange-500/20 border border-orange-500/40 flex items-center justify-center">
              <UserCheck className="w-4 h-4 text-orange-400" />
            </div>
            <div>
              <div className="font-mono text-[10px] font-black uppercase tracking-widest text-orange-400">
                LEDGEr Closed Beta · Invite Only
              </div>
              <h2 className="text-sm sm:text-base font-black text-white leading-tight">
                Request Beta Tester Access
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close request modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {submittedResult ? (
            <div className="space-y-4 py-2 text-center">
              <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center">
                <CheckCircle2 className="w-8 h-8 text-emerald-400" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-lg font-black text-white">Request Received!</h3>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Your request for{' '}
                  <span className="font-mono font-bold text-orange-300 break-all">
                    {submittedResult.input.email}
                  </span>{' '}
                  is now in David&apos;s Beta Admin Queue.
                  {submittedResult.emailSent
                    ? ' An email alert has also been sent to David.'
                    : ' Once David reviews your request and approves your Google email, you can sign straight in.'}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-left text-xs space-y-1.5 font-mono">
                <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">
                  Submitted Summary
                </div>
                <div className="text-slate-200">
                  <span className="text-slate-400">Angler:</span> {submittedResult.input.name}
                </div>
                <div className="text-slate-200">
                  <span className="text-slate-400">Home Waters:</span>{' '}
                  {submittedResult.input.homeWaters}
                </div>
                <div className="text-slate-200">
                  <span className="text-slate-400">
                    {submittedResult.input.noFishingSocial ? 'Referral:' : 'Fishing Social:'}
                  </span>{' '}
                  {submittedResult.input.noFishingSocial
                    ? submittedResult.input.referralSource
                    : submittedResult.input.fishingSocial}
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                {!submittedResult.emailSent && (
                  <a
                    href={buildBetaRequestSummaryMailto(submittedResult.input)}
                    className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-orange-500/40 text-orange-200 font-bold text-xs flex items-center justify-center gap-2 transition"
                  >
                    <Mail className="w-4 h-4 text-orange-400" />
                    <span>Also Send Quick Email Copy to David</span>
                  </a>
                )}

                {onExploreDemo && (
                  <button
                    type="button"
                    onClick={() => {
                      handleClose();
                      onExploreDemo();
                    }}
                    className="w-full py-3 px-4 rounded-xl bg-[#F97316] hover:bg-orange-500 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg transition cursor-pointer"
                  >
                    <Compass className="w-4 h-4" />
                    <span>Explore Live Read-Only Demo</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleClose}
                  className="w-full py-2.5 px-4 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-300 font-mono text-xs font-bold transition cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Catfish-First Beta Focus Notice */}
              <div className="p-3.5 rounded-xl bg-orange-950/50 border border-orange-500/45 flex items-start gap-2.5">
                <Fish className="w-5 h-5 text-orange-400 shrink-0 mt-0.5" />
                <div className="text-xs text-orange-100/95 leading-relaxed">
                  <span className="font-bold text-orange-300 uppercase font-mono tracking-wide block text-[11px] mb-0.5">
                    Catfish-First Closed Beta
                  </span>
                  LEDGEr is currently centered around <strong className="text-white">catfishing</strong>{' '}
                  (Blue, Flathead, and Channel). Other freshwater game fish will be added in future updates.
                </div>
              </div>

              {errorMsg && (
                <div className="p-3 rounded-xl bg-red-950/75 border border-red-500/60 text-red-200 text-xs flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* 1. Google Email */}
              <div className="space-y-1">
                <label
                  htmlFor="beta-req-email"
                  className="block font-mono text-[11px] font-bold uppercase tracking-wider text-slate-300"
                >
                  Google Email <span className="text-orange-400">*</span>
                </label>
                <input
                  id="beta-req-email"
                  type="email"
                  required
                  maxLength={120}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="your.email@gmail.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-orange-500 focus:outline-none text-sm text-white font-mono placeholder:text-slate-500"
                />
                <p className="text-[11px] text-slate-400">
                  Must be the exact Google account you&apos;ll use to sign in once approved.
                </p>
              </div>

              {/* 2. Name / Handle & Home Waters */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="beta-req-name"
                    className="block font-mono text-[11px] font-bold uppercase tracking-wider text-slate-300"
                  >
                    Name / Handle <span className="text-orange-400">*</span>
                  </label>
                  <input
                    id="beta-req-name"
                    type="text"
                    required
                    maxLength={100}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Mike / RiverCatsGA"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-orange-500 focus:outline-none text-sm text-white placeholder:text-slate-500"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="beta-req-waters"
                    className="block font-mono text-[11px] font-bold uppercase tracking-wider text-slate-300"
                  >
                    Home Waters <span className="text-orange-400">*</span>
                  </label>
                  <input
                    id="beta-req-waters"
                    type="text"
                    required
                    maxLength={150}
                    value={homeWaters}
                    onChange={(e) => setHomeWaters(e.target.value)}
                    placeholder="e.g. Chattahoochee / TN River"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-700 focus:border-orange-500 focus:outline-none text-sm text-white placeholder:text-slate-500"
                  />
                </div>
              </div>

              {/* 3. Fishing Social Media (Primary Vetting Field) */}
              <div className="p-3.5 rounded-xl bg-slate-950/90 border border-slate-700/80 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor={noFishingSocial ? 'beta-req-referral' : 'beta-req-social'}
                    className="font-mono text-[11px] font-bold uppercase tracking-wider text-sky-300 flex items-center gap-1.5"
                  >
                    <Globe className="w-3.5 h-3.5 text-sky-400" />
                    <span>
                      {noFishingSocial
                        ? 'How You Heard / Who Referred You'
                        : 'Fishing Social Media (Link or @Handle)'}
                    </span>
                    <span className="text-orange-400">*</span>
                  </label>
                </div>

                {!noFishingSocial ? (
                  <>
                    <input
                      id="beta-req-social"
                      type="text"
                      required
                      maxLength={300}
                      value={fishingSocial}
                      onChange={(e) => setFishingSocial(e.target.value)}
                      placeholder="https://youtube.com/@YourChannel or instagram.com/..."
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 focus:border-sky-500 focus:outline-none text-sm text-white placeholder:text-slate-500"
                    />
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Public <strong className="text-slate-200">fishing pages/channels only</strong>{' '}
                      (YouTube, Instagram, TikTok, Facebook) — no personal social media needed.
                      Helps verify active anglers for the closed beta.
                    </p>
                  </>
                ) : (
                  <input
                    id="beta-req-referral"
                    type="text"
                    required
                    maxLength={300}
                    value={referralSource}
                    onChange={(e) => setReferralSource(e.target.value)}
                    placeholder="e.g. Referred by a river buddy, saw BIGGUY_littleboat, etc."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 focus:border-sky-500 focus:outline-none text-sm text-white placeholder:text-slate-500"
                  />
                )}

                <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none pt-0.5">
                  <input
                    type="checkbox"
                    checked={noFishingSocial}
                    onChange={(e) => setNoFishingSocial(e.target.checked)}
                    className="rounded border-slate-600 bg-slate-900 text-orange-500 focus:ring-orange-500 cursor-pointer"
                  />
                  <span>I don&apos;t have a fishing social media page</span>
                </label>
              </div>

              {/* 4. Quick-Tap Fishing Style & Phone Type */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                    <Anchor className="w-3.5 h-3.5 text-orange-400" />
                    <span>How You Mostly Fish</span>
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {FISHING_STYLES.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setFishingStyle(opt.value)}
                        className={`py-2 px-2.5 rounded-lg font-mono text-xs font-bold border transition cursor-pointer ${
                          fishingStyle === opt.value
                            ? 'bg-orange-500/20 border-orange-400 text-orange-200'
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                    <Smartphone className="w-3.5 h-3.5 text-sky-400" />
                    <span>Phone Type</span>
                  </span>
                  <div className="grid grid-cols-1 gap-1.5">
                    {PHONE_TYPES.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setPhoneType(opt.value)}
                        className={`py-2 px-3 rounded-lg font-mono text-xs font-bold border transition cursor-pointer ${
                          phoneType === opt.value
                            ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* 5. Optional Fishing Frequency */}
              <div className="space-y-1.5">
                <span className="block font-mono text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  How Often Do You Fish? <span className="text-slate-500 font-normal">(Optional)</span>
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {FREQUENCY_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        setFishingFrequency((prev) => (prev === opt.value ? '' : opt.value))
                      }
                      className={`py-1.5 px-2 rounded-lg font-mono text-[11px] font-bold border transition cursor-pointer ${
                        fishingFrequency === opt.value
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-600 hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 6. Target Catfish & Future Species Wishlist */}
              <div className="space-y-2">
                <span className="block font-mono text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Target Catfish &amp; Future Species{' '}
                  <span className="text-slate-500 font-normal">(Optional)</span>
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {CATFISH_SPECIES.map((sp) => {
                    const active = targetSpecies.includes(sp);
                    return (
                      <button
                        key={sp}
                        type="button"
                        onClick={() => toggleSpecies(sp)}
                        className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold border transition cursor-pointer ${
                          active
                            ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                            : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-600'
                        }`}
                      >
                        {active ? '✓ ' : '+ '}
                        {sp}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  maxLength={200}
                  value={futureSpecies}
                  onChange={(e) => setFutureSpecies(e.target.value)}
                  placeholder="Other game fish you'd want added later? (e.g. Striper, Bass, Crappie)"
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-orange-500 focus:outline-none text-xs text-white placeholder:text-slate-500"
                />
              </div>

              {/* 7. Optional Notes */}
              <div className="space-y-1">
                <label
                  htmlFor="beta-req-notes"
                  className="block font-mono text-[11px] font-bold uppercase tracking-wider text-slate-300"
                >
                  Notes / Anything Else{' '}
                  <span className="text-slate-500 font-normal">(Optional)</span>
                </label>
                <textarea
                  id="beta-req-notes"
                  rows={2}
                  maxLength={1000}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. I fish river stretches with zero cell reception, run a center console, etc."
                  className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 focus:border-orange-500 focus:outline-none text-xs text-white placeholder:text-slate-500 resize-none"
                />
              </div>

              {/* Submit CTA */}
              <div className="pt-1 flex items-center gap-2.5">
                <button
                  type="submit"
                  id="btn-submit-beta-request"
                  disabled={isSubmitting}
                  className="flex-1 py-3 px-4 rounded-xl bg-[#F97316] hover:bg-orange-500 disabled:opacity-60 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg transition cursor-pointer active:scale-[0.99]"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Submitting Request...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Submit Beta Request</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
