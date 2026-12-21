import { useEffect, useMemo, useState } from 'react';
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
  Building2,
  Flag,
  History,
  MessageSquareHeart,
  Settings,
  Shield,
  SlidersHorizontal,
  Star,
  Trash2,
  UserCheck,
} from 'lucide-react';
import {
  AuditLogEntry,
  CityRecord,
  CivicIssue,
  DepartmentRecord,
  FeedbackRecord,
  FeedbackStatus,
  ModerationReport,
  OfficerRecord,
  RankingWeights,
  UserProfile,
} from '../types';
import {
  createCityRecord,
  createDepartmentRecord,
  deleteAllDemoIssues,
  deleteIssueAsAdmin,
  fetchAdminData,
  fetchAllFeedback,
  saveRankingWeights,
  updateFeedbackStatus,
  updateModerationReportStatus,
  upsertOfficerRecord,
} from '../lib/firestoreService';

interface Props {
  user: UserProfile;
  issues: CivicIssue[];
  weights: RankingWeights;
  onWeightsUpdated: (w: RankingWeights) => void;
  onRefresh: () => void;
  onToast: (msg: string) => void;
}

export function AdminDashboard({
  user,
  issues,
  weights,
  onWeightsUpdated,
  onRefresh,
  onToast,
}: Props) {
  const [cities, setCities] = useState<CityRecord[]>([]);
  const [departments, setDepartments] = useState<DepartmentRecord[]>([]);
  const [officers, setOfficers] = useState<OfficerRecord[]>([]);
  const [reports, setReports] = useState<ModerationReport[]>([]);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [feedbackList, setFeedbackList] = useState<FeedbackRecord[]>([]);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [statusDrafts, setStatusDrafts] = useState<Record<string, FeedbackStatus>>({});

  const [draftWeights, setDraftWeights] = useState<RankingWeights>(weights);
  const [cityName, setCityName] = useState('');
  const [cityState, setCityState] = useState('');
  const [cityCountry, setCityCountry] = useState('India');

  const [deptName, setDeptName] = useState('');
  const [deptCode, setDeptCode] = useState('');
  const [deptSla, setDeptSla] = useState(48);

  const [offUid, setOffUid] = useState('');
  const [offName, setOffName] = useState('');
  const [offDept, setOffDept] = useState('road-maintenance');
  const [offCity, setOffCity] = useState('Pune');
  const [offBadge, setOffBadge] = useState('');

  const [busy, setBusy] = useState(false);

  const loadAll = async () => {
    const [data, fb] = await Promise.all([fetchAdminData(), fetchAllFeedback()]);
    setCities(data.cities);
    setDepartments(data.departments);
    setOfficers(data.officers);
    setReports(data.reports);
    setLogs(data.auditLogs);
    setFeedbackList(fb);
    const nextReplies: Record<string, string> = {};
    const nextStatuses: Record<string, FeedbackStatus> = {};
    fb.forEach((item) => {
      nextReplies[item.feedbackId] = item.adminReply || '';
      nextStatuses[item.feedbackId] = item.status;
    });
    setReplyDrafts(nextReplies);
    setStatusDrafts(nextStatuses);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSaveWeights = async () => {
    setBusy(true);
    try {
      await saveRankingWeights(draftWeights, user.uid);
      onWeightsUpdated(draftWeights);
      onToast('Smart Ranking weights saved to Firestore.');
      loadAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to save weights.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddCity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cityName.trim() || !cityState.trim()) return;
    setBusy(true);
    try {
      await createCityRecord(
        {
          name: cityName.trim(),
          state: cityState.trim(),
          country: cityCountry.trim() || 'India',
          latitude: 18.5204,
          longitude: 73.8567,
          active: true,
        },
        user.uid,
      );
      setCityName('');
      setCityState('');
      onToast('City added.');
      loadAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to add city.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddDept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deptName.trim() || !deptCode.trim()) return;
    setBusy(true);
    try {
      await createDepartmentRecord(
        {
          name: deptName.trim(),
          code: deptCode.trim().toUpperCase().slice(0, 12),
          city: offCity || 'Pune',
          slaHours: Number(deptSla) || 48,
          active: true,
        },
        user.uid,
      );
      setDeptName('');
      setDeptCode('');
      onToast('Department created.');
      loadAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to add department.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOfficer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offUid.trim() || !offName.trim()) return;
    setBusy(true);
    try {
      await upsertOfficerRecord(
        {
          uid: offUid.trim(),
          displayName: offName.trim(),
          departmentId: offDept,
          city: offCity,
          badgeNumber: offBadge.trim(),
          verified: true,
        },
        user.uid,
      );
      setOffUid('');
      setOffName('');
      setOffBadge('');
      onToast('Municipal officer verified.');
      loadAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to verify officer.');
    } finally {
      setBusy(false);
    }
  };

  const demoIds = useMemo(
    () => issues.filter((i) => i.isDemo).map((i) => i.issueId),
    [issues],
  );
  const demoCount = demoIds.length;

  const handleDeleteDemoIssues = async () => {
    setBusy(true);
    try {
      const removed = await deleteAllDemoIssues(user.uid, demoIds);
      onToast(
        removed > 0
          ? `Removed ${removed} sample issues from Firestore.`
          : 'No sample issues found in Firestore.',
      );
      onRefresh();
      loadAll();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to remove sample issues.');
    } finally {
      setBusy(false);
    }
  };

  const overview = useMemo(() => {
    const total = issues.length;
    const resolved = issues.filter((i) => i.status === 'Resolved' || i.status === 'Closed').length;
    const criticalOpen = issues.filter(
      (i) => (i.severity === 'Critical' || i.isEmergency) && i.status !== 'Resolved' && i.status !== 'Closed' && i.status !== 'Rejected',
    ).length;
    const inProgress = issues.filter((i) => i.status === 'Work in Progress' || i.status === 'Assigned').length;
    const resolutionRate = total > 0 ? Math.round((resolved / total) * 100) : 0;

    const categoryMap = new Map<string, number>();
    issues.forEach((i) => {
      categoryMap.set(i.category, (categoryMap.get(i.category) || 0) + 1);
    });
    const categoryData = Array.from(categoryMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    const statusData = [
      { name: 'Pending', value: issues.filter((i) => i.status === 'Submitted' || i.status === 'Reopened').length, color: '#D97706' },
      { name: 'Review / Verified', value: issues.filter((i) => i.status === 'Under Review' || i.status === 'Verified').length, color: '#2563EB' },
      { name: 'In Progress', value: inProgress, color: '#EA580C' },
      { name: 'Resolved', value: resolved, color: '#16A34A' },
    ].filter((s) => s.value > 0);

    return { total, resolved, criticalOpen, resolutionRate, categoryData, statusData };
  }, [issues]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#142B4A] flex items-center gap-2">
            <Shield className="w-6 h-6 text-[#142B4A]" />
            Admin Dashboard
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">Platform analytics, ranking weights, regions, departments, officer verification, moderation, and audit logs.</p>
        </div>
        {demoCount > 0 && (
          <button
            type="button"
            disabled={busy}
            onClick={handleDeleteDemoIssues}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white text-xs font-semibold disabled:opacity-60"
          >
            <Trash2 className="w-4 h-4" />
            Remove Sample Issues ({demoCount})
          </button>
        )}
      </div>

      {/* Executive KPI Overview */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Platform Reports', value: overview.total, color: 'text-[#142B4A]' },
          { label: 'Critical Open Hazards', value: overview.criticalOpen, color: 'text-[#DC2626]' },
          { label: 'Resolution Rate', value: `${overview.resolutionRate}%`, color: 'text-[#16A34A]' },
          { label: 'Verified Officers', value: officers.length, color: 'text-[#2563EB]' },
        ].map((k) => (
          <div key={k.label} className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="text-xs font-medium text-slate-500">{k.label}</div>
            <div className={`mt-1.5 font-mono text-3xl font-bold tabular-nums ${k.color}`}>{k.value}</div>
          </div>
        ))}
      </div>

      {/* Platform Analytics Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-[#142B4A]">Complaints by Category</h2>
            <span className="text-xs text-slate-400 tabular-nums">{overview.total} total</span>
          </div>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={overview.categoryData} margin={{ top: 6, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="count" name="Reports" fill="#2563EB" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-[#142B4A]">Workflow Status Breakdown</h2>
            <span className="text-xs text-slate-400">Active & Closed</span>
          </div>
          <div className="h-[180px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={overview.statusData} dataKey="value" nameKey="name" innerRadius={48} outerRadius={74} paddingAngle={2}>
                  {overview.statusData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap justify-center gap-3 text-[11px] text-slate-600">
            {overview.statusData.map((s) => (
              <span key={s.name} className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                {s.name} ({s.value})
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Ranking Weights Configuration */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-base font-bold text-[#142B4A] flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#2563EB]" />
            Smart Ranking Algorithm Weights
          </h2>
          <button
            type="button"
            disabled={busy}
            onClick={handleSaveWeights}
            className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold"
          >
            Save Weights
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[
            { key: 'supportWeight' as const, label: 'Community Support' },
            { key: 'severityWeight' as const, label: 'Issue Severity' },
            { key: 'recencyWeight' as const, label: 'Recency' },
            { key: 'impactWeight' as const, label: 'Verified Impact' },
          ].map((item) => (
            <div key={item.key} className="space-y-1.5">
              <div className="flex justify-between text-xs text-slate-700 font-medium">
                <span>{item.label}</span>
                <span className="font-mono tabular-nums">{Math.round(draftWeights[item.key] * 100)}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={draftWeights[item.key]}
                onChange={(e) =>
                  setDraftWeights((prev) => ({ ...prev, [item.key]: Number(e.target.value) }))
                }
                className="w-full accent-[#2563EB]"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Cities, Departments, Officer Verification */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="font-display text-sm font-bold text-[#142B4A] flex items-center gap-2">
            <Settings className="w-4 h-4 text-[#0D9488]" />
            Managed Cities ({cities.length})
          </h2>
          <form onSubmit={handleAddCity} className="space-y-2">
            <input value={cityName} onChange={(e) => setCityName(e.target.value)} placeholder="City name" required className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg" />
            <div className="grid grid-cols-2 gap-2">
              <input value={cityState} onChange={(e) => setCityState(e.target.value)} placeholder="State / Region" required className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg" />
              <input value={cityCountry} onChange={(e) => setCityCountry(e.target.value)} placeholder="Country" required className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg" />
            </div>
            <button type="submit" disabled={busy} className="w-full py-1.5 rounded-lg bg-[#142B4A] text-white text-xs font-semibold">Add City</button>
          </form>
          <ul className="divide-y divide-slate-100 text-xs">
            {cities.map((c) => (
              <li key={c.cityId} className="py-2 flex justify-between">
                <strong className="text-[#142B4A]">{c.name}</strong>
                <span className="text-slate-500">{c.state}, {c.country}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="font-display text-sm font-bold text-[#142B4A] flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#2563EB]" />
            Departments ({departments.length})
          </h2>
          <form onSubmit={handleAddDept} className="space-y-2">
            <input value={deptName} onChange={(e) => setDeptName(e.target.value)} placeholder="Department name" required className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg" />
            <div className="grid grid-cols-2 gap-2">
              <input value={deptCode} onChange={(e) => setDeptCode(e.target.value)} placeholder="Code (e.g. PWD)" required className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg" />
              <input type="number" min={1} max={720} value={deptSla} onChange={(e) => setDeptSla(Number(e.target.value))} placeholder="SLA hours" className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg" />
            </div>
            <button type="submit" disabled={busy} className="w-full py-1.5 rounded-lg bg-[#142B4A] text-white text-xs font-semibold">Add Department</button>
          </form>
          <ul className="divide-y divide-slate-100 text-xs">
            {departments.map((d) => (
              <li key={d.departmentId} className="py-2 flex justify-between">
                <strong className="text-[#142B4A]">{d.name}</strong>
                <span className="font-mono text-slate-500">{d.code} · {d.slaHours}h SLA</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h2 className="font-display text-sm font-bold text-[#142B4A] flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-[#0D9488]" />
            Verify Municipal Officer ({officers.length})
          </h2>
          <form onSubmit={handleVerifyOfficer} className="space-y-2">
            <input value={offUid} onChange={(e) => setOffUid(e.target.value)} placeholder="Firebase Auth UID" required className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg font-mono" />
            <input value={offName} onChange={(e) => setOffName(e.target.value)} placeholder="Officer full name" required className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg" />
            <div className="grid grid-cols-2 gap-2">
              <select value={offDept} onChange={(e) => setOffDept(e.target.value)} className="px-2 py-1.5 text-xs border border-slate-300 rounded-lg bg-white">
                {departments.map((d) => <option key={d.departmentId} value={d.departmentId}>{d.name}</option>)}
              </select>
              <input value={offBadge} onChange={(e) => setOffBadge(e.target.value)} placeholder="Badge #" className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg" />
            </div>
            <input value={offCity} onChange={(e) => setOffCity(e.target.value)} placeholder="Assigned city" required className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg" />
            <button type="submit" disabled={busy} className="w-full py-1.5 rounded-lg bg-[#142B4A] text-white text-xs font-semibold">Grant Officer Role</button>
          </form>
          <ul className="divide-y divide-slate-100 text-xs">
            {officers.map((o) => (
              <li key={o.uid} className="py-2 flex justify-between">
                <strong className="text-[#142B4A]">{o.displayName}</strong>
                <span className="text-slate-500">{o.departmentId}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Moderation Queue & Audit Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="font-display text-sm font-bold text-[#142B4A] flex items-center gap-2">
            <Flag className="w-4 h-4 text-[#DC2626]" />
            Moderation Queue ({reports.length})
          </h2>
          {reports.length === 0 ? (
            <p className="text-xs text-slate-500">No suspicious complaint flags pending review.</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-xs">
              {reports.map((r) => (
                <li key={r.reportId} className="py-2.5 space-y-1.5">
                  <div className="flex justify-between">
                    <span className="font-mono text-slate-500">{r.issueId}</span>
                    <span className="font-semibold text-[#142B4A]">{r.status}</span>
                  </div>
                  <p className="text-slate-700">{r.reason}</p>
                  {r.status === 'Open' && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await updateModerationReportStatus(r.reportId, 'Dismissed');
                          onToast('Report dismissed.');
                          loadAll();
                        }}
                        className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium"
                      >
                        Dismiss
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await updateModerationReportStatus(r.reportId, 'Reviewed');
                          await deleteIssueAsAdmin(r.issueId, user.uid);
                          onToast('Flagged issue removed.');
                          onRefresh();
                          loadAll();
                        }}
                        className="px-2.5 py-1 rounded bg-[#DC2626] text-white font-medium"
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

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="font-display text-sm font-bold text-[#142B4A] flex items-center gap-2">
            <History className="w-4 h-4 text-[#2563EB]" />
            Administrative Audit Logs ({logs.length})
          </h2>
          {logs.length === 0 ? (
            <p className="text-xs text-slate-500">Privileged actions will be logged here automatically.</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-xs max-h-[260px] overflow-y-auto">
              {logs.map((l) => (
                <li key={l.logId} className="py-2 flex items-start justify-between gap-3">
                  <div>
                    <strong className="text-[#142B4A]">{l.action}</strong>
                    <p className="text-slate-600">{l.summary}</p>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400 whitespace-nowrap">
                    {new Date(l.timestampMs).toLocaleDateString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Citizen Feedback Review */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-sm font-bold text-[#142B4A] flex items-center gap-2">
            <MessageSquareHeart className="w-4 h-4 text-[#0D9488]" />
            Citizen Feedback ({feedbackList.length})
          </h2>
          {feedbackList.length > 0 && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
              Avg {(feedbackList.reduce((sum, f) => sum + f.rating, 0) / feedbackList.length).toFixed(1)} / 5
            </span>
          )}
        </div>
        {feedbackList.length === 0 ? (
          <p className="text-xs text-slate-500">No citizen feedback submitted yet.</p>
        ) : (
          <ul className="space-y-3 max-h-[380px] overflow-y-auto pr-1">
            {feedbackList.map((fb) => (
              <li key={fb.feedbackId} className="rounded-lg border border-slate-200 p-3.5 space-y-2 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#142B4A]">{fb.subject}</div>
                    <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] text-slate-500">
                      <span className="font-medium text-slate-700">{fb.authorName}</span>
                      <span className="capitalize">· {fb.category}</span>
                      <span className="inline-flex items-center gap-0.5 text-amber-500">
                        · {fb.rating}
                        <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                      </span>
                      <span className="font-mono text-slate-400">
                        · {new Date(fb.createdAtMs).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                  <select
                    value={statusDrafts[fb.feedbackId] || fb.status}
                    onChange={(e) =>
                      setStatusDrafts((prev) => ({
                        ...prev,
                        [fb.feedbackId]: e.target.value as FeedbackStatus,
                      }))
                    }
                    className="px-2 py-1 text-[11px] font-medium border border-slate-300 rounded-md bg-white"
                  >
                    <option value="New">New</option>
                    <option value="Reviewed">Reviewed</option>
                    <option value="Planned">Planned</option>
                    <option value="Resolved">Resolved</option>
                  </select>
                </div>
                <p className="text-slate-600 leading-relaxed whitespace-pre-wrap">{fb.message}</p>
                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <input
                    type="text"
                    maxLength={600}
                    value={replyDrafts[fb.feedbackId] ?? ''}
                    onChange={(e) =>
                      setReplyDrafts((prev) => ({ ...prev, [fb.feedbackId]: e.target.value }))
                    }
                    placeholder="Optional response visible to the citizen…"
                    className="flex-1 px-2.5 py-1.5 text-xs border border-slate-300 rounded-md"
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
                          replyDrafts[fb.feedbackId] || '',
                          user.uid,
                        );
                        onToast('Feedback updated.');
                        await loadAll();
                      } catch (err) {
                        onToast(err instanceof Error ? err.message : 'Unable to update feedback.');
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-md bg-[#0D9488] hover:bg-teal-700 text-white text-xs font-semibold whitespace-nowrap disabled:opacity-60"
                  >
                    Save Response
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Quick Issue Oversight Summary */}
      <div className="text-xs text-slate-500">
        Monitoring {issues.length} active/archived complaints across {cities.length} cities and {departments.length} municipal departments.
      </div>
    </div>
  );
}
