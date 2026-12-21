import { useMemo, useState } from 'react';
import { Globe, SlidersHorizontal, Trash2 } from 'lucide-react';
import { CityRecord, CivicIssue, RankingWeights } from '../../types';
import {
  createCityRecord,
  deleteAllDemoIssues,
  saveRankingWeights,
} from '../../lib/firestoreService';
import { ConfirmDialog } from './ConfirmDialog';

interface Props {
  actorId: string;
  issues: CivicIssue[];
  cities: CityRecord[];
  weights: RankingWeights;
  dark: boolean;
  onWeightsUpdated: (w: RankingWeights) => void;
  onReload: () => Promise<void>;
  onRefreshIssues: () => void;
  onToast: (msg: string) => void;
}

export function SettingsSection({
  actorId,
  issues,
  cities,
  weights,
  dark,
  onWeightsUpdated,
  onReload,
  onRefreshIssues,
  onToast,
}: Props) {
  const card = dark ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-[#142B4A]';
  const input = dark ? 'bg-slate-800 border-slate-700 text-slate-100 placeholder:text-slate-500' : 'bg-white border-slate-300 text-slate-900';
  const muted = dark ? 'text-slate-400' : 'text-slate-500';
  const divider = dark ? 'divide-slate-800' : 'divide-slate-100';

  const [draftWeights, setDraftWeights] = useState<RankingWeights>(weights);
  const [cityName, setCityName] = useState('');
  const [cityState, setCityState] = useState('');
  const [cityCountry, setCityCountry] = useState('India');
  const [lat, setLat] = useState(18.5204);
  const [lng, setLng] = useState(73.8567);
  const [busy, setBusy] = useState(false);
  const [confirmCleanup, setConfirmCleanup] = useState(false);

  const demoIds = useMemo(() => issues.filter((i) => i.isDemo).map((i) => i.issueId), [issues]);

  return (
    <div className="space-y-6">
      {/* Smart Ranking Weights */}
      <div className={`rounded-xl border p-5 space-y-4 ${card}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-sm font-bold flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#2563EB]" />
            Smart Ranking Algorithm Weights
          </h2>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await saveRankingWeights(draftWeights, actorId);
                onWeightsUpdated(draftWeights);
                onToast('Smart Ranking weights saved.');
                await onReload();
              } catch (err) {
                onToast(err instanceof Error ? err.message : 'Unable to save weights.');
              } finally {
                setBusy(false);
              }
            }}
            className="px-4 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold disabled:opacity-50"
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
              <div className="flex justify-between text-xs font-medium">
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

      {/* Managed Cities */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!cityName.trim() || !cityState.trim()) return;
            setBusy(true);
            try {
              await createCityRecord(
                {
                  name: cityName.trim(),
                  state: cityState.trim(),
                  country: cityCountry.trim() || 'India',
                  latitude: Number(lat) || 18.5204,
                  longitude: Number(lng) || 73.8567,
                  active: true,
                },
                actorId,
              );
              setCityName('');
              setCityState('');
              onToast('City added to CivNora.');
              await onReload();
            } catch (err) {
              onToast(err instanceof Error ? err.message : 'Unable to add city.');
            } finally {
              setBusy(false);
            }
          }}
          className={`lg:col-span-5 rounded-xl border p-5 space-y-3 ${card}`}
        >
          <h2 className="font-display text-sm font-bold flex items-center gap-2">
            <Globe className="w-4 h-4 text-[#0D9488]" />
            Add Managed City
          </h2>
          <input value={cityName} onChange={(e) => setCityName(e.target.value)} placeholder="City name" required className={`w-full px-3 py-2 text-xs rounded-lg border ${input}`} />
          <div className="grid grid-cols-2 gap-2">
            <input value={cityState} onChange={(e) => setCityState(e.target.value)} placeholder="State / Region" required className={`px-3 py-2 text-xs rounded-lg border ${input}`} />
            <input value={cityCountry} onChange={(e) => setCityCountry(e.target.value)} placeholder="Country" required className={`px-3 py-2 text-xs rounded-lg border ${input}`} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input type="number" step="any" value={lat} onChange={(e) => setLat(Number(e.target.value))} placeholder="Latitude" className={`px-3 py-2 text-xs rounded-lg border font-mono ${input}`} />
            <input type="number" step="any" value={lng} onChange={(e) => setLng(Number(e.target.value))} placeholder="Longitude" className={`px-3 py-2 text-xs rounded-lg border font-mono ${input}`} />
          </div>
          <button type="submit" disabled={busy} className="w-full py-2 rounded-lg bg-[#0D9488] hover:bg-teal-700 text-white text-xs font-bold">
            Add City
          </button>
        </form>

        <div className={`lg:col-span-7 rounded-xl border p-5 space-y-3 ${card}`}>
          <h2 className="font-display text-sm font-bold">Managed Service Cities ({cities.length})</h2>
          <ul className={`divide-y text-xs ${divider}`}>
            {cities.map((c) => (
              <li key={c.cityId} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <strong>{c.name}</strong>
                  <div className={`text-[11px] ${muted}`}>{c.state}, {c.country}</div>
                </div>
                <span className={`font-mono text-[11px] ${muted}`}>
                  {c.latitude.toFixed(4)}, {c.longitude.toFixed(4)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Conditional Sample Data Cleanup */}
      {demoIds.length > 0 && (
        <div className={`rounded-xl border border-red-500/40 p-5 flex flex-wrap items-center justify-between gap-3 ${card}`}>
          <div>
            <h3 className="font-display text-sm font-bold text-red-500">Development Sample Data Detected</h3>
            <p className={`text-xs ${muted}`}>
              {demoIds.length} sample issues exist in Firestore and can be permanently removed.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => setConfirmCleanup(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#DC2626] hover:bg-red-700 text-white text-xs font-bold"
          >
            <Trash2 className="w-4 h-4" /> Remove Sample Issues ({demoIds.length})
          </button>
        </div>
      )}

      <ConfirmDialog
        open={confirmCleanup}
        title="Remove All Sample Issues?"
        description={`This deletes ${demoIds.length} sample records from Firestore. Real citizen complaints are untouched.`}
        confirmLabel="Delete Sample Data"
        danger
        dark={dark}
        onCancel={() => setConfirmCleanup(false)}
        onConfirm={async () => {
          setConfirmCleanup(false);
          setBusy(true);
          try {
            const removed = await deleteAllDemoIssues(actorId, demoIds);
            onToast(`Removed ${removed} sample issues.`);
            onRefreshIssues();
            await onReload();
          } catch (err) {
            onToast(err instanceof Error ? err.message : 'Unable to remove sample issues.');
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}
