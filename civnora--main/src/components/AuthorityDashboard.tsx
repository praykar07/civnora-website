import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Cpu, Loader2, Search, ShieldCheck } from 'lucide-react';
import {
  AIAnalyticsResult,
  ALL_STATUSES,
  CivicIssue,
  DepartmentRecord,
  IssueStatus,
  SupportedLanguage,
} from '../types';
import { TranslationDict } from '../i18n/translations';
import { computeCivicHealthIndex } from '../lib/ranking';
import { isHighPriorityRedAlert, severityColorClass, statusColorClass } from './IssueCard';

interface Props {
  issues: CivicIssue[];
  departments: DepartmentRecord[];
  language: SupportedLanguage;
  t: TranslationDict;
  onSelectIssue: (issue: CivicIssue) => void;
}

export function AuthorityDashboard({ issues, departments, language, t, onSelectIssue }: Props) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [deptFilter, setDeptFilter] = useState<string>('ALL');
  const [aiInsights, setAiInsights] = useState<AIAnalyticsResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  const metrics = useMemo(() => {
    const byStatus: Record<string, number> = {};
    ALL_STATUSES.forEach((s) => (byStatus[s] = 0));
    issues.forEach((i) => {
      byStatus[i.status] = (byStatus[i.status] || 0) + 1;
    });

    const overdueCount = issues.filter((i) => {
      if (i.status === 'Resolved' || i.status === 'Closed' || i.status === 'Rejected') return false;
      const ageHours = (Date.now() - i.createdAtMs) / 3_600_000;
      const dept = departments.find((d) => d.departmentId === i.assignedDepartment);
      return ageHours > (dept?.slaHours ?? 48);
    }).length;

    const health = computeCivicHealthIndex(issues);
    return { byStatus, overdueCount, health };
  }, [issues, departments]);

  const deptStats = useMemo(() => {
    return departments.map((d) => {
      const assigned = issues.filter((i) => i.assignedDepartment === d.departmentId);
      const pending = assigned.filter((i) => i.status !== 'Resolved' && i.status !== 'Closed' && i.status !== 'Rejected').length;
      const resolved = assigned.filter((i) => i.status === 'Resolved' || i.status === 'Closed').length;
      return {
        name: d.code,
        fullName: d.name,
        pending,
        resolved,
        total: assigned.length,
        slaHours: d.slaHours,
      };
    });
  }, [issues, departments]);

  const filteredIssues = useMemo(() => {
    return issues.filter((i) => {
      if (statusFilter !== 'ALL' && i.status !== statusFilter) return false;
      if (deptFilter !== 'ALL' && i.assignedDepartment !== deptFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          i.title.toLowerCase().includes(q) ||
          i.address.toLowerCase().includes(q) ||
          i.issueId.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [issues, statusFilter, deptFilter, search]);

  const handleGenerateInsights = async () => {
    setAiLoading(true);
    setAiError('');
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
            address: i.address.slice(0, 140),
            city: i.city,
            likeCount: i.likeCount,
            isRecurring: i.isRecurring,
          })),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Failed to generate AI insights.');
      setAiInsights(data as AIAnalyticsResult);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to generate insights.');
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#142B4A] flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-[#2563EB]" />
            {t.nav.authority}
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">Verify reports, assign departments, monitor SLA queues, and record official resolutions.</p>
        </div>
        <button
          type="button"
          onClick={handleGenerateInsights}
          disabled={aiLoading || issues.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#142B4A] hover:bg-[#0E2038] text-white text-xs font-semibold disabled:opacity-60"
        >
          {aiLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Cpu className="w-4 h-4" />}
          {t.actions.generateInsights}
        </button>
      </div>

      {/* Summary KPI Row */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-3">
        {[
          { label: 'Total', val: issues.length },
          { label: 'Submitted', val: metrics.byStatus.Submitted || 0 },
          { label: 'Verified', val: metrics.byStatus.Verified || 0 },
          { label: 'Assigned', val: metrics.byStatus.Assigned || 0 },
          { label: 'In Progress', val: metrics.byStatus['Work in Progress'] || 0 },
          { label: 'Resolved', val: (metrics.byStatus.Resolved || 0) + (metrics.byStatus.Closed || 0) },
          { label: 'Overdue', val: metrics.overdueCount, danger: metrics.overdueCount > 0 },
          { label: 'Avg Hours', val: metrics.health.avgResolutionHours || '—' },
        ].map((k) => (
          <div key={k.label} className="bg-white border border-slate-200 rounded-xl p-3.5">
            <div className="text-xs text-slate-500 truncate">{k.label}</div>
            <div className={`mt-1 font-mono text-xl font-bold tabular-nums ${k.danger ? 'text-[#DC2626]' : 'text-[#142B4A]'}`}>
              {k.val}
            </div>
          </div>
        ))}
      </div>

      {/* AI Analytics Panel */}
      {aiError && <p className="text-xs text-[#DC2626] bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">{aiError}</p>}
      {aiInsights && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-[#142B4A]">AI Operational Insights</h2>
            <span className="text-xs text-slate-400">Generated from live complaint queue</span>
          </div>
          <p className="text-sm text-slate-700 leading-relaxed">{aiInsights.executiveSummary}</p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-[#142B4A]">Infrastructure Hotspots</h3>
              {aiInsights.hotspots.map((h, i) => (
                <div key={i} className="text-xs text-slate-600 py-1.5 border-b border-slate-100 last:border-0">
                  <strong className="text-[#142B4A]">{h.area}</strong> · {h.category} · <span className={severityColorClass(h.priority)}>{h.priority}</span>
                  <p className="mt-0.5">{h.pattern}</p>
                </div>
              ))}
            </div>
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-[#142B4A]">Department Recommendations</h3>
              {aiInsights.departmentAdvice.map((d, i) => (
                <div key={i} className="text-xs text-slate-600 py-1.5 border-b border-slate-100 last:border-0">
                  <strong className="text-[#142B4A]">{d.department}:</strong> {d.recommendation}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Department Workload Chart */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-[#142B4A]">Department Workload & Backlog</h2>
          <span className="text-xs text-slate-500">Pending vs Resolved</span>
        </div>
        <div className="h-[240px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={deptStats} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
              <Tooltip />
              <Bar dataKey="pending" name="Pending" fill="#D97706" radius={[4, 4, 0, 0]} />
              <Bar dataKey="resolved" name="Resolved" fill="#16A34A" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Complaint Management Queue */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter complaints by ID, title, or street..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white">
            <option value="ALL">All statuses</option>
            {ALL_STATUSES.map((s: IssueStatus) => <option key={s} value={s}>{s}</option>)}
          </select>
          <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white">
            <option value="ALL">All departments</option>
            {departments.map((d) => <option key={d.departmentId} value={d.departmentId}>{d.name}</option>)}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <th className="py-3 px-4 font-semibold">Complaint</th>
                <th className="py-3 px-3 font-semibold">Category</th>
                <th className="py-3 px-3 font-semibold">Department</th>
                <th className="py-3 px-3 font-semibold">Severity</th>
                <th className="py-3 px-3 font-semibold">Status</th>
                <th className="py-3 px-3 font-semibold text-right">Supports</th>
                <th className="py-3 px-4 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredIssues.map((issue) => {
                const isRedAlert = isHighPriorityRedAlert(issue);
                return (
                <tr
                  key={issue.issueId}
                  className={`border-b transition-colors ${
                    isRedAlert
                      ? 'bg-red-50 border-red-200 hover:bg-red-100/70'
                      : 'border-slate-100 hover:bg-slate-50'
                  }`}
                >
                  <td className="py-3 px-4 max-w-[280px]">
                    <div className={`font-semibold truncate ${isRedAlert ? 'text-[#7F1D1D]' : 'text-[#142B4A]'}`}>{issue.title}</div>
                    <div className={`text-[11px] truncate ${isRedAlert ? 'text-red-900/70' : 'text-slate-500'}`}>{issue.address}, {issue.city}</div>
                  </td>
                  <td className="py-3 px-3 text-slate-700 whitespace-nowrap">{t.categories[issue.category]}</td>
                  <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                    {departments.find((d) => d.departmentId === issue.assignedDepartment)?.name || 'Unassigned'}
                  </td>
                  <td className={`py-3 px-3 font-semibold whitespace-nowrap ${severityColorClass(issue.severity)}`}>
                    {issue.severity === 'Critical' && <AlertTriangle className="w-3.5 h-3.5 inline mr-1 -mt-0.5" />}
                    {issue.severity}
                  </td>
                  <td className={`py-3 px-3 font-semibold whitespace-nowrap ${statusColorClass(issue.status)}`}>
                    {issue.status}
                  </td>
                  <td className={`py-3 px-3 text-right font-mono tabular-nums ${isRedAlert ? 'font-bold text-[#DC2626]' : 'text-[#142B4A]'}`}>{issue.likeCount}</td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onSelectIssue(issue)}
                      className={`px-3 py-1.5 rounded-md text-white font-medium ${
                        isRedAlert ? 'bg-[#DC2626] hover:bg-[#B91C1C]' : 'bg-[#2563EB] hover:bg-[#1D4ED8]'
                      }`}
                    >
                      Manage
                    </button>
                  </td>
                </tr>
                );
              })}
              {filteredIssues.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">{t.sections.noIssuesFound}</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
