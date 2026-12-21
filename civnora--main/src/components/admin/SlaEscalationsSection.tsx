import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Save,
  ShieldAlert,
} from 'lucide-react';
import {
  ADMIN_ROLE_LABELS,
  ALL_CATEGORIES,
  AdminSubRole,
  CivicIssue,
  EscalationRecord,
  EscalationStatus,
  IssueCategory,
  SlaPolicy,
} from '../../types';
import {
  createEscalation,
  evaluateIssueSla,
  saveSlaPolicy,
  updateEscalationStatus,
} from '../../lib/adminService';

interface Props {
  actorId: string;
  issues: CivicIssue[];
  slaPolicies: Record<IssueCategory, SlaPolicy>;
  escalations: EscalationRecord[];
  dark: boolean;
  onReload: () => Promise<void>;
  onToast: (msg: string) => void;
}

const ESCALATION_ROLES: AdminSubRole[] = [
  'department_admin',
  'regional_officer',
  'city_admin',
  'super_admin',
];

export function SlaEscalationsSection({
  actorId,
  issues,
  slaPolicies,
  escalations,
  dark,
  onReload,
  onToast,
}: Props) {
  const card = dark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-[#142B4A]';
  const input = dark ? 'bg-slate-800 border-slate-700 text-slate-100' : 'bg-white border-slate-300 text-slate-900';
  const muted = dark ? 'text-slate-400' : 'text-slate-500';
  const divider = dark ? 'divide-slate-800' : 'divide-slate-100';

  const [drafts, setDrafts] = useState<Record<IssueCategory, SlaPolicy>>(slaPolicies);
  const [busy, setBusy] = useState(false);
  const [filterMode, setFilterMode] = useState<'all' | 'overdue' | 'approaching'>('all');

  const [escalateTarget, setEscalateTarget] = useState<{
    issue: CivicIssue;
    hoursOverdue: number;
    role: AdminSubRole;
  } | null>(null);
  const [escalateName, setEscalateName] = useState('City Operations Director');
  const [escalateReason, setEscalateReason] = useState('SLA resolution deadline exceeded without closure.');

  const evaluated = useMemo(() => {
    return issues
      .filter((i) => !['Resolved', 'Closed', 'Rejected'].includes(i.status))
      .map((issue) => ({ issue, sla: evaluateIssueSla(issue, drafts) }))
      .sort((a, b) => a.sla.hoursRemaining - b.sla.hoursRemaining);
  }, [issues, drafts]);

  const counts = useMemo(
    () => ({
      overdue: evaluated.filter((x) => x.sla.status === 'overdue').length,
      approaching: evaluated.filter((x) => x.sla.status === 'approaching').length,
      onTrack: evaluated.filter((x) => x.sla.status === 'on_track').length,
    }),
    [evaluated],
  );

  const visibleIssues = useMemo(() => {
    if (filterMode === 'overdue') return evaluated.filter((x) => x.sla.status === 'overdue');
    if (filterMode === 'approaching') return evaluated.filter((x) => x.sla.status === 'approaching');
    return evaluated.filter((x) => x.sla.status === 'overdue' || x.sla.status === 'approaching');
  }, [evaluated, filterMode]);

  const handleSavePolicy = async (cat: IssueCategory) => {
    setBusy(true);
    try {
      const p = drafts[cat];
      await saveSlaPolicy(
        {
          category: cat,
          resolutionHours: p.resolutionHours,
          warningThresholdPct: p.warningThresholdPct,
          escalateToRole: p.escalateToRole,
        },
        actorId,
      );
      onToast(`Saved SLA policy for ${cat}.`);
      await onReload();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to save SLA policy.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className={`rounded-xl border p-4 ${card}`}>
          <div className={`text-xs font-medium ${muted}`}>Overdue Complaints</div>
          <div className="mt-1 font-mono text-3xl font-bold tabular-nums text-red-500">{counts.overdue}</div>
        </div>
        <div className={`rounded-xl border p-4 ${card}`}>
          <div className={`text-xs font-medium ${muted}`}>Approaching Deadline</div>
          <div className="mt-1 font-mono text-3xl font-bold tabular-nums text-amber-500">{counts.approaching}</div>
        </div>
        <div className={`rounded-xl border p-4 ${card}`}>
          <div className={`text-xs font-medium ${muted}`}>On Track</div>
          <div className="mt-1 font-mono text-3xl font-bold tabular-nums text-emerald-500">{counts.onTrack}</div>
        </div>
      </div>

      {/* Category SLA Policy Configuration */}
      <div className={`rounded-xl border p-5 space-y-4 ${card}`}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-bold flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#2563EB]" />
            Resolution SLA Policies by Category
          </h2>
          <span className={`text-[11px] ${muted}`}>Saved per category in Firestore</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className={`border-b ${dark ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-500'}`}>
                <th className="py-2 pr-3 font-semibold">Category</th>
                <th className="py-2 pr-3 font-semibold">Deadline (Hours)</th>
                <th className="py-2 pr-3 font-semibold">Warning At (%)</th>
                <th className="py-2 pr-3 font-semibold">Escalate To</th>
                <th className="py-2 text-right font-semibold">Save</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${divider}`}>
              {ALL_CATEGORIES.map((cat) => {
                const p = drafts[cat] || slaPolicies[cat];
                return (
                  <tr key={cat}>
                    <td className="py-2 pr-3 font-semibold capitalize">{cat}</td>
                    <td className="py-2 pr-3">
                      <input
                        type="number"
                        min={1}
                        max={720}
                        value={p.resolutionHours}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [cat]: { ...prev[cat], resolutionHours: Number(e.target.value) },
                          }))
                        }
                        className={`w-24 px-2 py-1 rounded-md border font-mono ${input}`}
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <input
                        type="number"
                        min={10}
                        max={95}
                        value={p.warningThresholdPct}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [cat]: { ...prev[cat], warningThresholdPct: Number(e.target.value) },
                          }))
                        }
                        className={`w-20 px-2 py-1 rounded-md border font-mono ${input}`}
                      />
                    </td>
                    <td className="py-2 pr-3">
                      <select
                        value={p.escalateToRole}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [cat]: { ...prev[cat], escalateToRole: e.target.value as AdminSubRole },
                          }))
                        }
                        className={`px-2 py-1 rounded-md border ${input}`}
                      >
                        {ESCALATION_ROLES.map((r) => (
                          <option key={r} value={r}>{ADMIN_ROLE_LABELS[r]}</option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2 text-right">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleSavePolicy(cat)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold disabled:opacity-50"
                      >
                        <Save className="w-3 h-3" /> Save
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Overdue & Approaching Deadlines */}
      <div className={`rounded-xl border p-5 space-y-4 ${card}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-sm font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-500" />
            Flagged Deadlines ({visibleIssues.length})
          </h2>
          <div className="flex gap-1.5 text-xs">
            {(['all', 'overdue', 'approaching'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setFilterMode(m)}
                className={`px-2.5 py-1 rounded-md font-medium capitalize border transition-colors ${
                  filterMode === m
                    ? 'bg-[#2563EB] border-[#2563EB] text-white'
                    : dark
                      ? 'border-slate-700 text-slate-300 hover:bg-slate-800'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {m === 'all' ? 'All Flagged' : m}
              </button>
            ))}
          </div>
        </div>

        {visibleIssues.length === 0 ? (
          <div className={`py-8 text-center text-xs ${muted} flex flex-col items-center gap-2`}>
            <CheckCircle2 className="w-6 h-6 text-emerald-500" />
            All open complaints are currently within SLA targets.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className={`border-b ${dark ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-500'}`}>
                  <th className="py-2 pr-3 font-semibold">Complaint</th>
                  <th className="py-2 pr-3 font-semibold">Category</th>
                  <th className="py-2 pr-3 font-semibold">Elapsed / Target</th>
                  <th className="py-2 pr-3 font-semibold">Status</th>
                  <th className="py-2 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${divider}`}>
                {visibleIssues.map(({ issue, sla }) => (
                  <tr key={issue.issueId}>
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold">{issue.title}</div>
                      <div className={`text-[11px] ${muted}`}>{issue.city} · {issue.status}</div>
                    </td>
                    <td className="py-2.5 pr-3 capitalize">{issue.category}</td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums">
                      {Math.round(sla.hoursElapsed)}h / {sla.deadlineHours}h
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                          sla.status === 'overdue'
                            ? 'bg-red-500/15 text-red-500'
                            : 'bg-amber-500/15 text-amber-500'
                        }`}
                      >
                        {sla.status === 'overdue'
                          ? `${Math.round(Math.abs(sla.hoursRemaining))}h overdue`
                          : `${Math.max(1, Math.round(sla.hoursRemaining))}h left`}
                      </span>
                    </td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          const targetRole = drafts[issue.category]?.escalateToRole || 'city_admin';
                          setEscalateTarget({
                            issue,
                            hoursOverdue: Math.max(0, Math.abs(sla.hoursRemaining)),
                            role: targetRole,
                          });
                          setEscalateName(ADMIN_ROLE_LABELS[targetRole]);
                          setEscalateReason(
                            sla.status === 'overdue'
                              ? `Exceeded ${sla.deadlineHours}h SLA target by ${Math.round(Math.abs(sla.hoursRemaining))}h.`
                              : `Approaching ${sla.deadlineHours}h SLA target.`,
                          );
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#DC2626] hover:bg-red-700 text-white font-semibold"
                      >
                        <ArrowUpRight className="w-3 h-3" /> Escalate
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Escalation History */}
      <div className={`rounded-xl border p-5 space-y-3 ${card}`}>
        <h2 className="font-display text-sm font-bold flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-[#DC2626]" />
          Escalation History ({escalations.length})
        </h2>
        {escalations.length === 0 ? (
          <p className={`text-xs ${muted}`}>No formal escalations logged yet.</p>
        ) : (
          <ul className={`divide-y text-xs max-h-[300px] overflow-y-auto ${divider}`}>
            {escalations.map((esc) => (
              <li key={esc.escalationId} className="py-3 flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong>{esc.issueTitle}</strong>
                    <span className={`text-[10px] font-mono ${muted}`}>
                      {esc.hoursOverdue}h overdue → {esc.escalatedToName}
                    </span>
                  </div>
                  <p className={muted}>{esc.reason}</p>
                  <div className={`text-[10px] font-mono ${muted}`}>
                    {new Date(esc.createdAtMs).toLocaleString()}
                  </div>
                </div>
                <select
                  value={esc.status}
                  onChange={async (e) => {
                    try {
                      await updateEscalationStatus(
                        esc.escalationId,
                        e.target.value as EscalationStatus,
                        actorId,
                      );
                      onToast(`Escalation marked ${e.target.value}.`);
                      await onReload();
                    } catch (err) {
                      onToast(err instanceof Error ? err.message : 'Update failed.');
                    }
                  }}
                  className={`px-2 py-1 rounded-md border text-[11px] font-semibold ${input}`}
                >
                  <option value="Open">Open</option>
                  <option value="Acknowledged">Acknowledged</option>
                  <option value="Resolved">Resolved</option>
                </select>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Escalation Confirmation Dialog with context inputs */}
      {escalateTarget && (
        <div
          className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setEscalateTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-2xl border shadow-2xl p-6 space-y-4 ${card}`}
          >
            <h3 className="font-display text-base font-bold">Escalate Complaint</h3>
            <p className={`text-xs ${muted}`}>
              <strong>{escalateTarget.issue.title}</strong> will be formally escalated and audited.
            </p>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-semibold">Escalate to Role</span>
                <select
                  value={escalateTarget.role}
                  onChange={(e) =>
                    setEscalateTarget((t) =>
                      t ? { ...t, role: e.target.value as AdminSubRole } : null,
                    )
                  }
                  className={`w-full px-3 py-2 rounded-lg border ${input}`}
                >
                  {ESCALATION_ROLES.map((r) => (
                    <option key={r} value={r}>{ADMIN_ROLE_LABELS[r]}</option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="font-semibold">Recipient Name / Office</span>
                <input
                  value={escalateName}
                  onChange={(e) => setEscalateName(e.target.value)}
                  className={`w-full px-3 py-2 rounded-lg border ${input}`}
                />
              </label>
              <label className="block space-y-1">
                <span className="font-semibold">Escalation Reason</span>
                <textarea
                  rows={3}
                  value={escalateReason}
                  onChange={(e) => setEscalateReason(e.target.value)}
                  className={`w-full px-3 py-2 rounded-lg border ${input}`}
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEscalateTarget(null)}
                className={`px-4 py-2 rounded-lg border text-xs font-semibold ${dark ? 'border-slate-700' : 'border-slate-300'}`}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const t = escalateTarget;
                  setEscalateTarget(null);
                  setBusy(true);
                  try {
                    await createEscalation({
                      issue: t.issue,
                      hoursOverdue: t.hoursOverdue,
                      escalatedToRole: t.role,
                      escalatedToName: escalateName || ADMIN_ROLE_LABELS[t.role],
                      reason: escalateReason,
                      actorId,
                    });
                    onToast('Escalation recorded and logged.');
                    await onReload();
                  } catch (err) {
                    onToast(err instanceof Error ? err.message : 'Escalation failed.');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white text-xs font-semibold"
              >
                Confirm Escalation
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
