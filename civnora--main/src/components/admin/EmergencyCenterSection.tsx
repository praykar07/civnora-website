import { useState } from 'react';
import { BellRing, Radio, ShieldCheck, Siren } from 'lucide-react';
import {
  EmergencyAlert,
  EmergencySeverity,
  EmergencyStatus,
  UserProfile,
} from '../../types';
import { publishEmergencyAlert, updateEmergencyStatus } from '../../lib/adminService';
import { ConfirmDialog } from './ConfirmDialog';

interface Props {
  actorId: string;
  emergencies: EmergencyAlert[];
  citizens: UserProfile[];
  defaultCity: string;
  dark: boolean;
  onReload: () => Promise<void>;
  onToast: (msg: string) => void;
}

const CATEGORIES: EmergencyAlert['category'][] = [
  'Flood',
  'Power',
  'Water',
  'Traffic',
  'Fire',
  'Weather',
  'Health',
  'Other',
];
const SEVERITIES: EmergencySeverity[] = ['Advisory', 'High', 'Critical', 'Catastrophic'];
const STATUSES: EmergencyStatus[] = ['Active', 'Responding', 'Contained', 'Resolved'];

export function EmergencyCenterSection({
  actorId,
  emergencies,
  citizens,
  defaultCity,
  dark,
  onReload,
  onToast,
}: Props) {
  const card = dark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-[#142B4A]';
  const input = dark ? 'bg-slate-800 border-slate-700 text-slate-100 placeholder:text-slate-500' : 'bg-white border-slate-300 text-slate-900';
  const muted = dark ? 'text-slate-400' : 'text-slate-500';
  const divider = dark ? 'divide-slate-800' : 'divide-slate-100';

  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [category, setCategory] = useState<EmergencyAlert['category']>('Flood');
  const [severity, setSeverity] = useState<EmergencySeverity>('High');
  const [city, setCity] = useState(defaultCity || 'Pune');
  const [area, setArea] = useState('');
  const [latitude, setLatitude] = useState(18.5204);
  const [longitude, setLongitude] = useState(73.8567);
  const [radiusMeters, setRadiusMeters] = useState(1500);
  const [assignedTeam, setAssignedTeam] = useState('');
  const [notifyAffected, setNotifyAffected] = useState(true);
  const [busy, setBusy] = useState(false);

  const [confirmPublish, setConfirmPublish] = useState(false);
  const [confirmStatus, setConfirmStatus] = useState<{
    alert: EmergencyAlert;
    status: EmergencyStatus;
    team: string;
  } | null>(null);

  const activeAlerts = emergencies.filter((e) => e.status !== 'Resolved');

  const cityRecipients = citizens.filter(
    (c) => !city.trim() || !c.city || c.city.toLowerCase() === city.trim().toLowerCase(),
  );

  const executePublish = async () => {
    setBusy(true);
    try {
      const targetUids = notifyAffected ? cityRecipients.map((c) => c.uid) : [];
      const created = await publishEmergencyAlert(
        {
          title: title.trim(),
          message: message.trim(),
          category,
          severity,
          city: city.trim() || 'Pune',
          area: area.trim(),
          latitude: Number(latitude) || 18.5204,
          longitude: Number(longitude) || 73.8567,
          radiusMeters: Number(radiusMeters) || 1500,
          assignedTeam: assignedTeam.trim(),
          status: 'Active',
        },
        targetUids,
        actorId,
      );
      setTitle('');
      setMessage('');
      setArea('');
      setAssignedTeam('');
      onToast(
        `Emergency alert published${created.broadcastCount > 0 ? ` and sent to ${created.broadcastCount} citizens` : ''}.`,
      );
      await onReload();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Unable to publish emergency alert.');
    } finally {
      setBusy(false);
    }
  };

  const severityBadge = (sev: EmergencySeverity) => {
    switch (sev) {
      case 'Catastrophic':
        return 'bg-red-700 text-white';
      case 'Critical':
        return 'bg-red-500/15 text-red-500';
      case 'High':
        return 'bg-orange-500/15 text-orange-500';
      default:
        return 'bg-amber-500/15 text-amber-500';
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Publish Alert Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim() || !message.trim()) return;
            setConfirmPublish(true);
          }}
          className={`lg:col-span-5 rounded-xl border p-5 space-y-3 ${card}`}
        >
          <div className="flex items-center gap-2">
            <Siren className="w-4 h-4 text-[#DC2626]" />
            <h2 className="font-display text-sm font-bold">Publish Emergency Alert</h2>
          </div>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Alert headline (e.g. Waterlogging on MG Road)"
            required
            className={`w-full px-3 py-2 text-xs rounded-lg border ${input}`}
          />
          <textarea
            rows={3}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Safety instructions and impacted routes…"
            required
            className={`w-full px-3 py-2 text-xs rounded-lg border ${input}`}
          />
          <div className="grid grid-cols-2 gap-2.5">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as EmergencyAlert['category'])}
              className={`px-3 py-2 text-xs rounded-lg border ${input}`}
            >
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value as EmergencySeverity)}
              className={`px-3 py-2 text-xs rounded-lg border ${input}`}
            >
              {SEVERITIES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="City"
              required
              className={`px-3 py-2 text-xs rounded-lg border ${input}`}
            />
            <input
              value={area}
              onChange={(e) => setArea(e.target.value)}
              placeholder="Area / Ward"
              className={`px-3 py-2 text-xs rounded-lg border ${input}`}
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <input
              type="number"
              step="any"
              value={latitude}
              onChange={(e) => setLatitude(Number(e.target.value))}
              placeholder="Lat"
              className={`px-2.5 py-2 text-xs rounded-lg border font-mono ${input}`}
            />
            <input
              type="number"
              step="any"
              value={longitude}
              onChange={(e) => setLongitude(Number(e.target.value))}
              placeholder="Lng"
              className={`px-2.5 py-2 text-xs rounded-lg border font-mono ${input}`}
            />
            <input
              type="number"
              min={100}
              max={50000}
              value={radiusMeters}
              onChange={(e) => setRadiusMeters(Number(e.target.value))}
              placeholder="Radius m"
              className={`px-2.5 py-2 text-xs rounded-lg border font-mono ${input}`}
            />
          </div>
          <input
            value={assignedTeam}
            onChange={(e) => setAssignedTeam(e.target.value)}
            placeholder="Assigned response team (e.g. Disaster Unit Alpha)"
            className={`w-full px-3 py-2 text-xs rounded-lg border ${input}`}
          />
          <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
            <input
              type="checkbox"
              checked={notifyAffected}
              onChange={(e) => setNotifyAffected(e.target.checked)}
              className="accent-[#DC2626]"
            />
            <BellRing className="w-3.5 h-3.5 text-amber-500" />
            <span>
              Notify affected citizens ({Math.min(40, cityRecipients.length)} in {city || 'all cities'})
            </span>
          </label>
          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white text-xs font-bold disabled:opacity-50"
          >
            Broadcast Emergency Alert
          </button>
        </form>

        {/* Active & Past Alerts */}
        <div className={`lg:col-span-7 rounded-xl border p-5 space-y-4 ${card}`}>
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold flex items-center gap-2">
              <Radio className={`w-4 h-4 ${activeAlerts.length > 0 ? 'text-red-500' : 'text-emerald-500'}`} />
              Emergency Response Monitor ({activeAlerts.length} Active / {emergencies.length} Total)
            </h2>
          </div>

          {emergencies.length === 0 ? (
            <div className={`py-12 text-center text-xs ${muted} flex flex-col items-center gap-2`}>
              <ShieldCheck className="w-7 h-7 text-emerald-500" />
              No emergency alerts have been broadcast.
            </div>
          ) : (
            <ul className={`divide-y max-h-[460px] overflow-y-auto ${divider}`}>
              {emergencies.map((alert) => (
                <li key={alert.alertId} className="py-3.5 space-y-2 text-xs">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${severityBadge(alert.severity)}`}>
                          {alert.severity}
                        </span>
                        <strong className="text-sm">{alert.title}</strong>
                      </div>
                      <p className={muted}>{alert.message}</p>
                      <div className={`text-[11px] font-mono ${muted}`}>
                        {alert.category} · {alert.city}{alert.area ? `, ${alert.area}` : ''} · {alert.radiusMeters}m radius · {alert.broadcastCount} notified
                      </div>
                    </div>
                    <select
                      value={alert.status}
                      onChange={(e) =>
                        setConfirmStatus({
                          alert,
                          status: e.target.value as EmergencyStatus,
                          team: alert.assignedTeam || '',
                        })
                      }
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold ${input}`}
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className={muted}>
                      Team: <strong className={dark ? 'text-slate-200' : 'text-slate-700'}>{alert.assignedTeam || 'Unassigned'}</strong>
                    </span>
                    <span className={`font-mono ${muted}`}>
                      {new Date(alert.createdAtMs).toLocaleString()}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmPublish}
        title={`Broadcast ${severity} Emergency Alert?`}
        description={`"${title}" will appear on citizen screens${notifyAffected ? ` and send notifications to up to ${Math.min(40, cityRecipients.length)} residents in ${city}` : ''}.`}
        confirmLabel="Broadcast Now"
        danger
        dark={dark}
        onCancel={() => setConfirmPublish(false)}
        onConfirm={() => {
          setConfirmPublish(false);
          executePublish();
        }}
      />

      {confirmStatus && (
        <div
          className="fixed inset-0 z-[70] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          onClick={() => setConfirmStatus(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md rounded-2xl border shadow-2xl p-6 space-y-4 ${card}`}
          >
            <h3 className="font-display text-base font-bold">
              Update Alert to {confirmStatus.status}?
            </h3>
            <p className={`text-xs ${muted}`}>{confirmStatus.alert.title}</p>
            <label className="block space-y-1 text-xs">
              <span className="font-semibold">Assigned Response Team</span>
              <input
                value={confirmStatus.team}
                onChange={(e) =>
                  setConfirmStatus((s) => (s ? { ...s, team: e.target.value } : null))
                }
                placeholder="Disaster response team name"
                className={`w-full px-3 py-2 rounded-lg border ${input}`}
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmStatus(null)}
                className={`px-4 py-2 rounded-lg border text-xs font-semibold ${dark ? 'border-slate-700' : 'border-slate-300'}`}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const cs = confirmStatus;
                  setConfirmStatus(null);
                  setBusy(true);
                  try {
                    await updateEmergencyStatus(cs.alert, cs.status, cs.team, actorId);
                    onToast(`Emergency alert updated to ${cs.status}.`);
                    await onReload();
                  } catch (err) {
                    onToast(err instanceof Error ? err.message : 'Unable to update alert.');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold"
              >
                Save Update
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
