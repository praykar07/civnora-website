import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  History,
  Info,
  KeyRound,
  Lock,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  ADMIN_ROLE_LABELS,
  AdminRoleAssignment,
  AdminSubRole,
  AuditLogEntry,
  DepartmentRecord,
} from '../../types';
import { deleteAdminRole, upsertAdminRole } from '../../lib/adminService';
import { ConfirmDialog } from './ConfirmDialog';

interface Props {
  actorId: string;
  adminRoles: AdminRoleAssignment[];
  departments: DepartmentRecord[];
  auditLogs: AuditLogEntry[];
  dark: boolean;
  onReload: () => Promise<void>;
  onToast: (msg: string) => void;
}

const ALL_ROLES: AdminSubRole[] = [
  'super_admin',
  'city_admin',
  'department_admin',
  'regional_officer',
  'field_officer',
  'auditor',
];

const MATRIX: Array<{ cap: string; roles: AdminSubRole[] }> = [
  { cap: 'Manage RBAC & Security Settings', roles: ['super_admin'] },
  { cap: 'Broadcast Emergency Alerts', roles: ['super_admin', 'city_admin'] },
  { cap: 'Infrastructure & Budget Approvals', roles: ['super_admin', 'city_admin'] },
  { cap: 'Department & Officer Lifecycle', roles: ['super_admin', 'city_admin', 'department_admin'] },
  { cap: 'SLA Policies & Escalations', roles: ['super_admin', 'city_admin', 'department_admin', 'regional_officer'] },
  { cap: 'Assign & Update Complaints', roles: ['super_admin', 'city_admin', 'department_admin', 'regional_officer', 'field_officer'] },
  { cap: 'Read-only Audit Log & Reports', roles: ['super_admin', 'city_admin', 'department_admin', 'regional_officer', 'field_officer', 'auditor'] },
];

const PAGE_SIZE = 15;

export function SecurityAuditSection({
  actorId,
  adminRoles,
  departments,
  auditLogs,
  dark,
  onReload,
  onToast,
}: Props) {
  const card = dark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-[#142B4A]';
  const input = dark ? 'bg-slate-800 border-slate-700 text-slate-100 placeholder:text-slate-500' : 'bg-white border-slate-300 text-slate-900';
  const muted = dark ? 'text-slate-400' : 'text-slate-500';
  const divider = dark ? 'divide-slate-800' : 'divide-slate-100';

  const [uid, setUid] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<AdminSubRole>('department_admin');
  const [city, setCity] = useState('Pune');
  const [departmentId, setDepartmentId] = useState('');
  const [region, setRegion] = useState('');
  const [busy, setBusy] = useState(false);

  const [revokeTarget, setRevokeTarget] = useState<AdminRoleAssignment | null>(null);
  const [logSearch, setLogSearch] = useState('');
  const [logPage, setLogPage] = useState(0);

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (l) =>
        l.action.toLowerCase().includes(q) ||
        l.summary.toLowerCase().includes(q) ||
        l.actorId.toLowerCase().includes(q),
    );
  }, [auditLogs, logSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredLogs.length / PAGE_SIZE));
  const pagedLogs = filteredLogs.slice(logPage * PAGE_SIZE, (logPage + 1) * PAGE_SIZE);

  return (
    <div className="space-y-6">
      {/* Security Posture Checklist */}
      <div className={`rounded-xl border p-5 space-y-3 ${card}`}>
        <h2 className="font-display text-sm font-bold flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-500" />
          Security & Compliance Posture
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {[
            { label: 'Firebase Authentication', state: 'Active', desc: 'Google Sign-In required for reporting and all privileged actions.', ok: true },
            { label: 'Firestore Security Rules', state: 'Active', desc: 'Strict schema validation, RBAC checks, and PII isolation enforced server-side.', ok: true },
            { label: 'Immutable Audit Logs', state: 'Active', desc: 'Every admin mutation writes a timestamped entry to auditLogs.', ok: true },
            { label: 'Upload & URL Validation', state: 'Active', desc: 'Image MIME/size caps and HTTPS-only evidence links validated.', ok: true },
            { label: 'Firebase App Check', state: 'Ready to Enable', desc: 'Configure reCAPTCHA Enterprise site key in Firebase Console for production.', ok: false },
            { label: 'Cloud Functions Auth', state: 'Upgrade Required', desc: 'Requires Firebase Blaze / self-managed project for IAM Admin SDK triggers.', ok: false },
          ].map((item) => (
            <div
              key={item.label}
              className={`rounded-lg border p-3 space-y-1 ${dark ? 'border-slate-800 bg-slate-950/40' : 'border-slate-200 bg-slate-50/60'}`}
            >
              <div className="flex items-center justify-between gap-2">
                <strong className="flex items-center gap-1.5">
                  {item.ok ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Info className="w-3.5 h-3.5 text-amber-500" />
                  )}
                  {item.label}
                </strong>
                <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                  item.ok ? 'bg-emerald-500/15 text-emerald-500' : 'bg-amber-500/15 text-amber-500'
                }`}>
                  {item.state}
                </span>
              </div>
              <p className={`text-[11px] leading-relaxed ${muted}`}>{item.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* RBAC Matrix */}
      <div className={`rounded-xl border p-5 space-y-3 ${card}`}>
        <h2 className="font-display text-sm font-bold flex items-center gap-2">
          <Lock className="w-4 h-4 text-[#2563EB]" />
          Role-Based Access Control (6 Municipal Tiers)
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className={`border-b ${dark ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-500'}`}>
                <th className="py-2 pr-3 font-semibold">Capability</th>
                {ALL_ROLES.map((r) => (
                  <th key={r} className="py-2 px-2 text-center font-semibold text-[11px]">
                    {ADMIN_ROLE_LABELS[r].replace(' (Read-only)', '')}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className={`divide-y ${divider}`}>
              {MATRIX.map((row) => (
                <tr key={row.cap}>
                  <td className="py-2 pr-3 font-medium">{row.cap}</td>
                  {ALL_ROLES.map((r) => (
                    <td key={r} className="py-2 px-2 text-center">
                      {row.roles.includes(r) ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 mx-auto" />
                      ) : (
                        <span className={muted}>—</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Role Assignments */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!uid.trim() || !displayName.trim()) return;
            setBusy(true);
            try {
              await upsertAdminRole(
                {
                  uid: uid.trim(),
                  displayName: displayName.trim(),
                  email: email.trim(),
                  adminRole: role,
                  city: city.trim() || 'Pune',
                  departmentId: departmentId || undefined,
                  region: region.trim() || undefined,
                  active: true,
                },
                actorId,
              );
              setUid('');
              setDisplayName('');
              setEmail('');
              setRegion('');
              onToast('Staff RBAC role saved.');
              await onReload();
            } catch (err) {
              onToast(err instanceof Error ? err.message : 'Unable to save RBAC role.');
            } finally {
              setBusy(false);
            }
          }}
          className={`lg:col-span-5 rounded-xl border p-5 space-y-3 ${card}`}
        >
          <h2 className="font-display text-sm font-bold flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#0D9488]" />
            Assign Administrative Role
          </h2>
          <input value={uid} onChange={(e) => setUid(e.target.value)} placeholder="Firebase Auth UID" required className={`w-full px-3 py-2 text-xs rounded-lg border font-mono ${input}`} />
          <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="Staff member name" required className={`w-full px-3 py-2 text-xs rounded-lg border ${input}`} />
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Official email" className={`w-full px-3 py-2 text-xs rounded-lg border ${input}`} />
          <select value={role} onChange={(e) => setRole(e.target.value as AdminSubRole)} className={`w-full px-3 py-2 text-xs rounded-lg border ${input}`}>
            {ALL_ROLES.map((r) => <option key={r} value={r}>{ADMIN_ROLE_LABELS[r]}</option>)}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <input value={city} onChange={(e) => setCity(e.target.value)} placeholder="City scope" className={`px-3 py-2 text-xs rounded-lg border ${input}`} />
            <input value={region} onChange={(e) => setRegion(e.target.value)} placeholder="Ward / Region" className={`px-3 py-2 text-xs rounded-lg border ${input}`} />
          </div>
          <select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)} className={`w-full px-3 py-2 text-xs rounded-lg border ${input}`}>
            <option value="">All Departments</option>
            {departments.map((d) => <option key={d.departmentId} value={d.departmentId}>{d.name}</option>)}
          </select>
          <button type="submit" disabled={busy} className="w-full py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold">
            Grant / Update Role
          </button>
        </form>

        <div className={`lg:col-span-7 rounded-xl border p-5 space-y-3 ${card}`}>
          <h2 className="font-display text-sm font-bold">Active Staff Roles ({adminRoles.length})</h2>
          {adminRoles.length === 0 ? (
            <p className={`py-8 text-center text-xs ${muted}`}>
              No delegated admin role assignments yet. Super Admin access is active by default.
            </p>
          ) : (
            <ul className={`divide-y text-xs ${divider}`}>
              {adminRoles.map((ar) => (
                <li key={ar.uid} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <strong>{ar.displayName}</strong>
                      <span className="px-1.5 py-0.5 rounded bg-blue-500/15 text-[#2563EB] text-[10px] font-semibold">
                        {ADMIN_ROLE_LABELS[ar.adminRole]}
                      </span>
                    </div>
                    <div className={`text-[11px] font-mono ${muted}`}>
                      {ar.email || ar.uid} · {ar.city}{ar.region ? ` / ${ar.region}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRevokeTarget(ar)}
                    className={`p-1.5 rounded text-red-500 ${dark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}
                    aria-label={`Revoke ${ar.displayName}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Paginated Audit Log */}
      <div className={`rounded-xl border p-5 space-y-4 ${card}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-sm font-bold flex items-center gap-2">
            <History className="w-4 h-4 text-[#2563EB]" />
            Administrative Audit Trail ({filteredLogs.length})
          </h2>
          <div className="relative w-full sm:w-72">
            <Search className={`w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 ${muted}`} />
            <input
              value={logSearch}
              onChange={(e) => {
                setLogSearch(e.target.value);
                setLogPage(0);
              }}
              placeholder="Filter action, summary, or actor UID…"
              className={`w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border ${input}`}
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className={`border-b ${dark ? 'border-slate-800 text-slate-400' : 'border-slate-200 text-slate-500'}`}>
                <th className="py-2 pr-3 font-semibold">Timestamp</th>
                <th className="py-2 pr-3 font-semibold">Action</th>
                <th className="py-2 pr-3 font-semibold">Summary</th>
                <th className="py-2 font-semibold">Actor</th>
              </tr>
            </thead>
            <tbody className={`divide-y ${divider}`}>
              {pagedLogs.length === 0 ? (
                <tr>
                  <td colSpan={4} className={`py-8 text-center ${muted}`}>No matching audit entries.</td>
                </tr>
              ) : (
                pagedLogs.map((l) => (
                  <tr key={l.logId}>
                    <td className={`py-2 pr-3 font-mono text-[11px] whitespace-nowrap ${muted}`}>
                      {new Date(l.timestampMs).toLocaleString()}
                    </td>
                    <td className="py-2 pr-3 font-mono text-[11px] font-semibold text-[#2563EB] whitespace-nowrap">
                      {l.action}
                    </td>
                    <td className="py-2 pr-3">{l.summary}</td>
                    <td className={`py-2 font-mono text-[10px] ${muted}`}>{l.actorId.slice(0, 12)}…</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between text-xs pt-1">
            <span className={muted}>Page {logPage + 1} of {totalPages}</span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={logPage === 0}
                onClick={() => setLogPage((p) => p - 1)}
                className={`px-3 py-1 rounded border disabled:opacity-40 ${dark ? 'border-slate-700' : 'border-slate-300'}`}
              >
                Previous
              </button>
              <button
                type="button"
                disabled={logPage >= totalPages - 1}
                onClick={() => setLogPage((p) => p + 1)}
                className={`px-3 py-1 rounded border disabled:opacity-40 ${dark ? 'border-slate-700' : 'border-slate-300'}`}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        title={`Revoke ${revokeTarget?.displayName || ''}'s Role?`}
        description="This immediately removes their administrative role assignment from Firestore."
        confirmLabel="Revoke Role"
        danger
        dark={dark}
        onCancel={() => setRevokeTarget(null)}
        onConfirm={async () => {
          const target = revokeTarget;
          setRevokeTarget(null);
          if (!target) return;
          setBusy(true);
          try {
            await deleteAdminRole(target.uid, actorId);
            onToast('Role assignment revoked.');
            await onReload();
          } catch (err) {
            onToast(err instanceof Error ? err.message : 'Unable to revoke role.');
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}
