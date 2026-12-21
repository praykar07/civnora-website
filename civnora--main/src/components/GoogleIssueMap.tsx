import { useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
} from '@vis.gl/react-google-maps';
import { AlertTriangle, Loader2, LocateFixed } from 'lucide-react';
import { CivicIssue } from '../types';
import { TranslationDict } from '../i18n/translations';
import { PickedPlaceDetails, PlacesSearchBar } from './GoogleLocationPicker';

interface UserLocationState {
  lat: number;
  lng: number;
  accuracy?: number;
  label?: string;
}

interface Props {
  issues: CivicIssue[];
  userLocation: UserLocationState | null;
  recenterKey: number;
  locating?: boolean;
  heightClass?: string;
  t: TranslationDict;
  onSelectIssue: (issue: CivicIssue) => void;
  onSelectLocation: (details: PickedPlaceDetails) => void;
  onRequestLiveLocation: () => void;
}

const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
const DEFAULT_CENTER = { lat: 18.5204, lng: 73.8567 };

function getMarkerColor(issue: CivicIssue): string {
  if (issue.status === 'Resolved' || issue.status === 'Closed') return '#16A34A';
  if (issue.severity === 'Critical' || issue.isEmergency) return '#DC2626';
  if (issue.status === 'Work in Progress' || issue.status === 'Assigned') return '#EA580C';
  if (issue.status === 'Under Review' || issue.status === 'Verified') return '#2563EB';
  return '#D97706';
}

function UserAccuracyCircle({
  location,
}: {
  location: UserLocationState | null;
}) {
  const map = useMap();
  const circleRef = useRef<google.maps.Circle | null>(null);

  useEffect(() => {
    if (!map) return;
    const radius = location?.accuracy && location.accuracy > 0 ? Math.min(location.accuracy, 5000) : 0;
    if (!location || radius <= 0) {
      if (circleRef.current) {
        circleRef.current.setMap(null);
        circleRef.current = null;
      }
      return;
    }

    const center = { lat: location.lat, lng: location.lng };
    if (!circleRef.current) {
      circleRef.current = new google.maps.Circle({
        map,
        center,
        radius,
        fillColor: '#2563EB',
        fillOpacity: 0.12,
        strokeColor: '#2563EB',
        strokeOpacity: 0.45,
        strokeWeight: 1.5,
        clickable: false,
      });
    } else {
      circleRef.current.setCenter(center);
      circleRef.current.setRadius(radius);
      circleRef.current.setMap(map);
    }
  }, [map, location?.lat, location?.lng, location?.accuracy]);

  useEffect(() => {
    return () => {
      if (circleRef.current) {
        circleRef.current.setMap(null);
        circleRef.current = null;
      }
    };
  }, []);

  return null;
}

function MapRecenterController({
  location,
  recenterKey,
}: {
  location: UserLocationState | null;
  recenterKey: number;
}) {
  const map = useMap();
  const lastKeyRef = useRef<number>(0);

  useEffect(() => {
    if (!map || !location || !recenterKey || recenterKey === lastKeyRef.current) return;
    lastKeyRef.current = recenterKey;

    const acc = location.accuracy || 0;
    if (acc > 400) {
      const deltaLat = Math.min(acc / 111320, 0.08);
      const cosLat = Math.max(0.2, Math.cos((location.lat * Math.PI) / 180));
      const deltaLng = Math.min(acc / (111320 * cosLat), 0.08);
      map.fitBounds({
        north: location.lat + deltaLat * 1.4,
        south: location.lat - deltaLat * 1.4,
        east: location.lng + deltaLng * 1.4,
        west: location.lng - deltaLng * 1.4,
      });
    } else {
      map.setCenter({ lat: location.lat, lng: location.lng });
      map.setZoom(Math.max(map.getZoom() ?? 13, 15));
    }
  }, [map, recenterKey, location?.lat, location?.lng, location?.accuracy]);

  return null;
}

export function GoogleIssueMap({
  issues,
  userLocation,
  recenterKey,
  locating = false,
  heightClass = 'h-[560px]',
  t,
  onSelectIssue,
  onSelectLocation,
  onRequestLiveLocation,
}: Props) {
  const [selectedIssue, setSelectedIssue] = useState<CivicIssue | null>(null);

  if (!GOOGLE_MAPS_API_KEY) {
    return (
      <div className={`w-full ${heightClass} rounded-xl border border-amber-200 bg-amber-50 flex flex-col items-center justify-center p-6 text-center gap-2`}>
        <AlertTriangle className="w-7 h-7 text-amber-600" />
        <p className="text-sm font-semibold text-amber-900">Google Maps API key not configured</p>
        <p className="text-xs text-amber-800 max-w-sm">
          Enable Google Maps in project settings to display the interactive map view.
        </p>
      </div>
    );
  }

  return (
    <APIProvider apiKey={GOOGLE_MAPS_API_KEY} language="en" region="IN">
      <div className="space-y-3">
        {/* Type-and-select location search bar */}
        <PlacesSearchBar onSelect={onSelectLocation} />

        <div className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-slate-200 bg-slate-100`}>
          <GoogleMap
            defaultCenter={userLocation ? { lat: userLocation.lat, lng: userLocation.lng } : DEFAULT_CENTER}
            defaultZoom={userLocation ? 14 : 12}
            mapId="DEMO_MAP_ID"
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            gestureHandling="greedy"
            streetViewControl={false}
            mapTypeControl={true}
            fullscreenControl={true}
            onClick={() => setSelectedIssue(null)}
          >
            <MapRecenterController location={userLocation} recenterKey={recenterKey} />
            <UserAccuracyCircle location={userLocation} />

            {/* Live or manually searched user location marker */}
            {userLocation && (
              <AdvancedMarker
                position={{ lat: userLocation.lat, lng: userLocation.lng }}
                title={userLocation.label ? `Selected: ${userLocation.label}` : 'Your live location'}
                zIndex={1000}
              >
                <div className="w-5 h-5 rounded-full bg-[#2563EB] border-[3px] border-white shadow-[0_0_0_5px_rgba(37,99,235,0.28),0_2px_8px_rgba(20,43,74,0.35)]" />
              </AdvancedMarker>
            )}

            {/* Civic issue pins */}
            {issues.map((issue) => {
              const color = getMarkerColor(issue);
              const isCritical = issue.severity === 'Critical' || issue.isEmergency;
              return (
                <AdvancedMarker
                  key={issue.issueId}
                  position={{ lat: issue.latitude, lng: issue.longitude }}
                  title={`${issue.title} (${issue.status})`}
                  onClick={() => setSelectedIssue(issue)}
                >
                  <Pin
                    background={color}
                    borderColor="#FFFFFF"
                    glyphColor="#FFFFFF"
                    scale={isCritical ? 1.08 : 0.9}
                  />
                </AdvancedMarker>
              );
            })}

            {selectedIssue && (
              <InfoWindow
                position={{ lat: selectedIssue.latitude, lng: selectedIssue.longitude }}
                onCloseClick={() => setSelectedIssue(null)}
                pixelOffset={[0, -34]}
              >
                <div className="max-w-[230px] p-0.5 text-[#142B4A] font-sans">
                  <div className="text-[11px] text-slate-500 mb-1">
                    {t.categories[selectedIssue.category] || selectedIssue.category} ·{' '}
                    <strong style={{ color: getMarkerColor(selectedIssue) }}>
                      {t.statuses[selectedIssue.status] || selectedIssue.status}
                    </strong>{' '}
                    · {t.severities[selectedIssue.severity] || selectedIssue.severity}
                  </div>
                  <div className="font-display font-bold text-xs leading-snug mb-1">
                    {selectedIssue.title}
                  </div>
                  <div className="text-[11px] text-slate-600 mb-2">
                    {selectedIssue.address}, {selectedIssue.city}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono font-semibold text-[#0D9488]">
                      {selectedIssue.likeCount} supports
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectIssue(selectedIssue);
                        setSelectedIssue(null);
                      }}
                      className="px-2.5 py-1 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold"
                    >
                      {t.actions.viewDetails}
                    </button>
                  </div>
                </div>
              </InfoWindow>
            )}
          </GoogleMap>

          {/* Floating Locate Me button */}
          <button
            type="button"
            onClick={onRequestLiveLocation}
            disabled={locating}
            title="Use my live GPS location"
            aria-label="Use my live GPS location"
            className="absolute bottom-16 right-2.5 z-10 w-10 h-10 rounded-full bg-white hover:bg-slate-50 border border-slate-200 shadow-md flex items-center justify-center text-[#2563EB] disabled:opacity-60 transition-colors"
          >
            {locating ? <Loader2 className="w-4 h-4 animate-spin" /> : <LocateFixed className="w-4 h-4" />}
          </button>

          {/* Legend */}
          <div className="absolute bottom-3 left-3 z-10 bg-white/95 backdrop-blur-sm border border-slate-200 rounded-lg px-3 py-2 flex flex-wrap items-center gap-3 text-[11px] font-medium text-[#142B4A] shadow-sm max-w-[calc(100%-70px)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#16A34A]" /> Resolved
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB]" /> Under Review
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#EA580C]" /> In Progress
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626]" /> Critical
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#D97706]" /> Pending
            </span>
            {userLocation && (
              <span className="inline-flex items-center gap-1.5 pl-2 border-l border-slate-200 text-[#2563EB] font-semibold">
                <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB] ring-2 ring-blue-200" /> Your Location
              </span>
            )}
          </div>
        </div>
      </div>
    </APIProvider>
  );
}
