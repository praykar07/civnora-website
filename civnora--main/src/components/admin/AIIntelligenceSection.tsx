import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  FileBarChart2,
  Loader2,
  Printer,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  AIAnalyticsResult,
  CivicIssue,
  DepartmentRecord,
  EmergencyAlert,
  FeedbackRecord,
  InfrastructureProject,
  IssueCategory,
  MonthlyAnalyticalReport,
  SlaPolicy,
  SupportedLanguage,
} from '../../types';
import { haversineMeters } from '../../lib/ranking';
import { evaluateIssueSla } from '../../lib/adminService';

interface Props {
  issues: CivicIssue[];
  totalCitizens: number;
  departments: DepartmentRecord[];
  emergencies: EmergencyAlert[];
  projects: InfrastructureProject[];
  feedbackList: FeedbackRecord[];
  slaPolicies: Record<IssueCategory, SlaPolicy>;
  language: SupportedLanguage;
  dark: boolean;
  onToast: (msg: string) => void;
}

export function AIIntelligenceSection({
  issues,
  totalCitizens,
  departments,
  emergencies,
  projects,
  feedbackList,
  slaPolicies,
  language,
  dark,
  onToast,
}: Props) {
  const card = dark
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-[#142B4A]';
  const muted = dark ? 'text-slate-400' : 'text-slate-500';

  const [analytics, setAnalytics] = useState<AIAnalyticsResult | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);

  const [report, setReport] = useState<MonthlyAnalyticalReport | null>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [periodLabel, setPeriodLabel] = useState(
    new Date().toLocaleString('en-US', { month: 'long', year: 'numeric' }),
  );

  // Human review decisions for AI priority/duplicate suggestions
  const [reviewDecisions, setReviewDecisions] = useState<Record<string, 'approved' | 'dismissed'>>({});

  // Live duplicate complaint clusters (< 450m, same category)
  const duplicateClusters = useMemo(() => {
    const pairs: Array<{ a: CivicIssue; b: CivicIssue; distanceM: number }> = [];
    const active = issues.filter((i) => i.status !== 'Rejected');
    for (let i = 0; i < active.length; i++) {
      for (let j = i + 1; j < active.length; j++) {
        if (active[i].category !== active[j].category) continue;
        const dist = haversineMeters(
          active[i].latitude,
          active[i].longitude,
          active[j].latitude,
          active[j].longitude,
        );
        if (dist <= 450) {
          pairs.push({ a: active[i], b: active[j], distanceM: Math.round(dist) });
        }
      }
    }
    return pairs.slice(0, 10);
  }, [issues]);

  // Recurring & priority recommendations (deterministic, transparent)
  const priorityRecs = useMemo(() => {
    return issues
      .filter((i) => i.status !== 'Resolved' && i.status !== 'Closed' && i.status !== 'Rejected')
      .map((i) => {
        const sla = evaluateIssueSla(i, slaPolicies);
        const recSeverity =
          i.isEmergency || (i.likeCount >= 50 && (i.severity === 'High' || i.severity === 'Critical'))
            ? 'Critical'
            : sla.status === 'overdue' && i.severity === 'Low'
              ? 'High'
              : sla.status === 'overdue' && i.severity === 'Medium'
                ? 'High'
                : i.severity;
        const needsReview = recSeverity !== i.severity || i.isRecurring || sla.status === 'overdue';
        const reason = i.isRecurring
          ? 'Recurring defect detected in this area.'
          : sla.status === 'overdue'
            ? `Overdue by ${Math.round(Math.abs(sla.hoursRemaining))}h beyond SLA target.`
            : i.likeCount >= 50
              ? `High community support (${i.likeCount} citizens).`
              : 'Flagged by priority rules.';
        return { issue: i, recSeverity, reason, needsReview };
      })
      .filter((r) => r.needsReview)
      .slice(0, 10);
  }, [issues, slaPolicies]);

  const recurringHotspots = useMemo(() => {
    const map = new Map<string, { area: string; category: string; count: number; totalLikes: number }>();
    issues.forEach((i) => {
      const key = `${i.city}|${i.category}`;
      const curr = map.get(key) || { area: i.city, category: i.category, count: 0, totalLikes: 0 };
      curr.count += 1;
      curr.totalLikes += i.likeCount;
      map.set(key, curr);
    });
    return Array.from(map.values())
      .filter((m) => m.count >= 2)
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [issues]);

  const handleRunInsights = async () => {
    if (issues.length === 0) {
      onToast('No live complaints available to analyze yet.');
      return;
    }
    setAnalyticsLoading(true);
    try {
      const resp = await fetch('/api/ai/analytics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language,
          city: 'All Managed Cities',
          issues: issues.slice(0, 60).map((i) => ({
            category: i.category,
            severity: i.severity,
            status: i.status,
            address: i.address,
            city: i.city,
            likeCount: i.likeCount,
            isRecurring: i.isRecurring,
          })),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'AI analysis failed.');
      setAnalytics(data as AIAnalyticsResult);
      onToast('AI insights generated (subject to human review).');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to run AI insights.');
    } finally {
      setAnalyticsLoading(false);
    }
  };

  const handleGenerateMonthlyReport = async () => {
    setReportLoading(true);
    try {
      const pending = issues.filter((i) => ['Submitted', 'Under Review', 'Verified', 'Reopened'].includes(i.status)).length;
      const inProg = issues.filter((i) => ['Assigned', 'Work in Progress'].includes(i.status)).length;
      const resolved = issues.filter((i) => ['Resolved', 'Closed'].includes(i.status));
      const rejected = issues.filter((i) => i.status === 'Rejected').length;
      const overdue = issues.filter((i) => evaluateIssueSla(i, slaPolicies).status === 'overdue').length;

      const avgResolutionHours =
        resolved.length > 0
          ? Number(
              (
                resolved.reduce((sum, i) => sum + Math.max(0, ((i.resolvedAtMs || i.updatedAtMs) - i.createdAtMs) / 3_600_000), 0) /
                resolved.length
              ).toFixed(1),
            )
          : 0;

      const catCounts = new Map<string, number>();
      issues.forEach((i) => catCounts.set(i.category, (catCounts.get(i.category) || 0) + 1));

      const resp = await fetch('/api/ai/monthly-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language,
          periodLabel,
          stats: {
            totalCitizens,
            totalComplaints: issues.length,
            pendingCount: pending,
            inProgressCount: inProg,
            resolvedCount: resolved.length,
            rejectedCount: rejected,
            overdueCount: overdue,
            avgResolutionHours,
            activeEmergencies: emergencies.filter((e) => e.status !== 'Resolved').length,
            totalBudgetAllocated: projects.reduce((s, p) => s + p.budgetAllocated, 0),
            totalBudgetSpent: projects.reduce((s, p) => s + p.budgetSpent, 0),
            feedbackCount: feedbackList.length,
            avgRating:
              feedbackList.length > 0
                ? Number((feedbackList.reduce((s, f) => s + f.rating, 0) / feedbackList.length).toFixed(2))
                : 0,
          },
          departments: departments.map((d) => {
            const dIssues = issues.filter((i) => i.assignedDepartment === d.departmentId);
            return {
              name: d.name,
              assigned: dIssues.length,
              resolved: dIssues.filter((i) => i.status === 'Resolved' || i.status === 'Closed').length,
              overdue: dIssues.filter((i) => evaluateIssueSla(i, slaPolicies).status === 'overdue').length,
            };
          }),
          topCategories: Array.from(catCounts.entries()).map(([category, count]) => ({ category, count })),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Report generation failed.');
      setReport(data as MonthlyAnalyticalReport);
      onToast('Monthly executive report drafted.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to generate report.');
    } finally {
      setReportLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Human Review Notice */}
      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 flex items-center gap-3 text-xs">
        <ShieldAlert className="w-4 h-4 text-amber-500 shrink-0" />
        <span className={dark ? 'text-amber-100' : 'text-amber-900'}>
          <strong>Human-in-the-Loop Policy:</strong> All AI classifications, priority recommendations, duplicate flags, and analytical reports are advisory only and require human review before action.
        </span>
      </div>

      {/* Actions Header */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className={`rounded-xl border p-5 space-y-3 ${card}`}>
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold flex items-center gap-2">
              <Cpu className="w-4 h-4 text-[#0D9488]" />
              Department & Hotspot AI Insights
            </h3>
            <button
              type="button"
              onClick={handleRunInsights}
              disabled={analyticsLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0D9488] hover:bg-teal-700 text-white text-xs font-semibold disabled:opacity-60"
            >
              {analyticsLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
              Run Analysis
            </button>
          </div>
          {!analytics ? (
            <p className={`text-xs ${muted}`}>
              Generate data-grounded AI insights across live complaint categories, recurring areas, and municipal departments.
            </p>
          ) : (
            <div className="space-y-3 text-xs">
              <p className="leading-relaxed">{analytics.executiveSummary}</p>
              {analytics.departmentAdvice.length > 0 && (
                <div className="space-y-1.5">
                  <div className="font-bold text-[#0D9488]">Department Recommendations</div>
                  {analytics.departmentAdvice.map((d, idx) => (
                    <div key={idx} className={`rounded-lg p-2.5 border ${dark ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'}`}>
                      <strong>{d.department}:</strong> {d.recommendation}
                    </div>
                  ))}
                </div>
              )}
              {analytics.emergingRisks.length > 0 && (
                <div className="space-y-1">
                  <div className="font-bold text-red-500">Emerging Risks</div>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {analytics.emergingRisks.map((r, i) => <li key={i}>{r}</li>)}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Monthly Report Generator */}
        <div className={`rounded-xl border p-5 space-y-3 ${card}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold flex items-center gap-2">
              <FileBarChart2 className="w-4 h-4 text-[#2563EB]" />
              Monthly Analytical Report
            </h3>
            <div className="flex items-center gap-2">
              <input
                value={periodLabel}
                onChange={(e) => setPeriodLabel(e.target.value)}
                className={`px-2.5 py-1 text-xs rounded-lg border w-32 ${dark ? 'bg-slate-800 border-slate-700 text-slate-100' : 'bg-white border-slate-300'}`}
              />
              <button
                type="button"
                onClick={handleGenerateMonthlyReport}
                disabled={reportLoading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold disabled:opacity-60"
              >
                {reportLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                Generate
              </button>
            </div>
          </div>
          {!report ? (
            <p className={`text-xs ${muted}`}>
              Compile live citizens, complaint lifecycle, SLA breaches, budget spend, and feedback ratings into an executive monthly brief.
            </p>
          ) : (
            <div className="space-y-3 text-xs max-h-80 overflow-y-auto pr-1">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-display font-bold text-sm">{report.reportTitle}</div>
                  <div className={muted}>{report.periodLabel}</div>
                </div>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-400/40 text-[11px] font-semibold"
                >
                  <Printer className="w-3 h-3" /> Print
                </button>
              </div>
              <p className="leading-relaxed">{report.executiveSummary}</p>
              <p className={muted}>{report.kpiNarrative}</p>
              {report.nextMonthPriorities.length > 0 && (
                <div>
                  <div className="font-bold mb-1">Next Month Priorities</div>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {report.nextMonthPriorities.map((p, idx) => <li key={idx}>{p}</li>)}
                  </ul>
                </div>
              )}
              <div className="text-[10px] italic text-amber-500 pt-1">{report.disclaimer}</div>
            </div>
          )}
        </div>
      </div>

      {/* Duplicate Detection & Priority Review Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className={`rounded-xl border p-5 space-y-3 ${card}`}>
          <h3 className="font-display text-sm font-bold">
            Possible Duplicate Clusters ({duplicateClusters.length})
          </h3>
          {duplicateClusters.length === 0 ? (
            <p className={`text-xs ${muted}`}>No nearby same-category duplicate complaints detected right now.</p>
          ) : (
            <ul className="space-y-2.5 text-xs">
              {duplicateClusters.map(({ a, b, distanceM }) => {
                const key = `dup-${a.issueId}-${b.issueId}`;
                const status = reviewDecisions[key];
                return (
                  <li key={key} className={`rounded-lg border p-3 space-y-2 ${dark ? 'border-slate-800 bg-slate-800/50' : 'border-slate-200 bg-slate-50'}`}>
                    <div className="flex justify-between gap-2">
                      <span className="font-semibold capitalize">{a.category}</span>
                      <span className="font-mono text-[11px] text-amber-500">{distanceM}m apart</span>
                    </div>
                    <div className={muted}>• {a.title}</div>
                    <div className={muted}>• {b.title}</div>
                    {status ? (
                      <div className="text-[11px] font-semibold capitalize text-[#0D9488]">Review marked: {status}</div>
                    ) : (
                      <div className="flex gap-2">
                        <button type="button" onClick={() => setReviewDecisions((p) => ({ ...p, [key]: 'approved' }))} className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 text-white text-[11px] font-semibold">
                          <CheckCircle2 className="w-3 h-3" /> Confirm Duplicate
                        </button>
                        <button type="button" onClick={() => setReviewDecisions((p) => ({ ...p, [key]: 'dismissed' }))} className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-500/20 text-[11px] font-semibold">
                          <XCircle className="w-3 h-3" /> Keep Separate
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className={`rounded-xl border p-5 space-y-3 ${card}`}>
          <h3 className="font-display text-sm font-bold">
            Priority & Recurring Recommendations ({priorityRecs.length})
          </h3>
          {priorityRecs.length === 0 && recurringHotspots.length === 0 ? (
            <p className={`text-xs ${muted}`}>No priority overrides or recurring patterns flagged right now.</p>
          ) : (
            <div className="space-y-3 text-xs">
              {priorityRecs.map(({ issue, recSeverity, reason }) => {
                const key = `pri-${issue.issueId}`;
                const status = reviewDecisions[key];
                return (
                  <div key={key} className={`rounded-lg border p-3 space-y-1.5 ${dark ? 'border-slate-800 bg-slate-800/50' : 'border-slate-200 bg-slate-50'}`}>
                    <div className="flex justify-between gap-2">
                      <strong className="line-clamp-1">{issue.title}</strong>
                      <span className="font-mono text-[11px] text-red-500 shrink-0">→ {recSeverity}</span>
                    </div>
                    <div className={muted}>{reason}</div>
                    {status ? (
                      <div className="text-[11px] font-semibold capitalize text-[#0D9488]">Decision: {status}</div>
                    ) : (
                      <div className="flex gap-2 pt-0.5">
                        <button type="button" onClick={() => setReviewDecisions((p) => ({ ...p, [key]: 'approved' }))} className="px-2.5 py-1 rounded bg-[#2563EB] text-white text-[11px] font-semibold">
                          Approve Review
                        </button>
                        <button type="button" onClick={() => setReviewDecisions((p) => ({ ...p, [key]: 'dismissed' }))} className="px-2.5 py-1 rounded bg-slate-500/20 text-[11px] font-semibold">
                          Dismiss
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              {recurringHotspots.length > 0 && (
                <div className="pt-2 border-t border-slate-500/20 space-y-1.5">
                  <div className="font-bold text-[11px] uppercase tracking-wide text-amber-500">Recurring Hotspots</div>
                  {recurringHotspots.map((h) => (
                    <div key={`${h.area}-${h.category}`} className="flex justify-between">
                      <span className="capitalize">{h.area} · {h.category}</span>
                      <span className="font-mono">{h.count} reports · {h.totalLikes} likes</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
