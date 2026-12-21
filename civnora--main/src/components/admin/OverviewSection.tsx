import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertOctagon,
  Clock,
  FileText,
  Siren,
  Users,
} from 'lucide-react';
import {
  AuditLogEntry,
  CivicIssue,
  DepartmentRecord,
  EmergencyAlert,
  IssueCategory,
  SlaPolicy,
} from '../../types';
import { evaluateIssueSla } from '../../lib/adminService';

interface Props {
  issues: CivicIssue[];
  totalCitizens: number;
  departments: DepartmentRecord[];
  emergencies: EmergencyAlert[];
  logs: AuditLogEntry[];
  slaPolicies: Record<IssueCategory, SlaPolicy>;
  dark: boolean;
  onJumpToEmergencies: () => void;
  onJumpToSla: () => void;
}

export function OverviewSection({
  issues,
  totalCitizens,
  departments,
  emergencies,
  logs,
  slaPolicies,
  dark,
  onJumpToEmergencies,
  onJumpToSla,
}: Props) {
  const card = dark
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-[#142B4A]';
  const muted = dark ? 'text-slate-400' : 'text-slate-500';
  const axisColor = dark ? '#94A3B8' : '#475569';
  const gridColor = dark ? '#1E293B' : '#E2E8F0';

  const stats = useMemo(() => {
    const total = issues.length;
    const pending = issues.filter((i) =>
      ['Submitted', 'Under Review', 'Verified', 'Reopened'].includes(i.status),
    ).length;
    const inProgress = issues.filter((i) =>
      ['Assigned', 'Work in Progress'].includes(i.status),
    ).length;
    const resolved = issues.filter((i) =>
      ['Resolved', 'Closed'].includes(i.status),
    ).length;
    const rejected = issues.filter((i) => i.status === 'Rejected').length;

    const resolvedWithTime = issues.filter(
      (i) => (i.status === 'Resolved' || i.status === 'Closed') && i.resolvedAtMs && i.resolvedAtMs >= i.createdAtMs,
    );
    const avgResolutionHours =
      resolvedWithTime.length > 0
        ? resolvedWithTime.reduce((sum, i) => sum + ((i.resolvedAtMs! - i.createdAtMs) / 3_600_000), 0) /
          resolvedWithTime.length
        : 0;

    const overdueCount = issues.filter(
      (i) => evaluateIssueSla(i, slaPolicies).status === 'overdue',
    ).length;

    const statusPie = [
      { name: 'Pending', value: pending, color: '#D97706' },
      { name: 'In Progress', value: inProgress, color: '#2563EB' },
      { name: 'Resolved', value: resolved, color: '#16A34A' },
      { name: 'Rejected', value: rejected, color: '#64748B' },
    ].filter((s) => s.value > 0);

    const deptPerf = departments.map((dept) => {
      const deptIssues = issues.filter((i) => i.assignedDepartment === dept.departmentId);
      const deptResolved = deptIssues.filter((i) => i.status === 'Resolved' || i.status === 'Closed').length;
      const deptOverdue = deptIssues.filter((i) => evaluateIssueSla(i, slaPolicies).status === 'overdue').length;
      return {
        name: dept.code || dept.name.slice(0, 8),
        fullName: dept.name,
        total: deptIssues.length,
        resolved: deptResolved,
        overdue: deptOverdue,
        rate: deptIssues.length > 0 ? Math.round((deptResolved / deptIssues.length) * 100) : 0,
      };
    });

    const activeEmergencies = emergencies.filter((e) => e.status !== 'Resolved');

    return {
      total,
      pending,
      inProgress,
      resolved,
      rejected,
      avgResolutionHours,
      overdueCount,
      statusPie,
      deptPerf,
      activeEmergencies,
    };
  }, [issues, departments, emergencies, slaPolicies]);

  return (
    <div className="space-y-6">
      {/* Active Emergency Alert Banner */}
      {stats.activeEmergencies.length > 0 && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Siren className="w-5 h-5 text-red-500 shrink-0 animate-pulse" />
            <div className="text-xs">
              <div className="font-bold text-red-500">
                {stats.activeEmergencies.length} Active Emergency Alert{stats.activeEmergencies.length > 1 ? 's' : ''}
              </div>
              <div className={dark ? 'text-red-200/80' : 'text-red-900/80'}>
                {stats.activeEmergencies.slice(0, 2).map((e) => `${e.title} (${e.severity})`).join(' · ')}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onJumpToEmergencies}
            className="px-3.5 py-1.5 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white text-xs font-semibold"
          >
            Manage Alerts
          </button>
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: 'Registered Citizens', value: totalCitizens, icon: Users, accent: 'text-[#2563EB]' },
          { label: 'Total Complaints', value: stats.total, icon: FileText, accent: dark ? 'text-slate-100' : 'text-[#142B4A]' },
          { label: 'Avg Resolution Time', value: stats.avgResolutionHours > 0 ? `${stats.avgResolutionHours.toFixed(1)}h` : '—', icon: Clock, accent: 'text-[#0D9488]' },
          { label: 'SLA Overdue Open', value: stats.overdueCount, icon: AlertOctagon, accent: stats.overdueCount > 0 ? 'text-[#DC2626]' : 'text-[#16A34A]', onClick: onJumpToSla },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={kpi.onClick}
              disabled={!kpi.onClick}
              className={`text-left rounded-xl border p-4 transition-colors ${card} ${kpi.onClick ? 'hover:border-red-400 cursor-pointer' : 'cursor-default'}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-medium ${muted}`}>{kpi.label}</span>
                <Icon className={`w-4 h-4 ${kpi.accent}`} />
              </div>
              <div className={`mt-2 font-mono text-2xl sm:text-3xl font-bold tabular-nums ${kpi.accent}`}>
                {kpi.value}
              </div>
            </button>
          );
        })}
      </div>

      {/* Complaint Lifecycle Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {[
          { label: 'Pending Review', value: stats.pending, color: 'bg-amber-500', text: 'text-amber-500' },
          { label: 'In Progress', value: stats.inProgress, color: 'bg-blue-500', text: 'text-blue-500' },
          { label: 'Resolved / Closed', value: stats.resolved, color: 'bg-emerald-500', text: 'text-emerald-500' },
          { label: 'Rejected', value: stats.rejected, color: 'bg-slate-400', text: muted },
        ].map((item) => {
          const pct = stats.total > 0 ? Math.round((item.value / stats.total) * 100) : 0;
          return (
            <div key={item.label} className={`rounded-xl border p-4 space-y-2 ${card}`}>
              <div className="flex items-center justify-between text-xs">
                <span className={muted}>{item.label}</span>
                <span className={`font-mono font-semibold ${item.text}`}>{pct}%</span>
              </div>
              <div className="font-mono text-xl font-bold tabular-nums">{item.value}</div>
              <div className={`h-1.5 rounded-full overflow-hidden ${dark ? 'bg-slate-800' : 'bg-slate-100'}`}>
                <div className={`h-full ${item.color}`} style={{ width: `${pct}%` }} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className={`lg:col-span-7 rounded-xl border p-5 space-y-3 ${card}`}>
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold">Department Performance</h3>
            <span className={`text-[11px] ${muted}`}>Assigned vs Resolved vs Overdue</span>
          </div>
          {stats.deptPerf.length === 0 ? (
            <p className={`text-xs py-12 text-center ${muted}`}>No department records yet.</p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.deptPerf}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: axisColor }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: axisColor }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: dark ? '#0F172A' : '#FFFFFF',
                      borderColor: dark ? '#334155' : '#E2E8F0',
                      color: dark ? '#F1F5F9' : '#142B4A',
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="total" name="Assigned" fill="#2563EB" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="resolved" name="Resolved" fill="#16A34A" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="overdue" name="Overdue" fill="#DC2626" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className={`lg:col-span-5 rounded-xl border p-5 space-y-3 ${card}`}>
          <h3 className="font-display text-sm font-bold">Status Distribution</h3>
          {stats.statusPie.length === 0 ? (
            <p className={`text-xs py-12 text-center ${muted}`}>No live complaints reported yet.</p>
          ) : (
            <div className="h-64 flex flex-col items-center justify-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={stats.statusPie}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={52}
                    outerRadius={82}
                    paddingAngle={2}
                  >
                    {stats.statusPie.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex flex-wrap justify-center gap-3 text-[11px] pt-1">
                {stats.statusPie.map((s) => (
                  <span key={s.name} className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                    {s.name}: <strong>{s.value}</strong>
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Recent Platform Activity */}
      <div className={`rounded-xl border p-5 space-y-3 ${card}`}>
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-bold flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#0D9488]" />
            Recent Platform Activity
          </h3>
          <span className={`font-mono text-[11px] ${muted}`}>Latest {Math.min(logs.length, 10)} events</span>
        </div>
        {logs.length === 0 ? (
          <p className={`text-xs ${muted}`}>Privileged admin and officer actions will stream here automatically.</p>
        ) : (
          <ul className={`divide-y ${dark ? 'divide-slate-800' : 'divide-slate-100'} text-xs max-h-64 overflow-y-auto`}>
            {logs.slice(0, 10).map((log) => (
              <li key={log.logId} className="py-2.5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <span className="font-mono text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-500/15 text-[#2563EB] mr-2">
                    {log.action}
                  </span>
                  <span className={dark ? 'text-slate-200' : 'text-slate-700'}>{log.summary}</span>
                </div>
                <span className={`font-mono text-[11px] shrink-0 ${muted}`}>
                  {new Date(log.timestampMs).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
