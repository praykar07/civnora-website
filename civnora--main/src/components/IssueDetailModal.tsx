import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  Clock,
  Flag,
  Flame,
  Lock,
  MapPin,
  MessageSquare,
  Pencil,
  RotateCcw,
  Send,
  ShieldCheck,
  ThumbsUp,
  Trash2,
  X,
} from 'lucide-react';
import {
  ALL_SEVERITIES,
  ALL_STATUSES,
  CivicIssue,
  DepartmentRecord,
  InternalNote,
  IssueComment,
  IssueHistoryEntry,
  IssueSeverity,
  IssueStatus,
  RankingWeights,
  UserProfile,
} from '../types';
import { TranslationDict } from '../i18n/translations';
import { computeSmartScoreBreakdown } from '../lib/ranking';
import {
  addInternalNote,
  addIssueComment,
  citizenVerifyOrReopen,
  deleteIssueComment,
  fetchIssueDetails,
  submitModerationReport,
  updateIssueAsStaff,
  updateIssueComment,
} from '../lib/firestoreService';
import { validateSafeUrl } from '../lib/imageUtils';
import { IssueImageFallback, isHighPriorityRedAlert, severityColorClass, statusColorClass } from './IssueCard';

interface Props {
  issue: CivicIssue | null;
  user: UserProfile | null;
  departments: DepartmentRecord[];
  liked: boolean;
  followed: boolean;
  weights: RankingWeights;
  t: TranslationDict;
  onClose: () => void;
  onRequireAuth: () => void;
  onToggleLike: (issue: CivicIssue) => void;
  onToggleFollow: (issue: CivicIssue) => void;
  onRefresh: () => void;
  onToast: (msg: string) => void;
}

export function IssueDetailModal({
  issue,
  user,
  departments,
  liked,
  followed,
  weights,
  t,
  onClose,
  onRequireAuth,
  onToggleLike,
  onToggleFollow,
  onRefresh,
  onToast,
}: Props) {
  const [comments, setComments] = useState<IssueComment[]>([]);
  const [history, setHistory] = useState<IssueHistoryEntry[]>([]);
  const [notes, setNotes] = useState<InternalNote[]>([]);
  const [commentText, setCommentText] = useState('');
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [confirmDeleteCommentId, setConfirmDeleteCommentId] = useState<string | null>(null);
  const [noteText, setNoteText] = useState('');
  const [reopenText, setReopenText] = useState('');
  const [showReopen, setShowReopen] = useState(false);
  const [showFlag, setShowFlag] = useState(false);
  const [flagReason, setFlagReason] = useState('');
  const [busy, setBusy] = useState(false);

  // Officer triage state
  const [staffStatus, setStaffStatus] = useState<IssueStatus>('Submitted');
  const [staffSeverity, setStaffSeverity] = useState<IssueSeverity>('Medium');
  const [staffDept, setStaffDept] = useState('');
  const [staffOfficer, setStaffOfficer] = useState('');
  const [staffEta, setStaffEta] = useState('');
  const [staffResNote, setStaffResNote] = useState('');
  const [staffRejectReason, setStaffRejectReason] = useState('');
  const [staffRecurring, setStaffRecurring] = useState(false);

  const isStaff = user?.role === 'officer' || user?.role === 'admin';
  const isAdmin = user?.role === 'admin';
  const isReporter = Boolean(user && issue && user.uid === issue.reporterId);

  useEffect(() => {
    if (!issue) return;
    setStaffStatus(issue.status);
    setStaffSeverity(issue.severity);
    setStaffDept(issue.assignedDepartment || '');
    setStaffOfficer(issue.assignedOfficer || '');
    setStaffEta(issue.estimatedResolutionDate || '');
    setStaffResNote(issue.resolutionNote || '');
    setStaffRejectReason(issue.rejectionReason || '');
    setStaffRecurring(Boolean(issue.isRecurring));
    setShowReopen(false);
    setShowFlag(false);
    setEditingCommentId(null);
    setEditDraft('');
    setConfirmDeleteCommentId(null);

    if (issue.isDemo && !user) {
      setComments([
        {
          commentId: 'demo-c1',
          issueId: issue.issueId,
          userId: 'demo-u1',
          authorName: 'Meera Joshi',
          authorRole: 'citizen',
          content: 'Confirmed passing this spot this morning. Needs urgent attention.',
          createdAtMs: issue.createdAtMs + 3600_000,
        },
      ]);
      setHistory([
        {
          historyId: 'demo-h1',
          issueId: issue.issueId,
          previousStatus: 'Submitted',
          newStatus: issue.status,
          updatedBy: 'demo-off',
          updatedByName: issue.assignedOfficer || 'Municipal Triage Desk',
          explanation: issue.resolutionNote || 'Routed to responsible department.',
          timestampMs: issue.updatedAtMs,
        },
      ]);
      setNotes([]);
      return;
    }

    fetchIssueDetails(issue.issueId, Boolean(isStaff)).then((res) => {
      setComments(res.comments);
      setHistory(res.history);
      setNotes(res.notes);
    });
  }, [issue?.issueId, isStaff, user?.uid]);

  if (!issue) return null;

  const breakdown = computeSmartScoreBreakdown(issue, weights);
  const mainImg = issue.imageUrls?.[0] ? validateSafeUrl(issue.imageUrls[0]) : null;
  const isRedAlert = isHighPriorityRedAlert(issue);

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return onRequireAuth();
    if (!commentText.trim()) return;
    setBusy(true);
    try {
      const added = await addIssueComment(issue, user.uid, user.displayName, user.role, commentText);
      setComments((prev) => [...prev, added]);
      setCommentText('');
      onToast('Comment posted.');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to post comment.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCommentEdit = async (commentId: string) => {
    if (!user) return onRequireAuth();
    const target = comments.find((c) => c.commentId === commentId);
    if (!target || target.userId !== user.uid) {
      onToast('You can only edit your own comments.');
      return;
    }
    if (!editDraft.trim()) {
      onToast('Comment cannot be empty.');
      return;
    }
    setBusy(true);
    try {
      const updated = await updateIssueComment(issue.issueId, commentId, editDraft);
      setComments((prev) =>
        prev.map((c) =>
          c.commentId === commentId
            ? { ...c, content: updated.content, updatedAtMs: updated.updatedAtMs }
            : c,
        ),
      );
      setEditingCommentId(null);
      setEditDraft('');
      onToast('Comment updated.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to update comment.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!user) return onRequireAuth();
    const target = comments.find((c) => c.commentId === commentId);
    if (!target) return;
    if (target.userId !== user.uid && !isAdmin) {
      onToast('Only the comment author or an admin can delete this comment.');
      return;
    }
    setBusy(true);
    try {
      await deleteIssueComment(issue, commentId);
      setComments((prev) => prev.filter((c) => c.commentId !== commentId));
      setConfirmDeleteCommentId(null);
      if (editingCommentId === commentId) {
        setEditingCommentId(null);
        setEditDraft('');
      }
      onToast(target.userId === user.uid ? 'Comment deleted.' : 'Comment removed by admin.');
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to delete comment.');
    } finally {
      setBusy(false);
    }
  };

  const handleStaffUpdate = async () => {
    if (!user || !isStaff) return;
    setBusy(true);
    try {
      await updateIssueAsStaff(
        issue,
        user.uid,
        user.displayName,
        {
          status: staffStatus,
          severity: staffSeverity,
          assignedDepartment: staffDept,
          assignedOfficer: staffOfficer,
          estimatedResolutionDate: staffEta,
          resolutionNote: staffResNote,
          rejectionReason: staffRejectReason,
          isRecurring: staffRecurring,
          explanation: staffResNote || staffRejectReason || `Status updated to ${staffStatus}`,
        },
        weights,
      );
      onToast(`Issue updated to ${staffStatus}.`);
      onRefresh();
      const res = await fetchIssueDetails(issue.issueId, true);
      setHistory(res.history);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !isStaff || !noteText.trim()) return;
    setBusy(true);
    try {
      const n = await addInternalNote(issue.issueId, user.uid, user.displayName, noteText);
      setNotes((prev) => [n, ...prev]);
      setNoteText('');
      onToast('Internal note saved.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to add note.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyResolution = async (confirmed: boolean) => {
    if (!user) return onRequireAuth();
    setBusy(true);
    try {
      await citizenVerifyOrReopen(issue, user.uid, user.displayName, confirmed, reopenText);
      onToast(confirmed ? 'Resolution confirmed (+5 civic points).' : 'Complaint reopened for authority review.');
      setShowReopen(false);
      onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleFlagSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return onRequireAuth();
    if (flagReason.trim().length < 4) return;
    setBusy(true);
    try {
      await submitModerationReport(issue.issueId, user.uid, flagReason);
      setShowFlag(false);
      setFlagReason('');
      onToast('Report submitted for moderation review.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to flag issue.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0E2038]/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-4xl max-h-[92vh] bg-white rounded-xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div
          className={`flex items-start justify-between gap-4 px-6 py-4 border-b shrink-0 ${
            isRedAlert ? 'bg-red-50 border-red-200' : 'border-slate-200'
          }`}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-500 flex-wrap">
              <span className="font-mono text-slate-400">{issue.issueId}</span>
              <span aria-hidden="true">·</span>
              <span className={`font-medium ${isRedAlert ? 'text-[#7F1D1D]' : 'text-[#142B4A]'}`}>{t.categories[issue.category]}</span>
              <span aria-hidden="true">·</span>
              <span className={`font-semibold ${statusColorClass(issue.status)}`}>{t.statuses[issue.status]}</span>
              <span aria-hidden="true">·</span>
              <span className={`font-semibold ${severityColorClass(issue.severity)}`}>
                {issue.isEmergency && <Flame className="w-3.5 h-3.5 inline mr-0.5 -mt-0.5" />}
                {t.severities[issue.severity]}
              </span>
              {isRedAlert && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-[#DC2626]">Urgent · High Support</span>
                </>
              )}
            </div>
            <h2 className={`mt-1 font-display text-xl font-bold leading-snug ${isRedAlert ? 'text-[#7F1D1D]' : 'text-[#142B4A]'}`}>
              {issue.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className={`p-2 rounded-lg shrink-0 ${
              isRedAlert
                ? 'text-red-700 hover:text-red-900 hover:bg-red-100'
                : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
            }`}
            aria-label="Close details"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            <div className="md:col-span-7 space-y-4">
              <div className="aspect-[16/10] w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                {mainImg ? (
                  <img src={mainImg} alt={issue.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                ) : (
                  <IssueImageFallback title={issue.title} category={t.categories[issue.category]} />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onToggleLike(issue)}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
                    liked ? 'bg-[#0D9488] text-white' : 'bg-slate-100 text-[#142B4A] hover:bg-slate-200'
                  }`}
                >
                  <ThumbsUp className="w-4 h-4" />
                  <span className="font-mono tabular-nums">{issue.likeCount}</span>
                  <span>{liked ? t.actions.supported : t.actions.support}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleFollow(issue)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium border transition-colors ${
                    followed
                      ? 'border-[#2563EB] text-[#2563EB] bg-blue-50'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Bookmark className={`w-4 h-4 ${followed ? 'fill-current' : ''}`} />
                  {followed ? t.actions.following : t.actions.follow}
                </button>
                <button
                  type="button"
                  onClick={() => setShowFlag((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-500 hover:text-[#DC2626] hover:bg-red-50 transition-colors"
                >
                  <Flag className="w-3.5 h-3.5" />
                  {t.actions.flagSuspicious}
                </button>
              </div>

              {showFlag && (
                <form onSubmit={handleFlagSubmit} className="p-3 rounded-lg bg-red-50 border border-red-200 space-y-2">
                  <input
                    type="text"
                    required
                    minLength={4}
                    value={flagReason}
                    onChange={(e) => setFlagReason(e.target.value)}
                    placeholder="Reason for flagging (spam, duplicate, abusive content)..."
                    className="w-full px-3 py-1.5 text-xs bg-white border border-red-200 rounded-md focus:outline-none focus:ring-2 focus:ring-red-400"
                  />
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => setShowFlag(false)} className="text-xs text-slate-600 px-2 py-1">Cancel</button>
                    <button type="submit" disabled={busy} className="text-xs bg-[#DC2626] text-white px-3 py-1 rounded-md font-medium">Submit Flag</button>
                  </div>
                </form>
              )}

              <div className="space-y-2">
                <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">{issue.description}</p>
                {issue.notes && (
                  <p className="text-xs text-slate-500">Additional notes: {issue.notes}</p>
                )}
                <div className="flex items-center gap-1.5 text-xs text-slate-500 pt-1">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span>{issue.address}, {issue.city}{issue.state ? `, ${issue.state}` : ''}{issue.pinCode ? ` — ${issue.pinCode}` : ''}</span>
                  <span className="font-mono text-[11px] text-slate-400 ml-1">({issue.latitude.toFixed(4)}, {issue.longitude.toFixed(4)})</span>
                </div>
              </div>

              {/* Resolution Verification for Original Reporter */}
              {issue.status === 'Resolved' && (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-3">
                  <div className="flex items-center gap-2 font-semibold text-emerald-900 text-sm">
                    <CheckCircle2 className="w-4 h-4 text-[#16A34A]" />
                    Resolution Update
                  </div>
                  {issue.resolutionNote && <p className="text-xs text-emerald-800">{issue.resolutionNote}</p>}
                  {isReporter && (
                    <div className="space-y-2 pt-1">
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleVerifyResolution(true)}
                          className="px-3.5 py-1.5 rounded-lg bg-[#16A34A] text-white text-xs font-semibold hover:bg-emerald-700"
                        >
                          {t.actions.confirmResolved}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowReopen((v) => !v)}
                          className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg border border-amber-400 bg-white text-amber-800 text-xs font-semibold hover:bg-amber-50"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          {t.actions.reopenIssue}
                        </button>
                      </div>
                      {showReopen && (
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={reopenText}
                            onChange={(e) => setReopenText(e.target.value)}
                            placeholder="Explain why the issue is not resolved..."
                            className="flex-1 px-3 py-1.5 text-xs bg-white border border-amber-300 rounded-md"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleVerifyResolution(false)}
                            className="px-3 py-1.5 bg-[#D97706] text-white rounded-md text-xs font-semibold"
                          >
                            Reopen
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right column: Smart score breakdown & AI notes */}
            <div className="md:col-span-5 space-y-4">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#142B4A]">{t.ranking.smartScore}</span>
                  <span className="font-mono text-2xl font-bold text-[#142B4A] tabular-nums">{breakdown.total.toFixed(1)}</span>
                </div>
                <p className="text-xs text-slate-600">{breakdown.explanation}</p>
                <div className="space-y-1.5 text-xs pt-1">
                  {[
                    { label: 'Community Support', val: breakdown.supportScore, color: 'bg-[#0D9488]' },
                    { label: 'Severity & Safety', val: breakdown.severityScore, color: 'bg-[#DC2626]' },
                    { label: 'Recency', val: breakdown.recencyScore, color: 'bg-[#2563EB]' },
                    { label: 'Verified Impact', val: breakdown.impactScore, color: 'bg-[#142B4A]' },
                  ].map((row) => (
                    <div key={row.label} className="space-y-1">
                      <div className="flex justify-between text-[11px] text-slate-600">
                        <span>{row.label}</span>
                        <span className="font-mono tabular-nums">{row.val}/100</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                        <div className={`h-full ${row.color}`} style={{ width: `${row.val}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {(issue.aiSummary || issue.aiSeverityReason) && (
                <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-1.5 text-xs">
                  <div className="font-semibold text-[#142B4A]">AI Triage Summary</div>
                  {issue.aiSummary && <p className="text-slate-600">{issue.aiSummary}</p>}
                  {issue.aiSeverityReason && <p className="text-slate-500">{issue.aiSeverityReason}</p>}
                </div>
              )}

              <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-2 text-xs text-slate-600">
                <div className="flex justify-between"><span>Reported by</span><strong className="text-[#142B4A]">{issue.reporterName}</strong></div>
                <div className="flex justify-between"><span>Department</span><strong className="text-[#142B4A]">{departments.find((d) => d.departmentId === issue.assignedDepartment)?.name || 'Unassigned'}</strong></div>
                {issue.assignedOfficer && <div className="flex justify-between"><span>Assigned officer</span><strong className="text-[#142B4A]">{issue.assignedOfficer}</strong></div>}
                {issue.estimatedResolutionDate && <div className="flex justify-between"><span>Target ETA</span><strong className="text-[#142B4A]">{issue.estimatedResolutionDate}</strong></div>}
              </div>

              {/* Officer / Admin Triage Panel */}
              {isStaff && (
                <div className="p-4 rounded-xl bg-[#142B4A]/[0.03] border border-[#142B4A]/15 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#142B4A]">
                    <ShieldCheck className="w-4 h-4 text-[#2563EB]" />
                    Authority Triage Controls
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select value={staffStatus} onChange={(e) => setStaffStatus(e.target.value as IssueStatus)} className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md">
                      {ALL_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                    <select value={staffSeverity} onChange={(e) => setStaffSeverity(e.target.value as IssueSeverity)} className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md">
                      {ALL_SEVERITIES.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                  <select value={staffDept} onChange={(e) => setStaffDept(e.target.value)} className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md">
                    <option value="">Select department...</option>
                    {departments.map((d) => <option key={d.departmentId} value={d.departmentId}>{d.name}</option>)}
                  </select>
                  <div className="grid grid-cols-2 gap-2">
                    <input value={staffOfficer} onChange={(e) => setStaffOfficer(e.target.value)} placeholder="Officer name" className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md" />
                    <input value={staffEta} onChange={(e) => setStaffEta(e.target.value)} placeholder="Target ETA" className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md" />
                  </div>
                  <textarea value={staffResNote} onChange={(e) => setStaffResNote(e.target.value)} rows={2} placeholder="Public update or resolution evidence note..." className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md" />
                  {staffStatus === 'Rejected' && (
                    <input value={staffRejectReason} onChange={(e) => setStaffRejectReason(e.target.value)} placeholder="Rejection reason (required)" className="w-full px-2.5 py-1.5 text-xs bg-white border border-red-300 rounded-md" />
                  )}
                  <label className="flex items-center gap-2 text-xs text-slate-700">
                    <input type="checkbox" checked={staffRecurring} onChange={(e) => setStaffRecurring(e.target.checked)} />
                    Flag as recurring infrastructure defect
                  </label>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleStaffUpdate}
                    className="w-full py-2 rounded-lg bg-[#142B4A] hover:bg-[#0E2038] text-white text-xs font-semibold transition-colors"
                  >
                    {t.actions.save}
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Official Status Timeline */}
          <div className="border-t border-slate-200 pt-5 space-y-3">
            <h3 className="font-display text-sm font-bold text-[#142B4A] flex items-center gap-2">
              <Clock className="w-4 h-4 text-[#2563EB]" />
              {t.sections.timelineHeading}
            </h3>
            {history.length === 0 ? (
              <p className="text-xs text-slate-500">Issue logged as {issue.status}.</p>
            ) : (
              <ol className="space-y-2">
                {history.map((h) => (
                  <li key={h.historyId} className="flex items-start justify-between gap-4 py-2 border-b border-slate-100 last:border-0 text-xs">
                    <div>
                      <span className="font-semibold text-[#142B4A]">{h.previousStatus ? `${h.previousStatus} → ` : ''}{h.newStatus}</span>
                      {h.explanation && <p className="text-slate-600 mt-0.5">{h.explanation}</p>}
                      {h.updatedByName && <span className="text-slate-400">By {h.updatedByName}</span>}
                    </div>
                    <span className="text-slate-400 whitespace-nowrap font-mono tabular-nums">{new Date(h.timestampMs).toLocaleDateString()}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>

          {/* Authority-Only Internal Notes */}
          {isStaff && (
            <div className="border-t border-slate-200 pt-5 space-y-3">
              <h3 className="font-display text-sm font-bold text-[#142B4A] flex items-center gap-2">
                <Lock className="w-4 h-4 text-[#D97706]" />
                {t.sections.internalNotesHeading}
              </h3>
              <form onSubmit={handleAddNote} className="flex gap-2">
                <input
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  placeholder="Add confidential officer investigation note..."
                  className="flex-1 px-3 py-2 text-xs border border-amber-300 bg-amber-50/40 rounded-lg focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
                <button type="submit" disabled={busy} className="px-3 py-2 bg-[#142B4A] text-white rounded-lg text-xs font-semibold">
                  Save Note
                </button>
              </form>
              {notes.length > 0 && (
                <div className="space-y-2">
                  {notes.map((n) => (
                    <div key={n.noteId} className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs">
                      <div className="flex justify-between font-semibold text-amber-900">
                        <span>{n.authorName}</span>
                        <span className="font-mono text-[11px] font-normal">{new Date(n.createdAtMs).toLocaleString()}</span>
                      </div>
                      <p className="mt-1 text-amber-950">{n.content}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Public Comments */}
          <div className="border-t border-slate-200 pt-5 space-y-3">
            <h3 className="font-display text-sm font-bold text-[#142B4A] flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#0D9488]" />
              {t.sections.commentsHeading} ({comments.length})
            </h3>
            <form onSubmit={handlePostComment} className="flex gap-2">
              <input
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder={user ? 'Add a helpful update or observation...' : 'Sign in to post a comment...'}
                className="flex-1 px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                {t.actions.comment}
              </button>
            </form>
            <div className="space-y-2.5">
              {comments.map((c) => {
                const canEdit = Boolean(user && user.uid === c.userId);
                const canDelete = Boolean(user && (user.uid === c.userId || isAdmin));
                const isEditing = editingCommentId === c.commentId;
                const isConfirmingDelete = confirmDeleteCommentId === c.commentId;
                return (
                  <div key={c.commentId} className="py-2.5 border-b border-slate-100 last:border-0 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-[#142B4A]">
                        {c.authorName}
                        {c.authorRole !== 'citizen' && (
                          <span className="ml-1.5 text-[#2563EB] font-medium">({c.authorRole})</span>
                        )}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono tabular-nums">
                          {new Date(c.createdAtMs).toLocaleDateString()}
                          {c.updatedAtMs ? <span className="ml-1 text-[10px] italic font-sans text-slate-400">(edited)</span> : null}
                        </span>
                        {canEdit && !isEditing && !isConfirmingDelete && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCommentId(c.commentId);
                              setEditDraft(c.content);
                              setConfirmDeleteCommentId(null);
                            }}
                            aria-label="Edit comment"
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-[#2563EB]"
                          >
                            <Pencil className="w-3 h-3" />
                            Edit
                          </button>
                        )}
                        {canDelete && !isConfirmingDelete && (
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmDeleteCommentId(c.commentId);
                              if (isEditing) {
                                setEditingCommentId(null);
                                setEditDraft('');
                              }
                            }}
                            aria-label="Delete comment"
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-[#DC2626]"
                          >
                            <Trash2 className="w-3 h-3" />
                            Delete
                          </button>
                        )}
                        {isConfirmingDelete && (
                          <span className="inline-flex items-center gap-1.5">
                            <span className="text-[11px] text-[#DC2626] font-medium">Delete?</span>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDeleteComment(c.commentId)}
                              className="px-2 py-0.5 rounded bg-[#DC2626] hover:bg-red-700 text-white text-[11px] font-semibold disabled:opacity-60"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => setConfirmDeleteCommentId(null)}
                              className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-medium"
                            >
                              Cancel
                            </button>
                          </span>
                        )}
                      </div>
                    </div>
                    {isEditing ? (
                      <div className="mt-2 space-y-2">
                        <textarea
                          rows={2}
                          maxLength={1000}
                          value={editDraft}
                          onChange={(e) => setEditDraft(e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busy || !editDraft.trim()}
                            onClick={() => handleSaveCommentEdit(c.commentId)}
                            className="px-3 py-1 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold disabled:opacity-60"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setEditingCommentId(null);
                              setEditDraft('');
                            }}
                            className="px-3 py-1 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-medium"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-1 text-slate-700 whitespace-pre-wrap">{c.content}</p>
                    )}
                  </div>
                );
              })}
              {comments.length === 0 && (
                <p className="text-xs text-slate-500">No comments yet. Share a helpful update if you passed this location.</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
