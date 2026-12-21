import { useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Power,
  Search,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  AuditLogEntry,
  CityRecord,
  CivicIssue,
  DepartmentRecord,
  OfficerRecord,
} from '../../types';
import { createDepartmentRecord, upsertOfficerRecord } from '../../lib/firestoreService';
import {
  assignIssueToOfficer,
  setOfficerActiveState,
  updateDepartmentRecord,
} from '../../lib/adminService';
import { ConfirmDialog } from './ConfirmDialog';

interface Props {
  actorId: string;
  cities: CityRecord[];
  departments: DepartmentRecord[];
  officers: OfficerRecord[];
  issues: CivicIssue[];
  logs: AuditLogEntry[];
  dark: boolean;
  onReload: () => Promise<void>;
  onRefreshIssues: () => void;
  onToast: (msg: string) => void;
}

export function OfficersDeptsSection({
  actorId,
  cities,
  departments,
  officers,
  issues,
  logs,
  dark,
  onReload,
  onRefreshIssues,
  onToast,
}: Props) {
  const card = dark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-[#142B4A]';
  const input = dark
    ? 'bg-slate-800 border-slate-700 text-slate-100 placeholder:text-slate-500'
    : 'bg-white border-slate-300 text-slate-900';
  const muted = dark ? 'text-slate-400' : 'text-slate-500';
  const divider = dark ? 'divide-slate-800' : 'divide-slate-100';

  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');

  // Dept form
  const [editingDept, setEditingDept] = useState<DepartmentRecord | null>(null);
  const [deptName, setDeptName] = useState('');
  const [deptCode, setDeptCode] = useState('');
  const [deptCity, setDeptCity] = useState(cities[0]?.name || 'Pune');
  const [deptSla, setDeptSla] = useState(48);

  // Officer form
  const [editingOfficer, setEditingOfficer] = useState<OfficerRecord | null>(null);
  const [offUid, setOffUid] = useState('');
  const [offName, setOffName] = useState('');
  const [offDept, setOffDept] = useState(departments[0]?.departmentId || 'road-maintenance');
  const [offCity, setOffCity] = useState(cities[0]?.name || 'Pune');
  const [offRegion, setOffRegion] = useState('');
  const [offBadge, setOffBadge] = useState('');

  // Assignment state
  const [assignIssueId, setAssignIssueId] = useState('');
  const [assignOfficerUid, setAssignOfficerUid] = useState('');

  // Activity history modal/panel
  const [selectedOfficer, setSelectedOfficer] = useState<OfficerRecord | null>(null);

  // Confirm deactivate
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    action: () => Promise<void>;
    danger?: boolean;
  }>({ open: false, title: '', description: '', action: async () => {} });

  const openIssues = useMemo(
    () => issues.filter((i) => !['Resolved', 'Closed', 'Rejected'].includes(i.status)),
    [issues],
  );

  const officerStats = useMemo(() => {
    const map = new Map<string, { assigned: number; resolved: number; open: number }>();
    officers.forEach((o) => {
      const myIssues = issues.filter((i) => i.assignedOfficer === o.uid);
      const resolved = myIssues.filter((i) => i.status === 'Resolved' || i.status === 'Closed').length;
      const open = myIssues.filter((i) => !['Resolved', 'Closed', 'Rejected'].includes(i.status)).length;
      map.set(o.uid, { assigned: myIssues.length, resolved, open });
    });
    return map;
  }, [officers, issues]);

  const filteredOfficers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return officers;
    return officers.filter(
      (o) =>
        o.displayName.toLowerCase().includes(q) ||
        o.departmentId.toLowerCase().includes(q) ||
        (o.region || '').toLowerCase().includes(q) ||
        o.city.toLowerCase().includes(q),
    );
  }, [officers, search]);

  const selectedOfficerActivity = useMemo(() => {
    if (!selectedOfficer) return [];
    const uid = selectedOfficer.uid;
    return logs.filter(
      (l) => l.actorId === uid || (l.summary || '').toLowerCase().includes(selectedOfficer.displayName.toLowerCase()),
    );
  }, [selectedOfficer, logs]);

  const resetDeptForm = () => {
    setEditingDept(null);
    setDeptName('');
    setDeptCode('');
    setDeptSla(48);
  };

  const handleSaveDept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deptName.trim() || !deptCode.trim()) return;
    setBusy(true);
    try {
      if (editingDept) {
        await updateDepartmentRecord(
          {
            ...editingDept,
            name: deptName.trim(),
            code: deptCode.trim().toUpperCase(),
            city: deptCity || 'Pune',
            slaHours: Number(deptSla) || 48,
          },
          actorId,
        );
        onToast('Department updated.');
      } else {
        await createDepartmentRecord(
          {
            name: deptName.trim(),
            code: deptCode.trim().toUpperCase().slice(0, 12),
            city: deptCity || 'Pune',
            slaHours: Number(deptSla) || 48,
            active: true,
          },
          actorId,
        );
        onToast('Department created.');
      }
      resetDeptForm();
      await onReload();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to save department.');
    } finally {
      setBusy(false);
    }
  };

  const resetOfficerForm = () => {
    setEditingOfficer(null);
    setOffUid('');
    setOffName('');
    setOffRegion('');
    setOffBadge('');
  };

  const handleSaveOfficer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offUid.trim() || !offName.trim()) return;
    setBusy(true);
    try {
      await upsertOfficerRecord(
        {
          uid: offUid.trim(),
          displayName: offName.trim(),
          departmentId: offDept || departments[0]?.departmentId || 'public-works',
          city: offCity.trim() || 'Pune',
          region: offRegion.trim(),
          badgeNumber: offBadge.trim(),
          verified: editingOfficer ? editingOfficer.verified : true,
          active: editingOfficer ? editingOfficer.active !== false : true,
        },
        actorId,
      );
      onToast(editingOfficer ? 'Officer updated.' : 'Officer added & verified.');
      resetOfficerForm();
      await onReload();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to save officer.');
    } finally {
      setBusy(false);
    }
  };

  const handleAssignIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    const issue = openIssues.find((i) => i.issueId === assignIssueId);
    const officer = officers.find((o) => o.uid === assignOfficerUid);
    if (!issue || !officer) return;
    setBusy(true);
    try {
      await assignIssueToOfficer(issue, officer.uid, officer.displayName, officer.departmentId, actorId);
      onToast(`Assigned "${issue.title.slice(0, 40)}" to ${officer.displayName}.`);
      setAssignIssueId('');
      onRefreshIssues();
      await onReload();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to assign complaint.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Complaint Assignment Bar */}
      <div className={`rounded-xl border p-5 space-y-3 ${card}`}>
        <div className="flex items-center gap-2">
          <ClipboardList className="w-4 h-4 text-[#2563EB]" />
          <h2 className="font-display text-sm font-bold">Quick Complaint Assignment</h2>
        </div>
        <form onSubmit={handleAssignIssue} className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <select
            value={assignIssueId}
            onChange={(e) => setAssignIssueId(e.target.value)}
            required
            className={`md:col-span-5 px-3 py-2 text-xs rounded-lg border ${input}`}
          >
            <option value="">Select open complaint ({openIssues.length})…</option>
            {openIssues.map((i) => (
              <option key={i.issueId} value={i.issueId}>
                [{i.severity}] {i.title.slice(0, 52)} — {i.city}
              </option>
            ))}
          </select>
          <select
            value={assignOfficerUid}
            onChange={(e) => setAssignOfficerUid(e.target.value)}
            required
            className={`md:col-span-5 px-3 py-2 text-xs rounded-lg border ${input}`}
          >
            <option value="">Select active officer…</option>
            {officers
              .filter((o) => o.active !== false)
              .map((o) => (
                <option key={o.uid} value={o.uid}>
                  {o.displayName} ({o.departmentId}{o.region ? ` · ${o.region}` : ''})
                </option>
              ))}
          </select>
          <button
            type="submit"
            disabled={busy || !assignIssueId || !assignOfficerUid}
            className="md:col-span-2 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold disabled:opacity-50"
          >
            Assign
          </button>
        </form>
      </div>

      {/* Departments & Officer Forms */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Departments */}
        <div className={`lg:col-span-5 rounded-xl border p-5 space-y-4 ${card}`}>
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#0D9488]" />
              Departments ({departments.length})
            </h2>
            {editingDept && (
              <button type="button" onClick={resetDeptForm} className={`text-xs inline-flex items-center gap-1 ${muted}`}>
                <X className="w-3.5 h-3.5" /> Cancel
              </button>
            )}
          </div>
          <form onSubmit={handleSaveDept} className="space-y-2.5">
            <input
              value={deptName}
              onChange={(e) => setDeptName(e.target.value)}
              placeholder="Department name"
              required
              className={`w-full px-3 py-2 text-xs rounded-lg border ${input}`}
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                value={deptCode}
                onChange={(e) => setDeptCode(e.target.value)}
                placeholder="Code"
                required
                className={`px-3 py-2 text-xs rounded-lg border uppercase ${input}`}
              />
              <input
                value={deptCity}
                onChange={(e) => setDeptCity(e.target.value)}
                placeholder="City"
                className={`px-3 py-2 text-xs rounded-lg border ${input}`}
              />
              <input
                type="number"
                min={1}
                max={720}
                value={deptSla}
                onChange={(e) => setDeptSla(Number(e.target.value))}
                placeholder="SLA h"
                className={`px-3 py-2 text-xs rounded-lg border ${input}`}
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2 rounded-lg bg-[#0D9488] hover:bg-teal-700 text-white text-xs font-semibold disabled:opacity-50"
            >
              {editingDept ? 'Save Department Changes' : 'Create Department'}
            </button>
          </form>

          <ul className={`divide-y max-h-[300px] overflow-y-auto ${divider}`}>
            {departments.length === 0 ? (
              <li className={`py-4 text-xs ${muted}`}>No departments created yet.</li>
            ) : (
              departments.map((d) => {
                const count = issues.filter((i) => i.assignedDepartment === d.departmentId).length;
                return (
                  <li key={d.departmentId} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <strong className="truncate">{d.name}</strong>
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                            d.active ? 'bg-emerald-500/15 text-emerald-500' : 'bg-slate-500/15 text-slate-400'
                          }`}
                        >
                          {d.active ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      <div className={`text-[11px] font-mono ${muted}`}>
                        {d.code} · {d.slaHours}h SLA · {count} complaints
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={`Edit ${d.name}`}
                        onClick={() => {
                          setEditingDept(d);
                          setDeptName(d.name);
                          setDeptCode(d.code);
                          setDeptCity(d.city || 'Pune');
                          setDeptSla(d.slaHours);
                        }}
                        className={`p-1.5 rounded-lg ${dark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`${d.active ? 'Deactivate' : 'Activate'} ${d.name}`}
                        onClick={() =>
                          setConfirmState({
                            open: true,
                            title: `${d.active ? 'Deactivate' : 'Activate'} ${d.name}?`,
                            description: d.active
                              ? 'New complaints will stop routing to this department until reactivated.'
                              : 'This department will become active for complaint assignment again.',
                            danger: d.active,
                            action: async () => {
                              await updateDepartmentRecord({ ...d, active: !d.active }, actorId);
                              onToast(`Department ${d.active ? 'deactivated' : 'activated'}.`);
                              await onReload();
                            },
                          })
                        }
                        className={`p-1.5 rounded-lg ${dark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'} ${d.active ? 'text-amber-500' : 'text-emerald-500'}`}
                      >
                        <Power className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })
            )}
          </ul>
        </div>

        {/* Officer Management */}
        <div className={`lg:col-span-7 rounded-xl border p-5 space-y-4 ${card}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-[#2563EB]" />
              Municipal Officers ({officers.length})
            </h2>
            {editingOfficer && (
              <button type="button" onClick={resetOfficerForm} className={`text-xs inline-flex items-center gap-1 ${muted}`}>
                <X className="w-3.5 h-3.5" /> Cancel Edit
              </button>
            )}
          </div>

          <form onSubmit={handleSaveOfficer} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            <input
              value={offUid}
              onChange={(e) => setOffUid(e.target.value)}
              placeholder="Firebase Auth UID"
              required
              disabled={Boolean(editingOfficer)}
              className={`px-3 py-2 text-xs rounded-lg border font-mono disabled:opacity-60 ${input}`}
            />
            <input
              value={offName}
              onChange={(e) => setOffName(e.target.value)}
              placeholder="Officer full name"
              required
              className={`px-3 py-2 text-xs rounded-lg border ${input}`}
            />
            <select
              value={offDept}
              onChange={(e) => setOffDept(e.target.value)}
              className={`px-3 py-2 text-xs rounded-lg border ${input}`}
            >
              {departments.map((d) => (
                <option key={d.departmentId} value={d.departmentId}>{d.name}</option>
              ))}
            </select>
            <input
              value={offCity}
              onChange={(e) => setOffCity(e.target.value)}
              placeholder="Assigned city"
              required
              className={`px-3 py-2 text-xs rounded-lg border ${input}`}
            />
            <input
              value={offRegion}
              onChange={(e) => setOffRegion(e.target.value)}
              placeholder="Ward / Region (e.g. Zone North)"
              className={`px-3 py-2 text-xs rounded-lg border ${input}`}
            />
            <input
              value={offBadge}
              onChange={(e) => setOffBadge(e.target.value)}
              placeholder="Badge #"
              className={`px-3 py-2 text-xs rounded-lg border ${input}`}
            />
            <button
              type="submit"
              disabled={busy}
              className="sm:col-span-2 lg:col-span-3 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold disabled:opacity-50"
            >
              <UserPlus className="w-3.5 h-3.5" />
              {editingOfficer ? 'Save Officer Changes' : 'Add & Verify Officer'}
            </button>
          </form>

          <div className="relative">
            <Search className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ${muted}`} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search officers by name, department, city, or region…"
              className={`w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border ${input}`}
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className={`border-b ${dark ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-500'}`}>
                  <th className="py-2 pr-3 font-semibold">Officer</th>
                  <th className="py-2 pr-3 font-semibold">Dept / Region</th>
                  <th className="py-2 pr-3 font-semibold text-right">Assigned</th>
                  <th className="py-2 pr-3 font-semibold text-right">Resolved</th>
                  <th className="py-2 pr-3 font-semibold">Status</th>
                  <th className="py-2 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${divider}`}>
                {filteredOfficers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className={`py-6 text-center ${muted}`}>No officers match your filter.</td>
                  </tr>
                ) : (
                  filteredOfficers.map((o) => {
                    const st = officerStats.get(o.uid) || { assigned: 0, resolved: 0, open: 0 };
                    const active = o.active !== false;
                    return (
                      <tr key={o.uid} className={dark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50'}>
                        <td className="py-2.5 pr-3">
                          <div className="font-semibold">{o.displayName}</div>
                          <div className={`text-[11px] font-mono ${muted}`}>{o.badgeNumber || o.uid.slice(0, 10)}</div>
                        </td>
                        <td className="py-2.5 pr-3">
                          <div>{o.departmentId}</div>
                          <div className={`text-[11px] ${muted}`}>{o.city}{o.region ? ` · ${o.region}` : ''}</div>
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{st.assigned}</td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-emerald-500">{st.resolved}</td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded ${
                              active ? 'bg-emerald-500/15 text-emerald-500' : 'bg-red-500/15 text-red-500'
                            }`}
                          >
                            {active ? <CheckCircle2 className="w-3 h-3" /> : <Power className="w-3 h-3" />}
                            {active ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap space-x-1">
                          <button
                            type="button"
                            onClick={() => setSelectedOfficer(o)}
                            className={`px-2 py-1 rounded text-[11px] font-medium border ${
                              dark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            History
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingOfficer(o);
                              setOffUid(o.uid);
                              setOffName(o.displayName);
                              setOffDept(o.departmentId);
                              setOffCity(o.city);
                              setOffRegion(o.region || '');
                              setOffBadge(o.badgeNumber || '');
                            }}
                            aria-label={`Edit ${o.displayName}`}
                            className={`p-1.5 rounded align-middle ${dark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmState({
                                open: true,
                                title: `${active ? 'Deactivate' : 'Reactivate'} ${o.displayName}?`,
                                description: active
                                  ? 'This officer will lose active dispatch status and cannot be assigned new complaints.'
                                  : 'This officer will be reinstated for municipal issue assignment.',
                                danger: active,
                                action: async () => {
                                  await setOfficerActiveState(o.uid, !active, actorId);
                                  onToast(`Officer ${active ? 'deactivated' : 'reactivated'}.`);
                                  await onReload();
                                },
                              })
                            }
                            aria-label={`${active ? 'Deactivate' : 'Activate'} ${o.displayName}`}
                            className={`p-1.5 rounded align-middle ${dark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'} ${active ? 'text-red-500' : 'text-emerald-500'}`}
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Officer Activity Drawer/Panel */}
      {selectedOfficer && (
        <div className={`rounded-xl border p-5 space-y-3 ${card}`}>
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-sm font-bold">
                Activity History — {selectedOfficer.displayName}
              </h3>
              <p className={`text-[11px] font-mono ${muted}`}>
                UID: {selectedOfficer.uid} · {selectedOfficer.departmentId}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedOfficer(null)}
              className={`p-1.5 rounded-lg ${dark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {selectedOfficerActivity.length === 0 ? (
            <p className={`text-xs ${muted}`}>No audited actions recorded for this officer yet.</p>
          ) : (
            <ul className={`divide-y text-xs max-h-[220px] overflow-y-auto ${divider}`}>
              {selectedOfficerActivity.map((log) => (
                <li key={log.logId} className="py-2 flex items-start justify-between gap-3">
                  <div>
                    <strong className="font-mono text-[11px] text-[#2563EB]">{log.action}</strong>
                    <p className={muted}>{log.summary}</p>
                  </div>
                  <span className={`font-mono text-[10px] whitespace-nowrap ${muted}`}>
                    {new Date(log.timestampMs).toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <ConfirmDialog
        open={confirmState.open}
        title={confirmState.title}
        description={confirmState.description}
        danger={confirmState.danger}
        dark={dark}
        onCancel={() => setConfirmState((s) => ({ ...s, open: false }))}
        onConfirm={async () => {
          const fn = confirmState.action;
          setConfirmState((s) => ({ ...s, open: false }));
          setBusy(true);
          try {
            await fn();
          } catch (err) {
            onToast(err instanceof Error ? err.message : 'Action failed.');
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}
