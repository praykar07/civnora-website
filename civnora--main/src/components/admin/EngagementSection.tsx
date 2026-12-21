import { useMemo, useState } from 'react';
import {
  BarChart3,
  Flag,
  Megaphone,
  MessageSquareHeart,
  Plus,
  Search,
  Star,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import {
  AnnouncementRecord,
  CivicPoll,
  FeedbackRecord,
  FeedbackStatus,
  ModerationReport,
  UserProfile,
} from '../../types';
import {
  deleteIssueAsAdmin,
  updateFeedbackStatus,
  updateModerationReportStatus,
} from '../../lib/firestoreService';
import {
  createAnnouncement,
  createPoll,
  setPollStatus,
  toggleCitizenSuspended,
  updateAnnouncementStatus,
} from '../../lib/adminService';
import { ConfirmDialog } from './ConfirmDialog';

interface Props {
  actorId: string;
  citizens: UserProfile[];
  reports: ModerationReport[];
  polls: CivicPoll[];
  announcements: AnnouncementRecord[];
  feedbackList: FeedbackRecord[];
  defaultCity: string;
  dark: boolean;
  onReload: () => Promise<void>;
  onRefreshIssues: () => void;
  onToast: (msg: string) => void;
}

const PAGE_SIZE = 10;

export function EngagementSection({
  actorId,
  citizens,
  reports,
  polls,
  announcements,
  feedbackList,
  defaultCity,
  dark,
  onReload,
  onRefreshIssues,
  onToast,
}: Props) {
  const card = dark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-[#142B4A]';
  const input = dark ? 'bg-slate-800 border-slate-700 text-slate-100 placeholder:text-slate-500' : 'bg-white border-slate-300 text-slate-900';
  const muted = dark ? 'text-slate-400' : 'text-slate-500';
  const divider = dark ? 'divide-slate-800' : 'divide-slate-100';

  const [subTab, setSubTab] = useState<'citizens' | 'moderation' | 'polls' | 'announcements' | 'feedback'>('citizens');
  const [busy, setBusy] = useState(false);

  // Citizens search & pagination
  const [citizenSearch, setCitizenSearch] = useState('');
  const [citizenPage, setCitizenPage] = useState(0);
  const [suspendTarget, setSuspendTarget] = useState<UserProfile | null>(null);

  // Poll form
  const [pollTitle, setPollTitle] = useState('');
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollCity, setPollCity] = useState(defaultCity || 'All Cities');
  const [pollOptionsText, setPollOptionsText] = useState('Option A\nOption B\nOption C');
  const [pollClosesAt, setPollClosesAt] = useState('');

  // Announcement form
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annCity, setAnnCity] = useState(defaultCity || 'All Cities');
  const [annTone, setAnnTone] = useState<AnnouncementRecord['tone']>('info');
  const [annDate, setAnnDate] = useState('');
  const [annStatus, setAnnStatus] = useState<AnnouncementRecord['status']>('Scheduled');

  // Feedback drafts
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [statusDrafts, setStatusDrafts] = useState<Record<string, FeedbackStatus>>({});

  // Moderation delete confirm
  const [removeReportTarget, setRemoveReportTarget] = useState<ModerationReport | null>(null);

  const filteredCitizens = useMemo(() => {
    const q = citizenSearch.trim().toLowerCase();
    if (!q) return citizens;
    return citizens.filter(
      (c) =>
        c.displayName.toLowerCase().includes(q) ||
        (c.city || '').toLowerCase().includes(q) ||
        c.uid.toLowerCase().includes(q),
    );
  }, [citizens, citizenSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredCitizens.length / PAGE_SIZE));
  const pagedCitizens = filteredCitizens.slice(citizenPage * PAGE_SIZE, (citizenPage + 1) * PAGE_SIZE);

  const avgRating =
    feedbackList.length > 0
      ? (feedbackList.reduce((s, f) => s + f.rating, 0) / feedbackList.length).toFixed(1)
      : '—';

  return (
    <div className="space-y-5">
      {/* Sub-navigation tabs */}
      <div className={`flex flex-wrap gap-1.5 border-b pb-3 ${dark ? 'border-slate-800' : 'border-slate-200'}`}>
        {[
          { id: 'citizens' as const, label: `Citizens (${citizens.length})`, icon: Users },
          { id: 'moderation' as const, label: `Moderation (${reports.filter((r) => r.status === 'Open').length})`, icon: Flag },
          { id: 'polls' as const, label: `Polls (${polls.length})`, icon: BarChart3 },
          { id: 'announcements' as const, label: `Announcements (${announcements.length})`, icon: Megaphone },
          { id: 'feedback' as const, label: `Feedback (${feedbackList.length})`, icon: MessageSquareHeart },
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[#2563EB] text-white'
                  : dark
                    ? 'text-slate-300 hover:bg-slate-800'
                    : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Citizens */}
      {subTab === 'citizens' && (
        <div className={`rounded-xl border p-5 space-y-4 ${card}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-sm font-bold">Registered Citizens</h2>
            <div className="relative w-full sm:w-72">
              <Search className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ${muted}`} />
              <input
                value={citizenSearch}
                onChange={(e) => {
                  setCitizenSearch(e.target.value);
                  setCitizenPage(0);
                }}
                placeholder="Search name, city, or UID…"
                className={`w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border ${input}`}
              />
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className={`border-b ${dark ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-500'}`}>
                  <th className="py-2 pr-3 font-semibold">Citizen</th>
                  <th className="py-2 pr-3 font-semibold">City</th>
                  <th className="py-2 pr-3 font-semibold text-right">Points</th>
                  <th className="py-2 pr-3 font-semibold text-right">Reports</th>
                  <th className="py-2 pr-3 font-semibold">Status</th>
                  <th className="py-2 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${divider}`}>
                {pagedCitizens.length === 0 ? (
                  <tr>
                    <td colSpan={6} className={`py-8 text-center ${muted}`}>No citizens found.</td>
                  </tr>
                ) : (
                  pagedCitizens.map((c) => (
                    <tr key={c.uid}>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold">{c.displayName}</div>
                        <div className={`text-[10px] font-mono ${muted}`}>{c.uid.slice(0, 14)}…</div>
                      </td>
                      <td className="py-2.5 pr-3">{c.city || '—'}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{c.civicPoints}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{c.issuesReported ?? 0}</td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                            c.suspended ? 'bg-red-500/15 text-red-500' : 'bg-emerald-500/15 text-emerald-500'
                          }`}
                        >
                          {c.suspended ? 'Suspended' : 'Active'}
                        </span>
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => setSuspendTarget(c)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold ${
                            c.suspended
                              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                              : 'bg-red-500/15 text-red-500 hover:bg-red-500/25'
                          }`}
                        >
                          {c.suspended ? <UserCheck className="w-3 h-3" /> : <UserX className="w-3 h-3" />}
                          {c.suspended ? 'Restore' : 'Suspend'}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {totalPages > 1 && (
            <div className="flex items-center justify-between text-xs pt-2">
              <span className={muted}>Page {citizenPage + 1} of {totalPages}</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={citizenPage === 0}
                  onClick={() => setCitizenPage((p) => p - 1)}
                  className={`px-3 py-1 rounded border disabled:opacity-40 ${dark ? 'border-slate-700' : 'border-slate-300'}`}
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={citizenPage >= totalPages - 1}
                  onClick={() => setCitizenPage((p) => p + 1)}
                  className={`px-3 py-1 rounded border disabled:opacity-40 ${dark ? 'border-slate-700' : 'border-slate-300'}`}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Moderation */}
      {subTab === 'moderation' && (
        <div className={`rounded-xl border p-5 space-y-3 ${card}`}>
          <h2 className="font-display text-sm font-bold flex items-center gap-2">
            <Flag className="w-4 h-4 text-[#DC2626]" />
            Reported Content Queue ({reports.length})
          </h2>
          {reports.length === 0 ? (
            <p className={`py-8 text-center text-xs ${muted}`}>No flagged content pending review.</p>
          ) : (
            <ul className={`divide-y text-xs ${divider}`}>
              {reports.map((r) => (
                <li key={r.reportId} className="py-3 flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px]">{r.issueId}</span>
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                        r.status === 'Open' ? 'bg-amber-500/15 text-amber-500' : 'bg-slate-500/15 text-slate-400'
                      }`}>
                        {r.status}
                      </span>
                    </div>
                    <p>{r.reason}</p>
                  </div>
                  {r.status === 'Open' && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await updateModerationReportStatus(r.reportId, 'Dismissed');
                          onToast('Moderation flag dismissed.');
                          await onReload();
                        }}
                        className={`px-2.5 py-1 rounded border font-semibold ${dark ? 'border-slate-700' : 'border-slate-300'}`}
                      >
                        Dismiss
                      </button>
                      <button
                        type="button"
                        onClick={() => setRemoveReportTarget(r)}
                        className="px-2.5 py-1 rounded bg-[#DC2626] text-white font-semibold"
                      >
                        Remove Issue
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Polls */}
      {subTab === 'polls' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const options = pollOptionsText.split('\n').map((o) => o.trim()).filter(Boolean);
              if (!pollTitle.trim() || !pollQuestion.trim() || options.length < 2) {
                onToast('Enter a title, question, and at least 2 options.');
                return;
              }
              setBusy(true);
              try {
                await createPoll(
                  { title: pollTitle.trim(), question: pollQuestion.trim(), city: pollCity, options, closesAt: pollClosesAt || undefined },
                  actorId,
                );
                setPollTitle('');
                setPollQuestion('');
                onToast('Poll published.');
                await onReload();
              } catch (err) {
                onToast(err instanceof Error ? err.message : 'Unable to create poll.');
              } finally {
                setBusy(false);
              }
            }}
            className={`lg:col-span-5 rounded-xl border p-5 space-y-3 ${card}`}
          >
            <h2 className="font-display text-sm font-bold flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#2563EB]" /> Create Poll / Survey
            </h2>
            <input value={pollTitle} onChange={(e) => setPollTitle(e.target.value)} placeholder="Poll title" required className={`w-full px-3 py-2 text-xs rounded-lg border ${input}`} />
            <textarea rows={2} value={pollQuestion} onChange={(e) => setPollQuestion(e.target.value)} placeholder="Question for residents…" required className={`w-full px-3 py-2 text-xs rounded-lg border ${input}`} />
            <div className="grid grid-cols-2 gap-2">
              <input value={pollCity} onChange={(e) => setPollCity(e.target.value)} placeholder="Target city" className={`px-3 py-2 text-xs rounded-lg border ${input}`} />
              <input type="date" value={pollClosesAt} onChange={(e) => setPollClosesAt(e.target.value)} className={`px-3 py-2 text-xs rounded-lg border ${input}`} />
            </div>
            <textarea rows={3} value={pollOptionsText} onChange={(e) => setPollOptionsText(e.target.value)} placeholder="One option per line (2–6)" className={`w-full px-3 py-2 text-xs rounded-lg border ${input}`} />
            <button type="submit" disabled={busy} className="w-full py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold">Publish Poll</button>
          </form>

          <div className={`lg:col-span-7 rounded-xl border p-5 space-y-3 ${card}`}>
            <h2 className="font-display text-sm font-bold">Active & Closed Polls ({polls.length})</h2>
            {polls.length === 0 ? (
              <p className={`py-8 text-center text-xs ${muted}`}>No polls created yet.</p>
            ) : (
              <div className="space-y-3">
                {polls.map((poll) => (
                  <div key={poll.pollId} className={`rounded-lg border p-3.5 space-y-2 text-xs ${dark ? 'border-slate-800' : 'border-slate-200'}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <strong>{poll.title}</strong>
                        <p className={muted}>{poll.question}</p>
                        <div className={`text-[10px] font-mono ${muted}`}>{poll.city} · {poll.totalVotes} votes</div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await setPollStatus(poll.pollId, poll.status === 'Active' ? 'Closed' : 'Active', actorId);
                          onToast(`Poll ${poll.status === 'Active' ? 'closed' : 'reopened'}.`);
                          await onReload();
                        }}
                        className={`px-2 py-1 rounded text-[10px] font-semibold border ${dark ? 'border-slate-700' : 'border-slate-300'}`}
                      >
                        {poll.status === 'Active' ? 'Close' : 'Reopen'}
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      {poll.options.map((opt, idx) => {
                        const count = poll.voteCounts[idx] ?? 0;
                        const pct = poll.totalVotes > 0 ? Math.round((count / poll.totalVotes) * 100) : 0;
                        return (
                          <div key={opt} className="space-y-0.5">
                            <div className="flex justify-between text-[11px]">
                              <span>{opt}</span>
                              <span className="font-mono">{count} ({pct}%)</span>
                            </div>
                            <div className={`h-1.5 rounded-full overflow-hidden ${dark ? 'bg-slate-800' : 'bg-slate-200'}`}>
                              <div className="h-full bg-[#2563EB]" style={{ width: `${pct}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Announcements */}
      {subTab === 'announcements' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!annTitle.trim() || !annBody.trim()) return;
              setBusy(true);
              try {
                await createAnnouncement(
                  {
                    title: annTitle.trim(),
                    body: annBody.trim(),
                    city: annCity,
                    tone: annTone,
                    scheduledFor: annDate || undefined,
                    status: annStatus,
                  },
                  actorId,
                );
                setAnnTitle('');
                setAnnBody('');
                onToast('Announcement saved.');
                await onReload();
              } catch (err) {
                onToast(err instanceof Error ? err.message : 'Unable to save announcement.');
              } finally {
                setBusy(false);
              }
            }}
            className={`lg:col-span-5 rounded-xl border p-5 space-y-3 ${card}`}
          >
            <h2 className="font-display text-sm font-bold flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-[#0D9488]" /> Schedule Announcement
            </h2>
            <input value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} placeholder="Announcement title" required className={`w-full px-3 py-2 text-xs rounded-lg border ${input}`} />
            <textarea rows={3} value={annBody} onChange={(e) => setAnnBody(e.target.value)} placeholder="Message to citizens…" required className={`w-full px-3 py-2 text-xs rounded-lg border ${input}`} />
            <div className="grid grid-cols-2 gap-2">
              <input value={annCity} onChange={(e) => setAnnCity(e.target.value)} placeholder="City" className={`px-3 py-2 text-xs rounded-lg border ${input}`} />
              <select value={annTone} onChange={(e) => setAnnTone(e.target.value as AnnouncementRecord['tone'])} className={`px-3 py-2 text-xs rounded-lg border ${input}`}>
                <option value="info">Info</option>
                <option value="warning">Warning</option>
                <option value="success">Good News</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input type="datetime-local" value={annDate} onChange={(e) => setAnnDate(e.target.value)} className={`px-2 py-2 text-xs rounded-lg border ${input}`} />
              <select value={annStatus} onChange={(e) => setAnnStatus(e.target.value as AnnouncementRecord['status'])} className={`px-3 py-2 text-xs rounded-lg border ${input}`}>
                <option value="Scheduled">Scheduled</option>
                <option value="Published">Publish Now</option>
              </select>
            </div>
            <button type="submit" disabled={busy} className="w-full py-2 rounded-lg bg-[#0D9488] hover:bg-teal-700 text-white text-xs font-bold">Save Announcement</button>
          </form>

          <div className={`lg:col-span-7 rounded-xl border p-5 space-y-3 ${card}`}>
            <h2 className="font-display text-sm font-bold">Announcement Schedule ({announcements.length})</h2>
            {announcements.length === 0 ? (
              <p className={`py-8 text-center text-xs ${muted}`}>No announcements scheduled yet.</p>
            ) : (
              <ul className={`divide-y text-xs ${divider}`}>
                {announcements.map((a) => (
                  <li key={a.announcementId} className="py-3 flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <strong>{a.title}</strong>
                        <span className="px-1.5 py-0.5 rounded bg-blue-500/15 text-[#2563EB] text-[10px] font-semibold">
                          {a.status}
                        </span>
                      </div>
                      <p className={muted}>{a.body}</p>
                      <div className={`text-[10px] font-mono ${muted}`}>
                        {a.city}{a.scheduledFor ? ` · For: ${a.scheduledFor}` : ''}
                      </div>
                    </div>
                    <select
                      value={a.status}
                      onChange={async (e) => {
                        await updateAnnouncementStatus(a.announcementId, e.target.value as AnnouncementRecord['status'], actorId);
                        onToast('Announcement status updated.');
                        await onReload();
                      }}
                      className={`px-2 py-1 rounded border text-[11px] font-semibold ${input}`}
                    >
                      <option value="Scheduled">Scheduled</option>
                      <option value="Published">Published</option>
                      <option value="Archived">Archived</option>
                    </select>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Feedback */}
      {subTab === 'feedback' && (
        <div className={`rounded-xl border p-5 space-y-4 ${card}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold flex items-center gap-2">
              <MessageSquareHeart className="w-4 h-4 text-[#0D9488]" />
              Citizen Feedback & Satisfaction ({feedbackList.length})
            </h2>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-500 bg-amber-500/10 px-2.5 py-1 rounded-lg">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
              Avg {avgRating} / 5
            </span>
          </div>
          {feedbackList.length === 0 ? (
            <p className={`py-8 text-center text-xs ${muted}`}>No feedback submitted yet.</p>
          ) : (
            <ul className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
              {feedbackList.map((fb) => (
                <li key={fb.feedbackId} className={`rounded-lg border p-3.5 space-y-2 text-xs ${dark ? 'border-slate-800' : 'border-slate-200'}`}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold">{fb.subject}</div>
                      <div className={`text-[11px] ${muted}`}>
                        {fb.authorName} · {fb.category} · {fb.rating}★ · {new Date(fb.createdAtMs).toLocaleDateString()}
                      </div>
                    </div>
                    <select
                      value={statusDrafts[fb.feedbackId] || fb.status}
                      onChange={(e) => setStatusDrafts((p) => ({ ...p, [fb.feedbackId]: e.target.value as FeedbackStatus }))}
                      className={`px-2 py-1 text-[11px] border rounded-md ${input}`}
                    >
                      <option value="New">New</option>
                      <option value="Reviewed">Reviewed</option>
                      <option value="Planned">Planned</option>
                      <option value="Resolved">Resolved</option>
                    </select>
                  </div>
                  <p className={muted}>{fb.message}</p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      value={replyDrafts[fb.feedbackId] ?? fb.adminReply ?? ''}
                      onChange={(e) => setReplyDrafts((p) => ({ ...p, [fb.feedbackId]: e.target.value }))}
                      placeholder="Official response visible to citizen…"
                      className={`flex-1 px-2.5 py-1.5 text-xs border rounded-md ${input}`}
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await updateFeedbackStatus(
                            fb.feedbackId,
                            statusDrafts[fb.feedbackId] || fb.status,
                            replyDrafts[fb.feedbackId] ?? fb.adminReply ?? '',
                            actorId,
                          );
                          onToast('Feedback response saved.');
                          await onReload();
                        } catch (err) {
                          onToast(err instanceof Error ? err.message : 'Unable to save response.');
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="px-3 py-1.5 rounded-md bg-[#0D9488] hover:bg-teal-700 text-white text-xs font-semibold"
                    >
                      Save Response
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(suspendTarget)}
        title={`${suspendTarget?.suspended ? 'Restore' : 'Suspend'} ${suspendTarget?.displayName || ''}?`}
        description={
          suspendTarget?.suspended
            ? 'This citizen will regain normal reporting and engagement access.'
            : 'Suspended accounts are flagged in audit logs and restricted from civic actions.'
        }
        confirmLabel={suspendTarget?.suspended ? 'Restore' : 'Suspend'}
        danger={!suspendTarget?.suspended}
        dark={dark}
        onCancel={() => setSuspendTarget(null)}
        onConfirm={async () => {
          const c = suspendTarget;
          setSuspendTarget(null);
          if (!c) return;
          setBusy(true);
          try {
            await toggleCitizenSuspended(c.uid, !c.suspended, actorId);
            onToast(`Account ${c.suspended ? 'restored' : 'suspended'}.`);
            await onReload();
          } catch (err) {
            onToast(err instanceof Error ? err.message : 'Action failed.');
          } finally {
            setBusy(false);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(removeReportTarget)}
        title="Remove Flagged Issue?"
        description={`Issue ${removeReportTarget?.issueId || ''} will be permanently deleted and the moderation report marked Reviewed.`}
        confirmLabel="Remove Issue"
        danger
        dark={dark}
        onCancel={() => setRemoveReportTarget(null)}
        onConfirm={async () => {
          const r = removeReportTarget;
          setRemoveReportTarget(null);
          if (!r) return;
          setBusy(true);
          try {
            await updateModerationReportStatus(r.reportId, 'Reviewed');
            await deleteIssueAsAdmin(r.issueId, actorId);
            onToast('Flagged issue removed.');
            onRefreshIssues();
            await onReload();
          } catch (err) {
            onToast(err instanceof Error ? err.message : 'Failed to remove issue.');
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}
