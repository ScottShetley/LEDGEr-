import React, { useState, useEffect } from 'react';
import {
  Users,
  UserPlus,
  UserCheck,
  UserX,
  Mail,
  Copy,
  Check,
  ExternalLink,
  Shield,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Trash2,
  MapPin,
  Smartphone,
  Anchor,
  Fish,
  Globe,
} from 'lucide-react';
import {
  ADMIN_EMAIL,
  BetaInviteRecord,
  BetaRequestRecord,
  buildBetaApprovalCopyText,
  buildBetaApprovalMailto,
  getSafeExternalUrl,
  isValidEmailAddress,
  normalizeEmail,
} from '../config/betaConfig';
import {
  approveBetaInvite,
  deleteBetaRequest,
  dismissBetaRequest,
  revokeBetaInvite,
  subscribeToBetaInvites,
  subscribeToBetaRequests,
} from '../services/firebase';

interface AdminBetaManagerProps {
  adminEmail?: string | null;
}

function formatRelativeTime(iso?: string): string {
  if (!iso) return 'Just now';
  const ts = Date.parse(iso);
  if (isNaN(ts)) return iso;
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 14) return `${diffDays}d ago`;
  return new Date(ts).toLocaleDateString();
}

const STYLE_LABELS: Record<string, string> = {
  boat: 'Boat',
  bank: 'Bank',
  kayak: 'Kayak',
  mix: 'Boat + Bank',
};

const FREQ_LABELS: Record<string, string> = {
  occasional: 'Occasional',
  weekly: 'Weekly',
  frequent: 'Multiple/Wk',
  guide_tournament: 'Guide / Tourney',
};

export const AdminBetaManager: React.FC<AdminBetaManagerProps> = ({ adminEmail }) => {
  const [activeTab, setActiveTab] = useState<'pending' | 'approved' | 'history'>('pending');
  const [requests, setRequests] = useState<BetaRequestRecord[]>([]);
  const [invites, setInvites] = useState<BetaInviteRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);

  // Manual quick-add tester form state
  const [manualEmail, setManualEmail] = useState('');
  const [manualName, setManualName] = useState('');
  const [manualNotes, setManualNotes] = useState('');
  const [isAddingManual, setIsAddingManual] = useState(false);

  // Per-row action states
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmRevokeEmail, setConfirmRevokeEmail] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [recentlyApproved, setRecentlyApproved] = useState<{
    email: string;
    name?: string;
  } | null>(null);

  useEffect(() => {
    setIsLoading(true);
    let requestsLoaded = false;
    let invitesLoaded = false;

    const markLoaded = () => {
      if (requestsLoaded && invitesLoaded) {
        setIsLoading(false);
      }
    };

    const unsubReqs = subscribeToBetaRequests(
      (list) => {
        setRequests(list);
        requestsLoaded = true;
        markLoaded();
      },
      (err) => {
        setErrorMsg(err.message || 'Could not load pending beta requests.');
        requestsLoaded = true;
        markLoaded();
      }
    );

    const unsubInvites = subscribeToBetaInvites(
      (list) => {
        setInvites(list);
        invitesLoaded = true;
        markLoaded();
      },
      (err) => {
        setErrorMsg(err.message || 'Could not load approved beta testers.');
        invitesLoaded = true;
        markLoaded();
      }
    );

    const fallbackTimer = setTimeout(() => setIsLoading(false), 3000);

    return () => {
      clearTimeout(fallbackTimer);
      unsubReqs();
      unsubInvites();
    };
  }, [adminEmail]);

  const pendingRequests = requests.filter((r) => r.status === 'pending');
  const reviewedRequests = requests.filter((r) => r.status !== 'pending');
  const approvedEmailSet = new Set(invites.map((i) => normalizeEmail(i.email)));

  const flashToast = (msg: string) => {
    setStatusToast(msg);
    setTimeout(() => setStatusToast((cur) => (cur === msg ? null : cur)), 4500);
  };

  const handleCopyText = (key: string, text: string) => {
    navigator.clipboard.writeText(text).catch(() => {});
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 2500);
  };

  const handleApproveRequest = async (req: BetaRequestRecord) => {
    setBusyId(req.id);
    setErrorMsg(null);
    try {
      await approveBetaInvite({
        email: req.email,
        name: req.name,
        homeWaters: req.homeWaters,
        fishingSocial: req.noFishingSocial
          ? `Referral: ${req.referralSource || ''}`
          : req.fishingSocial,
        notes: req.notes,
        requestId: req.id,
      });
      setRecentlyApproved({ email: req.email, name: req.name });
      flashToast(`Approved ${req.email} — live access granted immediately.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not approve tester.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDismissRequest = async (req: BetaRequestRecord) => {
    setBusyId(req.id);
    setErrorMsg(null);
    try {
      await dismissBetaRequest(req.id);
      flashToast(`Dismissed request from ${req.email}.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not dismiss request.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteRequest = async (req: BetaRequestRecord) => {
    setBusyId(req.id);
    setErrorMsg(null);
    try {
      await deleteBetaRequest(req.id);
      flashToast(`Deleted archived request from ${req.email}.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not delete request.');
    } finally {
      setBusyId(null);
    }
  };

  const handleManualApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const clean = normalizeEmail(manualEmail);
    if (!isValidEmailAddress(clean)) {
      setErrorMsg('Please enter a valid Google email address.');
      return;
    }

    setIsAddingManual(true);
    try {
      await approveBetaInvite({
        email: clean,
        name: manualName.trim() || undefined,
        notes: manualNotes.trim() || undefined,
      });
      setRecentlyApproved({ email: clean, name: manualName.trim() || undefined });
      setManualEmail('');
      setManualName('');
      setManualNotes('');
      flashToast(`Approved ${clean} — live beta access is active now.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not add tester.');
    } finally {
      setIsAddingManual(false);
    }
  };

  const handleRevokeInvite = async (email: string) => {
    setBusyId(email);
    setErrorMsg(null);
    try {
      await revokeBetaInvite(email);
      setConfirmRevokeEmail(null);
      flashToast(`Revoked beta access for ${email}.`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not revoke tester.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div
      id="admin-beta-invite-manager"
      className="p-5 rounded-2xl bg-gradient-to-br from-sky-950/35 via-slate-900 to-slate-950 border-2 border-sky-500/50 space-y-4 font-mono shadow-xl"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3.5">
          <div className="p-3 bg-sky-500/15 text-sky-400 rounded-2xl border border-sky-500/40 shrink-0">
            <Users className="w-7 h-7" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="text-[10px] font-bold uppercase tracking-wider bg-sky-500/20 text-sky-300 border border-sky-500/40 px-2 py-0.5 rounded-full">
                Admin Only · Live Allowlist
              </span>
              {pendingRequests.length > 0 && (
                <span className="text-[10px] font-black uppercase tracking-wider bg-orange-500 text-slate-950 px-2 py-0.5 rounded-full">
                  {pendingRequests.length} Pending
                </span>
              )}
            </div>
            <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
              Closed Beta Invite Manager
            </h2>
            <p className="text-xs text-slate-300 font-sans leading-relaxed mt-0.5">
              Review incoming catfish angler requests, inspect fishing socials, and approve or
              revoke Google accounts instantly with zero redeploys.
            </p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-800 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('pending')}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
            activeTab === 'pending'
              ? 'bg-orange-500 text-slate-950 shadow'
              : 'bg-slate-950 text-slate-300 hover:bg-slate-800 border border-slate-800'
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>Pending Requests</span>
          <span
            className={`px-1.5 py-0.5 rounded text-[10px] font-black ${
              activeTab === 'pending'
                ? 'bg-slate-950/20 text-slate-950'
                : pendingRequests.length > 0
                ? 'bg-orange-500/25 text-orange-300'
                : 'bg-slate-800 text-slate-400'
            }`}
          >
            {pendingRequests.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('approved')}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
            activeTab === 'approved'
              ? 'bg-sky-500 text-slate-950 shadow'
              : 'bg-slate-950 text-slate-300 hover:bg-slate-800 border border-slate-800'
          }`}
        >
          <UserCheck className="w-3.5 h-3.5" />
          <span>Approved Testers</span>
          <span
            className={`px-1.5 py-0.5 rounded text-[10px] font-black ${
              activeTab === 'approved'
                ? 'bg-slate-950/20 text-slate-950'
                : 'bg-slate-800 text-slate-400'
            }`}
          >
            {invites.length + 1}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
            activeTab === 'history'
              ? 'bg-slate-700 text-white shadow'
              : 'bg-slate-950 text-slate-400 hover:bg-slate-800 border border-slate-800'
          }`}
        >
          <span>History</span>
          <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-800 text-slate-400">
            {reviewedRequests.length}
          </span>
        </button>
      </div>

      {/* Feedback Banners */}
      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-950/75 border border-red-500/60 text-red-200 text-xs flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <span className="font-sans">{errorMsg}</span>
        </div>
      )}

      {statusToast && (
        <div className="p-3 rounded-xl bg-emerald-950/80 border border-emerald-500/50 text-emerald-200 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="font-sans">{statusToast}</span>
        </div>
      )}

      {/* Quick Reply Helper right after approving someone */}
      {recentlyApproved && (
        <div className="p-3.5 rounded-xl bg-emerald-950/45 border border-emerald-500/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="text-xs font-sans text-emerald-100">
            <span className="font-bold text-emerald-300">Next step:</span> Let{' '}
            <span className="font-mono font-bold text-white">{recentlyApproved.email}</span> know
            they&apos;re approved!
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <a
              href={buildBetaApprovalMailto(recentlyApproved.email, recentlyApproved.name)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs transition"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Email &quot;You&apos;re In&quot;</span>
            </a>
            <button
              type="button"
              onClick={() =>
                handleCopyText(
                  `recent-${recentlyApproved.email}`,
                  buildBetaApprovalCopyText(recentlyApproved.email, recentlyApproved.name)
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-bold text-xs transition cursor-pointer"
            >
              {copiedKey === `recent-${recentlyApproved.email}` ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>
                {copiedKey === `recent-${recentlyApproved.email}` ? 'Copied!' : 'Copy Invite SMS'}
              </span>
            </button>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin text-sky-400" />
          <span>Loading live beta roster...</span>
        </div>
      ) : (
        <>
          {/* TAB 1: PENDING REQUESTS */}
          {activeTab === 'pending' && (
            <div className="space-y-3">
              {pendingRequests.length === 0 ? (
                <div className="p-6 rounded-xl bg-slate-950/70 border border-slate-800 text-center space-y-1.5">
                  <div className="text-sm font-bold text-slate-200">No Pending Requests</div>
                  <p className="text-xs text-slate-400 font-sans max-w-md mx-auto">
                    When an angler submits the Beta Access Request form, their profile and fishing
                    social link will appear right here for 1-tap approval.
                  </p>
                </div>
              ) : (
                pendingRequests.map((req) => {
                  const safeSocialUrl = !req.noFishingSocial
                    ? getSafeExternalUrl(req.fishingSocial)
                    : null;
                  const alreadyApproved = approvedEmailSet.has(normalizeEmail(req.email));
                  const isBusy = busyId === req.id;

                  return (
                    <div
                      key={req.id}
                      className="p-4 rounded-xl bg-slate-950 border border-slate-700/90 space-y-3"
                    >
                      {/* Top Row: Identity + Timestamp */}
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-black text-white">{req.name}</span>
                            {alreadyApproved && (
                              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                                Already Approved
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-sky-300 break-all mt-0.5">{req.email}</div>
                        </div>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {formatRelativeTime(req.createdAt)}
                        </span>
                      </div>

                      {/* Angler Telemetry Pills */}
                      <div className="flex flex-wrap gap-1.5 text-[11px]">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 border border-slate-700 text-slate-200">
                          <MapPin className="w-3 h-3 text-orange-400" />
                          {req.homeWaters}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 border border-slate-700 text-slate-200">
                          <Anchor className="w-3 h-3 text-sky-400" />
                          {STYLE_LABELS[req.fishingStyle] || req.fishingStyle}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 border border-slate-700 text-slate-200">
                          <Smartphone className="w-3 h-3 text-emerald-400" />
                          {req.phoneType === 'iphone' ? 'iPhone' : 'Android'}
                        </span>
                        {req.fishingFrequency && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-900 border border-slate-700 text-amber-200">
                            {FREQ_LABELS[req.fishingFrequency] || req.fishingFrequency}
                          </span>
                        )}
                      </div>

                      {/* Fishing Social / Vetting Box */}
                      <div className="p-3 rounded-lg bg-slate-900/90 border border-slate-800 space-y-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                          <Globe className="w-3 h-3 text-sky-400" />
                          <span>
                            {req.noFishingSocial
                              ? 'No Fishing Social — Referral / How They Heard'
                              : 'Fishing Social Media'}
                          </span>
                        </div>
                        {req.noFishingSocial ? (
                          <p className="text-xs text-slate-200 font-sans">
                            {req.referralSource || 'Not provided'}
                          </p>
                        ) : safeSocialUrl ? (
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs text-sky-300 break-all font-sans">
                              {req.fishingSocial}
                            </span>
                            <a
                              href={safeSocialUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-200 font-bold text-[11px] transition shrink-0"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>Inspect Page</span>
                            </a>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs text-slate-200 break-all font-sans">
                              {req.fishingSocial || 'Not provided'}
                            </span>
                            {req.fishingSocial && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopyText(`social-${req.id}`, req.fishingSocial || '')
                                }
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-bold cursor-pointer"
                              >
                                {copiedKey === `social-${req.id}` ? (
                                  <Check className="w-3 h-3 text-emerald-400" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                                <span>
                                  {copiedKey === `social-${req.id}` ? 'Copied' : 'Copy Handle'}
                                </span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Target Catfish / Future Species / Notes */}
                      {((req.targetSpecies && req.targetSpecies.length > 0) ||
                        req.futureSpecies ||
                        req.notes) && (
                        <div className="space-y-1.5 text-xs font-sans text-slate-300">
                          {req.targetSpecies && req.targetSpecies.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Fish className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                              <span className="text-slate-400">Targets:</span>
                              <span className="text-slate-200 font-medium">
                                {req.targetSpecies.join(', ')}
                              </span>
                            </div>
                          )}
                          {req.futureSpecies && (
                            <div>
                              <span className="text-slate-400">Future species wish:</span>{' '}
                              <span className="text-slate-200">{req.futureSpecies}</span>
                            </div>
                          )}
                          {req.notes && (
                            <p className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800 text-slate-200 whitespace-pre-wrap">
                              {req.notes}
                            </p>
                          )}
                        </div>
                      )}

                      {/* Approve / Dismiss Actions */}
                      <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-800/80">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleApproveRequest(req)}
                          className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 font-black text-xs transition cursor-pointer active:scale-95"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <UserCheck className="w-3.5 h-3.5" />
                          )}
                          <span>Approve Tester</span>
                        </button>

                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDismissRequest(req)}
                          className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white font-bold text-xs transition cursor-pointer disabled:opacity-60"
                        >
                          <UserX className="w-3.5 h-3.5 text-slate-400" />
                          <span>Dismiss</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* TAB 2: APPROVED TESTERS & MANUAL INVITE */}
          {activeTab === 'approved' && (
            <div className="space-y-4">
              {/* Manual Add Tester Form */}
              <form
                onSubmit={handleManualApprove}
                className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3"
              >
                <div className="text-xs font-bold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                  <UserPlus className="w-4 h-4 text-sky-400" />
                  <span>Quick-Add Tester Manually</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="email"
                    required
                    maxLength={120}
                    value={manualEmail}
                    onChange={(e) => setManualEmail(e.target.value)}
                    placeholder="angler.email@gmail.com *"
                    className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 focus:border-sky-500 focus:outline-none text-xs text-white placeholder:text-slate-500"
                  />
                  <input
                    type="text"
                    maxLength={100}
                    value={manualName}
                    onChange={(e) => setManualName(e.target.value)}
                    placeholder="Name / Handle (optional)"
                    className="px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 focus:border-sky-500 focus:outline-none text-xs text-white placeholder:text-slate-500 font-sans"
                  />
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    maxLength={500}
                    value={manualNotes}
                    onChange={(e) => setManualNotes(e.target.value)}
                    placeholder="Optional note (e.g. River buddy, boat tester)"
                    className="flex-1 px-3 py-2 rounded-lg bg-slate-900 border border-slate-700 focus:border-sky-500 focus:outline-none text-xs text-white placeholder:text-slate-500 font-sans"
                  />
                  <button
                    type="submit"
                    id="btn-manual-approve-tester"
                    disabled={isAddingManual}
                    className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 transition cursor-pointer shrink-0"
                  >
                    {isAddingManual ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <UserPlus className="w-3.5 h-3.5" />
                    )}
                    <span>Approve Email</span>
                  </button>
                </div>
              </form>

              {/* Permanent Admin Pinned Row */}
              <div className="p-3.5 rounded-xl bg-slate-950/90 border border-orange-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Shield className="w-4 h-4 text-orange-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{ADMIN_EMAIL}</div>
                    <div className="text-[10px] text-orange-300 font-sans">
                      Permanent Admin (hardcoded fallback — cannot be locked out)
                    </div>
                  </div>
                </div>
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-orange-500/20 text-orange-300 border border-orange-500/40 self-start sm:self-center">
                  Owner
                </span>
              </div>

              {/* Dynamic Approved Testers List */}
              {invites.length === 0 ? (
                <div className="p-5 rounded-xl bg-slate-950/60 border border-slate-800 text-center text-xs text-slate-400 font-sans">
                  No additional beta testers approved yet. Approve a pending request or add an email
                  above.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {invites.map((inv) => {
                    const safeUrl = getSafeExternalUrl(inv.fishingSocial);
                    const isBusy = busyId === inv.email;
                    const isConfirming = confirmRevokeEmail === inv.email;

                    return (
                      <div
                        key={inv.email}
                        className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex flex-col gap-2.5"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-bold text-white break-all">
                                {inv.email}
                              </span>
                              {inv.name && (
                                <span className="text-[11px] text-slate-300 font-sans">
                                  ({inv.name})
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-400 font-sans">
                              <span>Approved {formatRelativeTime(inv.approvedAt)}</span>
                              {inv.homeWaters && <span>• {inv.homeWaters}</span>}
                              {safeUrl ? (
                                <a
                                  href={safeUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 underline"
                                >
                                  <span>Fishing Social</span>
                                  <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              ) : inv.fishingSocial ? (
                                <span>• {inv.fishingSocial}</span>
                              ) : null}
                            </div>
                            {inv.notes && (
                              <p className="text-[11px] text-slate-400 font-sans pt-0.5">
                                {inv.notes}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <a
                              href={buildBetaApprovalMailto(inv.email, inv.name)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-emerald-300 text-[11px] font-bold transition"
                              title="Open pre-filled approval email"
                            >
                              <Mail className="w-3 h-3" />
                              <span>Email</span>
                            </a>

                            <button
                              type="button"
                              onClick={() =>
                                handleCopyText(
                                  `inv-${inv.email}`,
                                  buildBetaApprovalCopyText(inv.email, inv.name)
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-[11px] font-bold transition cursor-pointer"
                            >
                              {copiedKey === `inv-${inv.email}` ? (
                                <Check className="w-3 h-3 text-emerald-400" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              <span>{copiedKey === `inv-${inv.email}` ? 'Copied' : 'Copy'}</span>
                            </button>

                            {isConfirming ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleRevokeInvite(inv.email)}
                                  className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[11px] font-black transition cursor-pointer disabled:opacity-60"
                                >
                                  {isBusy ? 'Revoking...' : 'Confirm Revoke'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmRevokeEmail(null)}
                                  className="px-2 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-[11px] font-bold cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmRevokeEmail(inv.email)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-950/60 hover:bg-red-900/70 border border-red-500/40 text-red-300 text-[11px] font-bold transition cursor-pointer"
                              >
                                <UserX className="w-3 h-3" />
                                <span>Revoke</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: REVIEWED REQUEST HISTORY */}
          {activeTab === 'history' && (
            <div className="space-y-2.5">
              {reviewedRequests.length === 0 ? (
                <div className="p-5 rounded-xl bg-slate-950/60 border border-slate-800 text-center text-xs text-slate-400 font-sans">
                  No approved or dismissed requests in history yet.
                </div>
              ) : (
                reviewedRequests.map((req) => {
                  const isBusy = busyId === req.id;
                  return (
                    <div
                      key={req.id}
                      className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-bold text-white">{req.name}</span>
                          <span
                            className={`text-[10px] font-black uppercase px-1.5 py-0.5 rounded ${
                              req.status === 'approved'
                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                : 'bg-slate-800 text-slate-400 border border-slate-700'
                            }`}
                          >
                            {req.status}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 break-all">
                          {req.email} · {req.homeWaters} · {formatRelativeTime(req.createdAt)}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {req.status === 'dismissed' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleApproveRequest(req)}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 text-[11px] font-bold transition cursor-pointer"
                          >
                            Approve Now
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleDeleteRequest(req)}
                          title="Delete archived request"
                          className="p-1.5 rounded-lg bg-slate-900 hover:bg-red-950/70 border border-slate-700 hover:border-red-500/40 text-slate-400 hover:text-red-300 transition cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
