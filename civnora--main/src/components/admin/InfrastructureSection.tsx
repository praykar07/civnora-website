import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CheckSquare,
  Edit3,
  ExternalLink,
  Globe,
  HardHat,
  Plus,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  DepartmentRecord,
  InfrastructureProject,
  ProjectMilestone,
  ProjectStatus,
} from '../../types';
import { createProject, deleteProject, updateProject } from '../../lib/adminService';
import { ConfirmDialog } from './ConfirmDialog';

interface Props {
  actorId: string;
  projects: InfrastructureProject[];
  departments: DepartmentRecord[];
  defaultCity: string;
  dark: boolean;
  onReload: () => Promise<void>;
  onToast: (msg: string) => void;
}

const PROJECT_STATUSES: ProjectStatus[] = ['Planned', 'In Progress', 'Delayed', 'Completed', 'On Hold'];

function isValidHttpsUrl(url: string): boolean {
  if (!url.trim()) return true;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function InfrastructureSection({
  actorId,
  projects,
  departments,
  defaultCity,
  dark,
  onReload,
  onToast,
}: Props) {
  const card = dark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-[#142B4A]';
  const input = dark ? 'bg-slate-800 border-slate-700 text-slate-100 placeholder:text-slate-500' : 'bg-white border-slate-300 text-slate-900';
  const muted = dark ? 'text-slate-400' : 'text-slate-500';
  const axisColor = dark ? '#94A3B8' : '#475569';
  const gridColor = dark ? '#1E293B' : '#E2E8F0';

  const [editing, setEditing] = useState<InfrastructureProject | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [departmentId, setDepartmentId] = useState(departments[0]?.departmentId || 'public-works');
  const [city, setCity] = useState(defaultCity || 'Pune');
  const [budgetAllocated, setBudgetAllocated] = useState(500000);
  const [budgetSpent, setBudgetSpent] = useState(0);
  const [progressPct, setProgressPct] = useState(0);
  const [status, setStatus] = useState<ProjectStatus>('Planned');
  const [latitude, setLatitude] = useState(18.5204);
  const [longitude, setLongitude] = useState(73.8567);
  const [evidenceUrl, setEvidenceUrl] = useState('');
  const [isPublished, setIsPublished] = useState(false);
  const [milestones, setMilestones] = useState<ProjectMilestone[]>([]);
  const [newMilestone, setNewMilestone] = useState('');
  const [busy, setBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<InfrastructureProject | null>(null);

  const budgetSummary = useMemo(() => {
    const allocated = projects.reduce((s, p) => s + p.budgetAllocated, 0);
    const spent = projects.reduce((s, p) => s + p.budgetSpent, 0);
    const published = projects.filter((p) => p.isPublished).length;
    const chartData = projects.slice(0, 8).map((p) => ({
      name: p.title.slice(0, 14),
      Allocated: p.budgetAllocated,
      Spent: p.budgetSpent,
    }));
    return { allocated, spent, published, chartData };
  }, [projects]);

  const resetForm = () => {
    setEditing(null);
    setTitle('');
    setDescription('');
    setDepartmentId(departments[0]?.departmentId || 'public-works');
    setCity(defaultCity || 'Pune');
    setBudgetAllocated(500000);
    setBudgetSpent(0);
    setProgressPct(0);
    setStatus('Planned');
    setLatitude(18.5204);
    setLongitude(73.8567);
    setEvidenceUrl('');
    setIsPublished(false);
    setMilestones([]);
    setNewMilestone('');
  };

  const addMilestone = () => {
    if (!newMilestone.trim()) return;
    setMilestones((prev) => [
      ...prev,
      { id: `ms_${Date.now()}`, title: newMilestone.trim().slice(0, 100), done: false },
    ]);
    setNewMilestone('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;
    if (!isValidHttpsUrl(evidenceUrl)) {
      onToast('Evidence URL must start with https://');
      return;
    }
    setBusy(true);
    try {
      if (editing) {
        await updateProject(
          {
            ...editing,
            title: title.trim(),
            description: description.trim(),
            departmentId,
            city: city.trim() || 'Pune',
            budgetAllocated: Number(budgetAllocated) || 0,
            budgetSpent: Number(budgetSpent) || 0,
            progressPct: Number(progressPct) || 0,
            status,
            latitude: Number(latitude) || 18.5204,
            longitude: Number(longitude) || 73.8567,
            milestones,
            evidenceUrl: evidenceUrl.trim() || undefined,
            isPublished,
          },
          actorId,
        );
        onToast('Infrastructure project updated.');
      } else {
        await createProject(
          {
            title: title.trim(),
            description: description.trim(),
            departmentId,
            city: city.trim() || 'Pune',
            budgetAllocated: Number(budgetAllocated) || 0,
            budgetSpent: Number(budgetSpent) || 0,
            progressPct: Number(progressPct) || 0,
            status,
            latitude: Number(latitude) || 18.5204,
            longitude: Number(longitude) || 73.8567,
            milestones,
            evidenceUrl: evidenceUrl.trim() || undefined,
            isPublished,
          },
          actorId,
        );
        onToast('Infrastructure project created.');
      }
      resetForm();
      await onReload();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to save project.');
    } finally {
      setBusy(false);
    }
  };

  const loadForEdit = (p: InfrastructureProject) => {
    setEditing(p);
    setTitle(p.title);
    setDescription(p.description);
    setDepartmentId(p.departmentId);
    setCity(p.city);
    setBudgetAllocated(p.budgetAllocated);
    setBudgetSpent(p.budgetSpent);
    setProgressPct(p.progressPct);
    setStatus(p.status);
    setLatitude(p.latitude);
    setLongitude(p.longitude);
    setEvidenceUrl(p.evidenceUrl || '');
    setIsPublished(p.isPublished);
    setMilestones(p.milestones || []);
  };

  const utilPct =
    budgetSummary.allocated > 0
      ? Math.round((budgetSummary.spent / budgetSummary.allocated) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className={`rounded-xl border p-4 ${card}`}>
          <div className={`text-xs ${muted}`}>Active Projects</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums">{projects.length}</div>
        </div>
        <div className={`rounded-xl border p-4 ${card}`}>
          <div className={`text-xs ${muted}`}>Allocated Budget</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#2563EB]">
            {budgetSummary.allocated.toLocaleString()}
          </div>
        </div>
        <div className={`rounded-xl border p-4 ${card}`}>
          <div className={`text-xs ${muted}`}>Expenditure ({utilPct}%)</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-amber-500">
            {budgetSummary.spent.toLocaleString()}
          </div>
        </div>
        <div className={`rounded-xl border p-4 ${card}`}>
          <div className={`text-xs ${muted}`}>Published Publicly</div>
          <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-500">
            {budgetSummary.published}
          </div>
        </div>
      </div>

      {/* Budget Chart */}
      {budgetSummary.chartData.length > 0 && (
        <div className={`rounded-xl border p-5 space-y-3 ${card}`}>
          <h2 className="font-display text-sm font-bold">Allocated vs. Spent Budget</h2>
          <div className="h-[220px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={budgetSummary.chartData} margin={{ top: 4, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: axisColor }} />
                <YAxis tick={{ fontSize: 11, fill: axisColor }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="Allocated" fill="#2563EB" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Spent" fill="#0D9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Form */}
        <form onSubmit={handleSubmit} className={`lg:col-span-5 rounded-xl border p-5 space-y-3 ${card}`}>
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold flex items-center gap-2">
              <HardHat className="w-4 h-4 text-[#0D9488]" />
              {editing ? 'Edit Project' : 'Create Infrastructure Project'}
            </h2>
            {editing && (
              <button type="button" onClick={resetForm} className={`text-xs inline-flex items-center gap-1 ${muted}`}>
                <X className="w-3.5 h-3.5" /> Cancel
              </button>
            )}
          </div>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Project title"
            required
            className={`w-full px-3 py-2 text-xs rounded-lg border ${input}`}
          />
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Scope and public benefit…"
            required
            className={`w-full px-3 py-2 text-xs rounded-lg border ${input}`}
          />
          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className={`px-3 py-2 text-xs rounded-lg border ${input}`}
            >
              {departments.map((d) => (
                <option key={d.departmentId} value={d.departmentId}>{d.name}</option>
              ))}
            </select>
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="City"
              className={`px-3 py-2 text-xs rounded-lg border ${input}`}
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1 text-[11px]">
              <span className={muted}>Allocated Budget</span>
              <input
                type="number"
                min={0}
                value={budgetAllocated}
                onChange={(e) => setBudgetAllocated(Number(e.target.value))}
                className={`w-full px-3 py-1.5 text-xs rounded-lg border font-mono ${input}`}
              />
            </label>
            <label className="space-y-1 text-[11px]">
              <span className={muted}>Budget Spent</span>
              <input
                type="number"
                min={0}
                value={budgetSpent}
                onChange={(e) => setBudgetSpent(Number(e.target.value))}
                className={`w-full px-3 py-1.5 text-xs rounded-lg border font-mono ${input}`}
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as ProjectStatus)}
              className={`px-3 py-2 text-xs rounded-lg border ${input}`}
            >
              {PROJECT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <label className="flex items-center gap-2 text-xs">
              <span className={muted}>Progress</span>
              <input
                type="number"
                min={0}
                max={100}
                value={progressPct}
                onChange={(e) => setProgressPct(Number(e.target.value))}
                className={`w-20 px-2 py-1.5 rounded-lg border font-mono ${input}`}
              />
              <span>%</span>
            </label>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="number"
              step="any"
              value={latitude}
              onChange={(e) => setLatitude(Number(e.target.value))}
              placeholder="Latitude"
              className={`px-3 py-1.5 text-xs rounded-lg border font-mono ${input}`}
            />
            <input
              type="number"
              step="any"
              value={longitude}
              onChange={(e) => setLongitude(Number(e.target.value))}
              placeholder="Longitude"
              className={`px-3 py-1.5 text-xs rounded-lg border font-mono ${input}`}
            />
          </div>
          <input
            type="url"
            value={evidenceUrl}
            onChange={(e) => setEvidenceUrl(e.target.value)}
            placeholder="Progress evidence URL (https://…)"
            className={`w-full px-3 py-2 text-xs rounded-lg border ${input}`}
          />

          {/* Milestones */}
          <div className="space-y-2 pt-1">
            <div className="text-[11px] font-semibold">Milestones ({milestones.length})</div>
            <div className="flex gap-2">
              <input
                value={newMilestone}
                onChange={(e) => setNewMilestone(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addMilestone();
                  }
                }}
                placeholder="Add milestone…"
                className={`flex-1 px-2.5 py-1.5 text-xs rounded-lg border ${input}`}
              />
              <button
                type="button"
                onClick={addMilestone}
                className="px-2.5 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
            {milestones.length > 0 && (
              <ul className="space-y-1 text-xs max-h-[120px] overflow-y-auto">
                {milestones.map((ms) => (
                  <li key={ms.id} className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setMilestones((prev) =>
                          prev.map((m) => (m.id === ms.id ? { ...m, done: !m.done } : m)),
                        )
                      }
                      className="flex items-center gap-1.5 text-left truncate"
                    >
                      {ms.done ? (
                        <CheckSquare className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      ) : (
                        <Square className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      )}
                      <span className={ms.done ? 'line-through opacity-60' : ''}>{ms.title}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMilestones((prev) => prev.filter((m) => m.id !== ms.id))}
                      className="text-slate-400 hover:text-red-500"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={isPublished}
              onChange={(e) => setIsPublished(e.target.checked)}
              className="accent-[#0D9488]"
            />
            <Globe className="w-3.5 h-3.5 text-[#0D9488]" />
            <span>Publish approved progress publicly</span>
          </label>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 rounded-lg bg-[#0D9488] hover:bg-teal-700 text-white text-xs font-bold disabled:opacity-50"
          >
            {editing ? 'Update Project' : 'Create Project'}
          </button>
        </form>

        {/* Projects List */}
        <div className={`lg:col-span-7 rounded-xl border p-5 space-y-4 ${card}`}>
          <h2 className="font-display text-sm font-bold">
            Infrastructure Portfolio ({projects.length})
          </h2>
          {projects.length === 0 ? (
            <p className={`py-10 text-center text-xs ${muted}`}>
              No infrastructure projects registered yet. Create one on the left to track budgets and milestones.
            </p>
          ) : (
            <div className="space-y-3 max-h-[540px] overflow-y-auto pr-1">
              {projects.map((p) => {
                const spentPct =
                  p.budgetAllocated > 0
                    ? Math.min(100, Math.round((p.budgetSpent / p.budgetAllocated) * 100))
                    : 0;
                const doneMs = p.milestones.filter((m) => m.done).length;
                return (
                  <div
                    key={p.projectId}
                    className={`rounded-lg border p-4 space-y-2.5 text-xs ${dark ? 'border-slate-800 bg-slate-950/40' : 'border-slate-200 bg-slate-50/50'}`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <strong className="text-sm">{p.title}</strong>
                          <span className="px-1.5 py-0.5 rounded bg-blue-500/15 text-[#2563EB] text-[10px] font-semibold">
                            {p.status}
                          </span>
                          {p.isPublished && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500 text-[10px] font-semibold">
                              Public
                            </span>
                          )}
                        </div>
                        <div className={`text-[11px] mt-0.5 ${muted}`}>
                          {p.departmentId} · {p.city} · {doneMs}/{p.milestones.length} milestones
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await updateProject({ ...p, isPublished: !p.isPublished }, actorId);
                              onToast(p.isPublished ? 'Unpublished from public view.' : 'Published publicly.');
                              await onReload();
                            } catch (err) {
                              onToast(err instanceof Error ? err.message : 'Toggle failed.');
                            }
                          }}
                          className={`px-2 py-1 rounded text-[11px] font-medium border ${
                            dark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-200 hover:bg-white'
                          }`}
                        >
                          {p.isPublished ? 'Unpublish' : 'Publish'}
                        </button>
                        <button
                          type="button"
                          onClick={() => loadForEdit(p)}
                          aria-label={`Edit ${p.title}`}
                          className={`p-1.5 rounded ${dark ? 'hover:bg-slate-800' : 'hover:bg-slate-200'}`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(p)}
                          aria-label={`Delete ${p.title}`}
                          className={`p-1.5 rounded text-red-500 ${dark ? 'hover:bg-slate-800' : 'hover:bg-slate-200'}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <p className={muted}>{p.description}</p>

                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className={muted}>Completion</span>
                          <span className="font-mono font-semibold">{p.progressPct}%</span>
                        </div>
                        <div className={`h-1.5 rounded-full overflow-hidden ${dark ? 'bg-slate-800' : 'bg-slate-200'}`}>
                          <div className="h-full bg-[#0D9488]" style={{ width: `${p.progressPct}%` }} />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className={muted}>Budget Used</span>
                          <span className="font-mono font-semibold">
                            {p.budgetSpent.toLocaleString()} / {p.budgetAllocated.toLocaleString()}
                          </span>
                        </div>
                        <div className={`h-1.5 rounded-full overflow-hidden ${dark ? 'bg-slate-800' : 'bg-slate-200'}`}>
                          <div
                            className={`h-full ${spentPct > 95 ? 'bg-red-500' : 'bg-[#2563EB]'}`}
                            style={{ width: `${spentPct}%` }}
                          />
                        </div>
                      </div>
                    </div>

                    {p.evidenceUrl && isValidHttpsUrl(p.evidenceUrl) && (
                      <a
                        href={p.evidenceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB] hover:underline"
                      >
                        View Progress Evidence <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete project "${deleteTarget?.title || ''}"?`}
        description="This permanently removes the project record and milestone history from Firestore."
        confirmLabel="Delete Project"
        danger
        dark={dark}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          const target = deleteTarget;
          setDeleteTarget(null);
          if (!target) return;
          setBusy(true);
          try {
            await deleteProject(target.projectId, actorId);
            onToast('Project deleted.');
            await onReload();
          } catch (err) {
            onToast(err instanceof Error ? err.message : 'Unable to delete project.');
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}
