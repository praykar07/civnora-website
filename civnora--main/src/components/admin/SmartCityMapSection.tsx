import { useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
} from '@vis.gl/react-google-maps';
import { AlertTriangle, Building2, Flame, Layers, Siren } from 'lucide-react';
import {
  ALL_CATEGORIES,
  ALL_SEVERITIES,
  ALL_STATUSES,
  CityRecord,
  CivicIssue,
  EmergencyAlert,
  InfrastructureProject,
  IssueCategory,
  IssueSeverity,
  IssueStatus,
} from '../../types';

interface Props {
  issues: CivicIssue[];
  projects: InfrastructureProject[];
  emergencies: EmergencyAlert[];
  cities: CityRecord[];
  dark: boolean;
}

const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
const DEFAULT_CENTER = { lat: 18.5204, lng: 73.8567 };

type MapSelected =
  | { kind: 'issue'; data: CivicIssue }
  | { kind: 'project'; data: InfrastructureProject }
  | { kind: 'emergency'; data: EmergencyAlert };

function CirclesOverlay({
  issues,
  emergencies,
  cities,
  showHeatmap,
  showZones,
  showEmergencies,
}: {
  issues: CivicIssue[];
  emergencies: EmergencyAlert[];
  cities: CityRecord[];
  showHeatmap: boolean;
  showZones: boolean;
  showEmergencies: boolean;
}) {
  const map = useMap();
  const circlesRef = useRef<google.maps.Circle[]>([]);

  useEffect(() => {
    // Clean up prior overlays
    circlesRef.current.forEach((c) => c.setMap(null));
    circlesRef.current = [];
    if (!map) return;

    const created: google.maps.Circle[] = [];

    if (showZones) {
      cities.forEach((city) => {
        created.push(
          new google.maps.Circle({
            map,
            center: { lat: city.latitude, lng: city.longitude },
            radius: 7500,
            fillColor: '#0D9488',
            fillOpacity: 0.06,
            strokeColor: '#0D9488',
            strokeOpacity: 0.4,
            strokeWeight: 1.5,
            clickable: false,
          }),
        );
      });
    }

    if (showEmergencies) {
      emergencies
        .filter((e) => e.status !== 'Resolved')
        .forEach((em) => {
          created.push(
            new google.maps.Circle({
              map,
              center: { lat: em.latitude, lng: em.longitude },
              radius: Math.max(200, Math.min(em.radiusMeters || 1500, 15000)),
              fillColor: '#DC2626',
              fillOpacity: 0.16,
              strokeColor: '#DC2626',
              strokeOpacity: 0.75,
              strokeWeight: 2,
              clickable: false,
            }),
          );
        });
    }

    if (showHeatmap) {
      // Weighted radial density circles per complaint (modern, zero deprecated HeatmapLayer warning)
      issues.forEach((i) => {
        const weight =
          i.severity === 'Critical' || i.isEmergency
            ? 1
            : i.severity === 'High'
              ? 0.75
              : i.severity === 'Medium'
                ? 0.5
                : 0.35;
        const radius = 320 + weight * 380 + Math.min(i.likeCount * 4, 260);
        created.push(
          new google.maps.Circle({
            map,
            center: { lat: i.latitude, lng: i.longitude },
            radius,
            fillColor: weight >= 0.75 ? '#EF4444' : '#F59E0B',
            fillOpacity: 0.18 * weight + 0.08,
            strokeWeight: 0,
            clickable: false,
          }),
        );
      });
    }

    circlesRef.current = created;

    return () => {
      created.forEach((c) => c.setMap(null));
      circlesRef.current = [];
    };
  }, [map, issues, emergencies, cities, showHeatmap, showZones, showEmergencies]);

  return null;
}

export function SmartCityMapSection({
  issues,
  projects,
  emergencies,
  cities,
  dark,
}: Props) {
  const [catFilter, setCatFilter] = useState<IssueCategory | 'ALL'>('ALL');
  const [sevFilter, setSevFilter] = useState<IssueSeverity | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<IssueStatus | 'ALL'>('ALL');

  const [showIssues, setShowIssues] = useState(true);
  const [showProjects, setShowProjects] = useState(true);
  const [showEmergencies, setShowEmergencies] = useState(true);
  const [showZones, setShowZones] = useState(true);
  const [showHeatmap, setShowHeatmap] = useState(false);

  const [selected, setSelected] = useState<MapSelected | null>(null);

  const filteredIssues = useMemo(() => {
    return issues.filter((i) => {
      if (catFilter !== 'ALL' && i.category !== catFilter) return false;
      if (sevFilter !== 'ALL' && i.severity !== sevFilter) return false;
      if (statusFilter !== 'ALL' && i.status !== statusFilter) return false;
      return true;
    });
  }, [issues, catFilter, sevFilter, statusFilter]);

  const card = dark
    ? 'bg-slate-900 border-slate-800 text-slate-100'
    : 'bg-white border-slate-200 text-[#142B4A]';
  const selectCls = dark
    ? 'bg-slate-800 border-slate-700 text-slate-100'
    : 'bg-white border-slate-300 text-[#142B4A]';

  const center = useMemo(() => {
    if (filteredIssues.length > 0) {
      return { lat: filteredIssues[0].latitude, lng: filteredIssues[0].longitude };
    }
    if (cities.length > 0) {
      return { lat: cities[0].latitude, lng: cities[0].longitude };
    }
    return DEFAULT_CENTER;
  }, [filteredIssues, cities]);

  if (!GOOGLE_MAPS_API_KEY) {
    return (
      <div className={`rounded-xl border p-8 text-center space-y-2 ${card}`}>
        <AlertTriangle className="w-7 h-7 text-amber-500 mx-auto" />
        <p className="text-sm font-semibold">Google Maps API key is not configured.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Controls Bar */}
      <div className={`rounded-xl border p-4 space-y-3 ${card}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold">
            <Layers className="w-4 h-4 text-[#0D9488]" />
            Smart City Map Layers
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            {[
              { active: showIssues, toggle: () => setShowIssues((v) => !v), label: `Complaints (${filteredIssues.length})`, color: 'bg-[#2563EB]' },
              { active: showProjects, toggle: () => setShowProjects((v) => !v), label: `Projects (${projects.length})`, color: 'bg-[#0D9488]' },
              { active: showEmergencies, toggle: () => setShowEmergencies((v) => !v), label: `Emergencies (${emergencies.filter((e) => e.status !== 'Resolved').length})`, color: 'bg-[#DC2626]' },
              { active: showZones, toggle: () => setShowZones((v) => !v), label: 'Service Zones', color: 'bg-teal-600' },
              { active: showHeatmap, toggle: () => setShowHeatmap((v) => !v), label: 'Complaint Heatmap', color: 'bg-orange-500' },
            ].map((l) => (
              <button
                key={l.label}
                type="button"
                onClick={l.toggle}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border font-semibold transition-colors ${
                  l.active
                    ? `${l.color} text-white border-transparent`
                    : dark
                      ? 'bg-slate-800 border-slate-700 text-slate-400'
                      : 'bg-slate-50 border-slate-200 text-slate-500'
                }`}
              >
                {l.label === 'Complaint Heatmap' && <Flame className="w-3 h-3" />}
                {l.label === 'Emergencies' && <Siren className="w-3 h-3" />}
                {l.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <select value={catFilter} onChange={(e) => setCatFilter(e.target.value as IssueCategory | 'ALL')} className={`px-3 py-2 text-xs rounded-lg border ${selectCls}`}>
            <option value="ALL">All issue types</option>
            {ALL_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select value={sevFilter} onChange={(e) => setSevFilter(e.target.value as IssueSeverity | 'ALL')} className={`px-3 py-2 text-xs rounded-lg border ${selectCls}`}>
            <option value="ALL">All priorities</option>
            {ALL_SEVERITIES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as IssueStatus | 'ALL')} className={`px-3 py-2 text-xs rounded-lg border ${selectCls}`}>
            <option value="ALL">All statuses</option>
            {ALL_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
      </div>

      {/* Google Map Canvas */}
      <div className="w-full h-[540px] rounded-xl overflow-hidden border border-slate-700/30 bg-slate-200">
        <APIProvider apiKey={GOOGLE_MAPS_API_KEY} language="en" region="IN">
          <GoogleMap
            defaultCenter={center}
            defaultZoom={12}
            mapId="DEMO_MAP_ID"
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            gestureHandling="greedy"
            streetViewControl={false}
            mapTypeControl={true}
            fullscreenControl={true}
            onClick={() => setSelected(null)}
          >
            <CirclesOverlay
              issues={filteredIssues}
              emergencies={emergencies}
              cities={cities}
              showHeatmap={showHeatmap}
              showZones={showZones}
              showEmergencies={showEmergencies}
            />

            {showIssues && filteredIssues.map((issue) => (
              <AdvancedMarker
                key={issue.issueId}
                position={{ lat: issue.latitude, lng: issue.longitude }}
                title={issue.title}
                onClick={() => setSelected({ kind: 'issue', data: issue })}
              >
                <Pin
                  background={
                    issue.status === 'Resolved' || issue.status === 'Closed'
                      ? '#16A34A'
                      : issue.severity === 'Critical' || issue.isEmergency
                        ? '#DC2626'
                        : '#2563EB'
                  }
                  borderColor="#FFFFFF"
                  glyphColor="#FFFFFF"
                  scale={issue.severity === 'Critical' ? 1.05 : 0.85}
                />
              </AdvancedMarker>
            ))}

            {showProjects && projects.map((proj) => (
              <AdvancedMarker
                key={proj.projectId}
                position={{ lat: proj.latitude, lng: proj.longitude }}
                title={proj.title}
                onClick={() => setSelected({ kind: 'project', data: proj })}
              >
                <div className="w-8 h-8 rounded-lg bg-[#0D9488] border-2 border-white shadow-md flex items-center justify-center text-white">
                  <Building2 className="w-4 h-4" />
                </div>
              </AdvancedMarker>
            ))}

            {showEmergencies && emergencies.filter((e) => e.status !== 'Resolved').map((em) => (
              <AdvancedMarker
                key={em.alertId}
                position={{ lat: em.latitude, lng: em.longitude }}
                title={em.title}
                onClick={() => setSelected({ kind: 'emergency', data: em })}
              >
                <div className="w-9 h-9 rounded-full bg-[#DC2626] border-2 border-white shadow-lg flex items-center justify-center text-white animate-pulse">
                  <Siren className="w-4 h-4" />
                </div>
              </AdvancedMarker>
            ))}

            {selected && (
              <InfoWindow
                position={
                  selected.kind === 'issue'
                    ? { lat: selected.data.latitude, lng: selected.data.longitude }
                    : selected.kind === 'project'
                      ? { lat: selected.data.latitude, lng: selected.data.longitude }
                      : { lat: selected.data.latitude, lng: selected.data.longitude }
                }
                onCloseClick={() => setSelected(null)}
              >
                <div className="max-w-[240px] text-[#142B4A] font-sans text-xs space-y-1">
                  {selected.kind === 'issue' && (
                    <>
                      <div className="font-bold text-[#2563EB] uppercase text-[10px]">Complaint · {selected.data.status}</div>
                      <div className="font-bold">{selected.data.title}</div>
                      <div className="text-slate-600">{selected.data.address}, {selected.data.city}</div>
                      <div className="font-mono text-[11px]">Severity: {selected.data.severity} · {selected.data.likeCount} supports</div>
                    </>
                  )}
                  {selected.kind === 'project' && (
                    <>
                      <div className="font-bold text-[#0D9488] uppercase text-[10px]">Infrastructure Project · {selected.data.status}</div>
                      <div className="font-bold">{selected.data.title}</div>
                      <div className="text-slate-600">Progress: {selected.data.progressPct}%</div>
                      <div className="font-mono text-[11px]">Spent: ₹{selected.data.budgetSpent.toLocaleString()} / ₹{selected.data.budgetAllocated.toLocaleString()}</div>
                    </>
                  )}
                  {selected.kind === 'emergency' && (
                    <>
                      <div className="font-bold text-[#DC2626] uppercase text-[10px]">Emergency · {selected.data.severity}</div>
                      <div className="font-bold">{selected.data.title}</div>
                      <div className="text-slate-600">{selected.data.message}</div>
                      <div className="font-mono text-[11px]">Team: {selected.data.assignedTeam || 'Unassigned'}</div>
                    </>
                  )}
                </div>
              </InfoWindow>
            )}
          </GoogleMap>
        </APIProvider>
      </div>
    </div>
  );
}
